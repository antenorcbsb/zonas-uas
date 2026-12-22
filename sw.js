// Funciona sem rede: guarda a app e os mosaicos do mapa já vistos.
const V = 'zonas-uas-v3';
const APP = ['./', 'index.html', 'core.js', 'manifest.json', 'icon-192.png', 'icon-180.png',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];
const MAX_MOSAICOS = 3000;

self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(APP)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks =>
  Promise.all(ks.filter(k => k !== V && k !== 'mosaicos').map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || /nominatim|open-meteo|swpc\.noaa/.test(u.hostname)) return;
  const mosaico = /tile\.openstreetmap\.org|arcgisonline\.com/.test(u.hostname);
  if (mosaico) {
    e.respondWith(caches.open('mosaicos').then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      try {
        const r = await fetch(e.request);
        if (r.ok || r.type === 'opaque') { c.put(e.request, r.clone()); aparar(c); }
        return r;
      } catch (_) { return new Response('', {status: 504}); }
    }));
    return;
  }
  // App: rede primeiro (para receber atualizações), cache se não houver rede.
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && (u.origin === location.origin || u.hostname === 'cdnjs.cloudflare.com' || u.hostname.includes('fonts.g')))
      caches.open(V).then(c => c.put(e.request, r.clone()));
    return r;
  }).catch(() => caches.match(e.request).then(h => h || caches.match('index.html'))));
});

let aparando = false;
async function aparar(c) {
  if (aparando) return; aparando = true;
  const ks = await c.keys();
  for (let i = 0; i < ks.length - MAX_MOSAICOS; i++) await c.delete(ks[i]);
  aparando = false;
}
