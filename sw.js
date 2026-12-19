/* Service worker del cancionero: guarda el programa para abrir al instante y funcionar sin internet.
   Las canciones (cancionero.json) se piden primero por internet y, si no hay, se usa la copia guardada.
   Si en este celular estaba la app anterior (cachés «cfp-»), esta versión se activa enseguida para que
   su botón «Actualizar» funcione, y se borra la copia vieja. La versión anterior sigue en «anterior/». */
const BUILD = '20261219225742';
const SHELL = 'fdp3-app-' + BUILD;
const DATA = 'fdp3-datos';
const FILES = ["./","css/app-71eb6e98a1.css","fuentes/balsamiq-sans-latin-400-normal.woff2","fuentes/balsamiq-sans-latin-700-italic.woff2","fuentes/balsamiq-sans-latin-700-normal.woff2","fuentes/barlow-condensed-latin-600-normal.woff2","fuentes/barlow-condensed-latin-700-normal.woff2","fuentes/fredoka-latin-500-normal.woff2","fuentes/fredoka-latin-600-normal.woff2","fuentes/nunito-latin-400-normal.woff2","fuentes/nunito-latin-600-italic.woff2","fuentes/nunito-latin-600-normal.woff2","fuentes/nunito-latin-700-normal.woff2","fuentes/nunito-latin-800-normal.woff2","iconos/apple-touch-icon.png","iconos/favicon-32.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono-maskable-512.png","iconos/icono.svg","imagenes/buen-pastor.svg","imagenes/hoja/abajo.webp","imagenes/hoja/banda.webp","imagenes/hoja/cinta.webp","imagenes/hoja/enredadera.webp","imagenes/hoja/franja.webp","imagenes/hoja/tira.webp","imagenes/jesus-cordero.webp","index.html","js/app-A6SSZGOJ.js","js/parte-57ALXH2D.js","js/parte-7Q2IJOJY.js","js/parte-7UGYMWFJ.js","js/parte-A4TS3SZK.js","js/parte-AMXWXYPG.js","js/parte-B77RMA5A.js","js/parte-B7CUGV4X.js","js/parte-BCSOT3DE.js","js/parte-BVIISDO2.js","js/parte-BZ3XCM77.js","js/parte-BZ7F6X6J.js","js/parte-DWT3LEFW.js","js/parte-EZ5USV6W.js","js/parte-FWQUD36M.js","js/parte-GFPAZZMI.js","js/parte-GLYFKQLM.js","js/parte-JDCAG3V5.js","js/parte-LJ7ZTMHJ.js","js/parte-MD2R6GE3.js","js/parte-MMLQ32SX.js","js/parte-MOVFYER3.js","js/parte-ORFCSAW5.js","js/parte-PIXXTBWG.js","js/parte-RVAAYEEV.js","js/parte-TFXSYIWJ.js","js/parte-TJ2USNRX.js","js/parte-U2KU2CME.js","js/parte-W2FIN37X.js","js/parte-WXCRL346.js","js/parte-X4SBOUTN.js","js/parte-XIMNF73K.js","js/parte-Z3HQBHOB.js","js/parte-Z4DFWLC5.js","js/parte-Z5VMGEHS.js","js/parte-ZKZISZ4E.js","manifest.webmanifest","oido-hilo.js"];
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
  if (p.startsWith(ROOT + 'oido/')) return;      // las piezas del oído de la voz: las baja y guarda la propia app (descarga.js)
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
