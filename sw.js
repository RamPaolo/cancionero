/* Service worker del cancionero: guarda el programa para abrir al instante y funcionar sin internet.
   Las canciones (cancionero.json) se piden primero por internet y, si no hay, se usa la copia guardada.
   Si en este celular estaba la app anterior (cachés «cfp-»), esta versión se activa enseguida para que
   su botón «Actualizar» funcione, y se borra la copia vieja. La versión anterior sigue en «anterior/». */
const BUILD = '20261217134025';
const SHELL = 'fdp3-app-' + BUILD;
const DATA = 'fdp3-datos';
const FILES = ["./","css/app-0277aa60d8.css","fuentes/barlow-condensed-latin-600-normal.woff2","fuentes/barlow-condensed-latin-700-normal.woff2","fuentes/fredoka-latin-500-normal.woff2","fuentes/fredoka-latin-600-normal.woff2","fuentes/nunito-latin-400-normal.woff2","fuentes/nunito-latin-600-italic.woff2","fuentes/nunito-latin-600-normal.woff2","fuentes/nunito-latin-700-normal.woff2","fuentes/nunito-latin-800-normal.woff2","iconos/apple-touch-icon.png","iconos/favicon-32.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono-maskable-512.png","iconos/icono.svg","imagenes/buen-pastor.svg","imagenes/hoja/abajo.webp","imagenes/hoja/banda.webp","imagenes/hoja/cinta.webp","imagenes/hoja/enredadera.webp","imagenes/hoja/franja.webp","imagenes/jesus-cordero.webp","index.html","js/app-S7STHMWJ.js","js/parte-2342DER3.js","js/parte-46VTAJW2.js","js/parte-4G67PGTD.js","js/parte-4KOBX6RT.js","js/parte-7U3MQHT3.js","js/parte-7UFM65DZ.js","js/parte-A7LCY2UQ.js","js/parte-B7CUGV4X.js","js/parte-CM24PUWZ.js","js/parte-EESIDCXK.js","js/parte-EPBX5TC5.js","js/parte-FL4Q4GEX.js","js/parte-GFPAZZMI.js","js/parte-HYKYH4G6.js","js/parte-IAMKLYBB.js","js/parte-JF6G5YXS.js","js/parte-MMLQ32SX.js","js/parte-MQ4BWO6F.js","js/parte-MWOC2AY5.js","js/parte-TFXSYIWJ.js","js/parte-TINSFSBM.js","js/parte-VRUIDBU3.js","js/parte-WHONPSK6.js","js/parte-X3ZQBEPY.js","js/parte-XAFGA37I.js","js/parte-XRAFFOYB.js","js/parte-Z5VMGEHS.js","js/parte-ZKZISZ4E.js","manifest.webmanifest"];
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
    const keys = await caches.keys();
    if (keys.some((k) => k.startsWith('cfp-'))) await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('fdp3-app-') && k !== SHELL) || k.startsWith('cfp-')) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener('message', (e) => { if (e.data === 'activar') self.skipWaiting(); });
const ROOT = new URL('./', self.location).pathname;
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const p = url.pathname;
  if (!p.startsWith(ROOT) || p.startsWith(ROOT + 'anterior/')) return;      // la versión anterior va por su cuenta
  if (p.endsWith('/cancionero.json') || p.endsWith('/version.json')) {
    // primero internet (con 4 s de espera), si no la copia guardada
    e.respondWith((async () => {
      const c = await caches.open(DATA);
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
        const r = await fetch(e.request, { cache: 'no-store', signal: ctl.signal }); clearTimeout(t);
        if (r.ok) { c.put(e.request, r.clone()); return r; }
      } catch (err) { /* sin internet */ }
      const m = (await c.match(e.request, { ignoreSearch: true })) || (await (await caches.open(SHELL)).match(e.request, { ignoreSearch: true }));
      return m || new Response('{}', { headers: { 'content-type': 'application/json' } });
    })());
    return;
  }
  e.respondWith((async () => {
    const c = await caches.open(SHELL);
    const isApp = e.request.mode === 'navigate' && (p === ROOT || p === ROOT + 'index.html');
    const hit = await c.match(isApp ? './' : e.request, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(e.request); }
    catch (err) {
      if (e.request.mode === 'navigate') { const idx = await c.match('./'); if (idx) return idx; }
      throw err;
    }
  })());
});
