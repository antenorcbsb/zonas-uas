# Zonas UAS — app pessoal (PWA)

Mapa das zonas geográficas UAS de Portugal a partir do ficheiro ED-269 da ANAC, com verificação da posição por GPS. Funciona no iPhone, no Android e no Mac.

## Publicar no GitHub Pages
1. Cria um repositório novo (ex.: `zonas-uas`) e carrega todos os ficheiros desta pasta.
2. Settings › Pages › Source: *Deploy from a branch* › `main` / `root`.
3. Abre `https://<utilizador>.github.io/zonas-uas/` no Safari do iPhone.
4. Partilhar › **Adicionar ao ecrã principal**. Fica com ícone e abre em ecrã inteiro.

## Dados
- **Importar no telemóvel:** botão das camadas › «Importar ficheiro ED-269». Os dados ficam guardados no dispositivo.
- **Ou pôr no site:** grava o ficheiro da ANAC como `zonas.json` na raiz do repositório. Todos os dispositivos o carregam automaticamente (os dados importados à mão têm prioridade; «Apagar dados importados» volta ao ficheiro do site).
- Aceita ED-269 (JSON), ED-318 e GeoJSON.

## Funcionalidades
- Botão **Aqui**: GPS, mostra se está em zona proibida, com autorização ou condicionada, as altitudes, o motivo e os contactos da entidade.
- Tocar em qualquer ponto do mapa verifica esse ponto.
- Pesquisa de locais (OpenStreetMap) ou coordenadas (`41.55, -8.42`).
- Filtros por tipo de restrição e imagem de satélite.
- Funciona sem rede depois da primeira abertura (os mosaicos do mapa já vistos ficam guardados).

Só para informação: confirmar sempre no portal da ANAC e nos NOTAM antes de voar.
