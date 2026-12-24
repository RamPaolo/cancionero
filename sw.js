/* Service worker del cancionero: guarda el programa para abrir al instante y funcionar sin internet.
   Las canciones (cancionero.json) se piden primero por internet y, si no hay, se usa la copia guardada.
   Si en este celular estaba la app anterior (cachés «cfp-»), esta versión se activa enseguida para que
   su botón «Actualizar» funcione, y se borra la copia vieja. La versión anterior sigue en «anterior/». */
const BUILD = '20261224194036';
const SHELL = 'fdp3-app-' + BUILD;
const DATA = 'fdp3-datos';
const FILES = ["./","css/app-1fa4617464.css","fuentes/balsamiq-sans-latin-400-normal.woff2","fuentes/balsamiq-sans-latin-700-italic.woff2","fuentes/balsamiq-sans-latin-700-normal.woff2","fuentes/barlow-condensed-latin-600-normal.woff2","fuentes/barlow-condensed-latin-700-normal.woff2","fuentes/fredoka-latin-500-normal.woff2","fuentes/fredoka-latin-600-normal.woff2","fuentes/nunito-latin-400-normal.woff2","fuentes/nunito-latin-600-italic.woff2","fuentes/nunito-latin-600-normal.woff2","fuentes/nunito-latin-700-normal.woff2","fuentes/nunito-latin-800-normal.woff2","iconos/apple-touch-icon.png","iconos/favicon-32.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono-maskable-512.png","iconos/icono.svg","imagenes/buen-pastor.svg","imagenes/hoja/abajo.webp","imagenes/hoja/banda.webp","imagenes/hoja/cinta.webp","imagenes/hoja/enredadera.webp","imagenes/hoja/tira.webp","imagenes/jesus-cordero.webp","index.html","js/app-CUY2NY7U.js","js/parte-2DAJ5IV4.js","js/parte-2EMODQX2.js","js/parte-46MSDKGU.js","js/parte-4U5IVXGR.js","js/parte-5F42XSPU.js","js/parte-ALF3ABQO.js","js/parte-AZS5GQAU.js","js/parte-B7CUGV4X.js","js/parte-BNGCN3IH.js","js/parte-BTUJI66X.js","js/parte-CH4JBV3C.js","js/parte-DDYB7M5Q.js","js/parte-DT4LCQ4H.js","js/parte-EGLVWJBY.js","js/parte-F5EPBNW3.js","js/parte-G56OZA3B.js","js/parte-HAZYT2JA.js","js/parte-I74JZZ52.js","js/parte-IFQFFYYS.js","js/parte-IJQZZ3SV.js","js/parte-JLTMBTDQ.js","js/parte-L6JJTTD6.js","js/parte-MMLQ32SX.js","js/parte-MZL2MOTG.js","js/parte-NUFJD34X.js","js/parte-P56DJUGW.js","js/parte-PMR6W63P.js","js/parte-PY3SYN47.js","js/parte-QGFUUQYV.js","js/parte-QGTY7NRX.js","js/parte-SEH45PRS.js","js/parte-SYSYPSCQ.js","js/parte-TEIMCUNR.js","js/parte-TFXSYIWJ.js","js/parte-TMHSP5TJ.js","js/parte-UEBSONSO.js","js/parte-UJKWXZVS.js","js/parte-VD3GGKPX.js","js/parte-VJCUM7HX.js","js/parte-VTISQMAX.js","js/parte-VWNMRZ3S.js","js/parte-XIL27BRE.js","js/parte-XJ2SFFKX.js","js/parte-Z5VMGEHS.js","js/parte-ZF277QQD.js","manifest.webmanifest","oido-hilo.js"];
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
