// core.js — leitura de zonas geográficas UAS (ED-269 / ED-318 / GeoJSON) e verificação de pontos.
// Funções puras, sem dependências. Expostas em globalThis.ZonasCore.
(function (g) {
  'use strict';

  const RESTR = {
    PROHIBITED: { label: 'Proibido', cor: '#d7263d', ordem: 0 },
    REQ_AUTHORISATION: { label: 'Requer autorização', cor: '#f08a24', ordem: 1 },
    REQ_AUTHORIZATION: { label: 'Requer autorização', cor: '#f08a24', ordem: 1 },
    CONDITIONAL: { label: 'Condicionado', cor: '#e8c21a', ordem: 2 },
    NO_RESTRICTION: { label: 'Sem restrição', cor: '#2a9d5b', ordem: 3 },
    OUTRO: { label: 'Outro', cor: '#5b6b7d', ordem: 4 }
  };

  const MOTIVOS = {
    AIR_TRAFFIC: 'Tráfego aéreo', SENSITIVE: 'Instalação sensível', PRIVACY: 'Privacidade',
    POPULATION: 'Zona povoada', NATURE: 'Proteção da natureza', NOISE: 'Ruído',
    FOREIGN_TERRITORY: 'Território estrangeiro', EMERGENCY: 'Emergência', OTHER: 'Outro'
  };

  function chaveRestr(r) {
    const k = String(r || '').toUpperCase().replace(/[\s-]+/g, '_');
    if (RESTR[k]) return k === 'REQ_AUTHORIZATION' ? 'REQ_AUTHORISATION' : k;
    if (/PROHIB|PROIB/.test(k)) return 'PROHIBITED';
    if (/AUTH|AUTOR/.test(k)) return 'REQ_AUTHORISATION';
    if (/COND/.test(k)) return 'CONDITIONAL';
    if (/NO_RES|SEM/.test(k)) return 'NO_RESTRICTION';
    return 'OUTRO';
  }

  // Círculo -> polígono (para desenhar); a verificação usa a distância real.
  function circuloParaAnel(lon, lat, raioM, n) {
    n = n || 48;
    const R = 6371008.8, out = [];
    const la = lat * Math.PI / 180;
    for (let i = 0; i <= n; i++) {
      const t = 2 * Math.PI * i / n;
      const dLat = (raioM * Math.cos(t)) / R;
      const dLon = (raioM * Math.sin(t)) / (R * Math.cos(la));
      out.push([lon + dLon * 180 / Math.PI, lat + dLat * 180 / Math.PI]);
    }
    return out;
  }

  function distM(lat1, lon1, lat2, lon2) {
    const R = 6371008.8, r = Math.PI / 180;
    const dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function noAnel(lon, lat, anel) {
    let dentro = false;
    for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
      const xi = anel[i][0], yi = anel[i][1], xj = anel[j][0], yj = anel[j][1];
      if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) dentro = !dentro;
    }
    return dentro;
  }

  function noPoligono(lon, lat, aneis) {
    if (!aneis.length || !noAnel(lon, lat, aneis[0])) return false;
    for (let k = 1; k < aneis.length; k++) if (noAnel(lon, lat, aneis[k])) return false;
    return true;
  }

  // Forma normalizada: {tipo:'poly', poligonos:[[anel,...],...]} ou {tipo:'circ', lon, lat, raio}
  function formaDeGeo(h) {
    if (!h) return null;
    const t = String(h.type || '').toLowerCase();
    if (t === 'circle') {
      const c = h.center || h.coordinates;
      const raio = Number(h.radius);
      if (!c || !isFinite(raio)) return null;
      return { tipo: 'circ', lon: +c[0], lat: +c[1], raio };
    }
    if (t === 'polygon') return { tipo: 'poly', poligonos: [h.coordinates] };
    if (t === 'multipolygon') return { tipo: 'poly', poligonos: h.coordinates };
    // GeoJSON "Point" com raio (algumas exportações ED-318)
    if (t === 'point' && h.radius) return { tipo: 'circ', lon: +h.coordinates[0], lat: +h.coordinates[1], raio: +h.radius };
    return null;
  }

  function limites(geo, props) {
    const u = (geo && (geo.uomDimensions || geo.uom)) || (props && props.uom) || 'M';
    const conv = String(u).toUpperCase() === 'FT' ? 0.3048 : 1;
    const num = v => (v === null || v === undefined || v === '' ? null : Number(v));
    const lo = num(geo && geo.lowerLimit), up = num(geo && geo.upperLimit);
    return {
      inf: lo === null ? null : lo, sup: up === null ? null : up,
      infRef: (geo && geo.lowerVerticalReference) || '', supRef: (geo && geo.upperVerticalReference) || '',
      unidade: String(u).toUpperCase() === 'FT' ? 'ft' : 'm',
      infM: lo === null ? null : lo * conv, supM: up === null ? null : up * conv
    };
  }

  function txt(v) {
    if (v === null || v === undefined) return '';
    if (Array.isArray(v)) return v.map(txt).filter(Boolean).join(', ');
    if (typeof v === 'object') return v.text || v.value || v.name || '';
    return String(v);
  }

  // "PT-texto. EN-text." -> só a parte em português
  function soPT(m) {
    const k = m.search(/\bEN\s*-/);
    return (k > 0 ? m.slice(0, k) : m).replace(/^\s*PT\s*-\s*/, '').trim();
  }
  function telefone(t) {
    const d = t.replace(/[^\d+]/g, '');
    if (/^351\d{9}$/.test(d)) return '+351 ' + d.slice(3, 6) + ' ' + d.slice(6, 9) + ' ' + d.slice(9);
    if (/^\d{9}$/.test(d)) return d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6);
    return t;
  }

  function autoridades(a) {
    if (!a) return [];
    if (!Array.isArray(a)) a = [a];
    return a.map(x => ({
      nome: txt(x.name), servico: txt(x.service), email: txt(x.email), contacto: txt(x.contactName),
      site: txt(x.siteURL || x.siteUrl), tel: telefone(txt(x.phone)), finalidade: txt(x.purpose),
      antecedencia: txt(x.intervalBefore)
    })).filter(x => x.nome || x.email || x.tel || x.site);
  }

  function aplicabilidade(a) {
    if (!a) return '';
    if (!Array.isArray(a)) a = [a];
    const p = a.map(x => {
      const fim = x.endDateTime ? ' (até ' + String(x.endDateTime).slice(0, 10).split('-').reverse().join('/') + ')' : '';
      if (x.permanent === 'YES' || x.permanent === true) return 'Permanente' + fim;
      const s = [];
      if (x.startDateTime) s.push('de ' + x.startDateTime);
      if (x.endDateTime) s.push('até ' + x.endDateTime);
      if (x.schedule && x.schedule.length) s.push('com horário');
      return s.join(' ');
    }).filter(Boolean);
    return p.join('; ');
  }

  // Lê qualquer um dos formatos e devolve lista de zonas normalizadas.
  function lerZonas(json) {
    if (typeof json === 'string') json = JSON.parse(json.replace(/^\uFEFF/, ''));
    let feats = [];
    if (Array.isArray(json)) feats = json;
    else if (Array.isArray(json.features)) feats = json.features;
    else if (Array.isArray(json.UASZoneList)) feats = json.UASZoneList;
    else if (json.type === 'Feature') feats = [json];
    const zonas = [];
    feats.forEach((f, i) => {
      const isGeoJSON = f && f.type === 'Feature' && f.geometry && !Array.isArray(f.geometry);
      const p = isGeoJSON ? (f.properties || {}) : f;
      let geos = [];
      if (isGeoJSON) {
        geos = [{ forma: formaDeGeo(f.geometry), lim: limites(p, p) }];
        // ED-318: limites dentro de geometry[] nas properties? (alguns usam lowerLimit em properties)
      } else if (Array.isArray(f.geometry)) {
        geos = f.geometry.map(gm => ({ forma: formaDeGeo(gm.horizontalProjection || gm), lim: limites(gm) }));
      } else if (f.geometry) {
        geos = [{ forma: formaDeGeo(f.geometry.horizontalProjection || f.geometry), lim: limites(f.geometry) }];
      }
      geos = geos.filter(x => x.forma);
      if (!geos.length) return;
      const restr = chaveRestr(p.restriction);
      zonas.push({
        id: txt(p.identifier || p.id) || ('Z' + i),
        nome: txt(p.name) || txt(p.identifier) || 'Zona sem nome',
        tipo: txt(p.type),
        restr,
        condicoes: txt(p.restrictionConditions),
        motivo: (Array.isArray(p.reason) ? p.reason : [p.reason]).map(r => MOTIVOS[String(txt(r)).toUpperCase()] || txt(r)).filter(Boolean).join(', '),
        outroMotivo: txt(p.otherReasonInfo),
        mensagem: soPT(txt(p.message)),
        isencao: txt(p.regulationExemption),
        uspace: txt(p.uSpaceClass),
        aplic: aplicabilidade(p.applicability || p.limitedApplicability),
        autoridades: autoridades(p.zoneAuthority),
        geos
      });
    });
    return zonas;
  }

  function contem(zona, lat, lon) {
    return zona.geos.filter(gx => gx.forma.tipo === 'circ'
      ? distM(lat, lon, gx.forma.lat, gx.forma.lon) <= gx.forma.raio
      : gx.forma.poligonos.some(pol => noPoligono(lon, lat, pol)));
  }

  // Zonas que contêm o ponto, ordenadas da mais restritiva para a menos.
  function zonasNoPonto(zonas, lat, lon) {
    const out = [];
    zonas.forEach(z => { const g2 = contem(z, lat, lon); if (g2.length) out.push({ zona: z, geos: g2 }); });
    out.sort((a, b) => RESTR[a.zona.restr].ordem - RESTR[b.zona.restr].ordem);
    return out;
  }

  function caixa(zona) {
    let a = 90, b = 180, c = -90, d = -180;
    const add = (lon, lat) => { if (lat < a) a = lat; if (lat > c) c = lat; if (lon < b) b = lon; if (lon > d) d = lon; };
    zona.geos.forEach(gx => {
      if (gx.forma.tipo === 'circ') circuloParaAnel(gx.forma.lon, gx.forma.lat, gx.forma.raio, 8).forEach(p => add(p[0], p[1]));
      else gx.forma.poligonos.forEach(pol => pol[0].forEach(p => add(p[0], p[1])));
    });
    return [[a, b], [c, d]];
  }

  g.ZonasCore = { RESTR, lerZonas, zonasNoPonto, circuloParaAnel, distM, caixa, chaveRestr };
})(typeof globalThis !== 'undefined' ? globalThis : this);
