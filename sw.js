/* Service worker del cancionero: guarda el programa para abrir al instante y funcionar sin internet.
   Las canciones (cancionero.json) se piden primero por internet y, si no hay, se usa la copia guardada.
   Si en este celular estaba la app anterior (cachés «cfp-»), esta versión se activa enseguida para que
   su botón «Actualizar» funcione, y se borra la copia vieja. La versión anterior sigue en «anterior/». */
const BUILD = '20261224185838';
const SHELL = 'fdp3-app-' + BUILD;
const DATA = 'fdp3-datos';
const FILES = ["./","css/app-df202363e4.css","fuentes/balsamiq-sans-latin-400-normal.woff2","fuentes/balsamiq-sans-latin-700-italic.woff2","fuentes/balsamiq-sans-latin-700-normal.woff2","fuentes/barlow-condensed-latin-600-normal.woff2","fuentes/barlow-condensed-latin-700-normal.woff2","fuentes/fredoka-latin-500-normal.woff2","fuentes/fredoka-latin-600-normal.woff2","fuentes/nunito-latin-400-normal.woff2","fuentes/nunito-latin-600-italic.woff2","fuentes/nunito-latin-600-normal.woff2","fuentes/nunito-latin-700-normal.woff2","fuentes/nunito-latin-800-normal.woff2","iconos/apple-touch-icon.png","iconos/favicon-32.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono-maskable-512.png","iconos/icono.svg","imagenes/buen-pastor.svg","imagenes/hoja/abajo.webp","imagenes/hoja/banda.webp","imagenes/hoja/cinta.webp","imagenes/hoja/enredadera.webp","imagenes/hoja/tira.webp","imagenes/jesus-cordero.webp","index.html","js/app-LMYX5ESX.js","js/parte-2GEUZ6AN.js","js/parte-2V4WQ6S5.js","js/parte-4HXBGY3Q.js","js/parte-4K4IHUPC.js","js/parte-5HVBCSHF.js","js/parte-74MAAWEX.js","js/parte-A2JF3Z6J.js","js/parte-AFEKT4KF.js","js/parte-AW7NPPTB.js","js/parte-B7CUGV4X.js","js/parte-BBZKXSGR.js","js/parte-BHMCEOHL.js","js/parte-CPSKCTYJ.js","js/parte-CVNOEJXH.js","js/parte-F2QH7LG4.js","js/parte-FYBICCQZ.js","js/parte-G3MA7RNE.js","js/parte-G6R5G65O.js","js/parte-GCS4F6JK.js","js/parte-GQWPEMNH.js","js/parte-HAZYT2JA.js","js/parte-JBJJLQWR.js","js/parte-JV3WRDQY.js","js/parte-KSU74B27.js","js/parte-M6YEPKSB.js","js/parte-MEDYDXDA.js","js/parte-MMLQ32SX.js","js/parte-MU2APVLN.js","js/parte-OXRVGKFT.js","js/parte-QMO7LWDI.js","js/parte-SP64AYBZ.js","js/parte-T2GBYUKJ.js","js/parte-TFXSYIWJ.js","js/parte-TJCZPUE4.js","js/parte-TMHSP5TJ.js","js/parte-TTMLKW5M.js","js/parte-UKP2KFLX.js","js/parte-VAIHKBZI.js","js/parte-WBEYBDLX.js","js/parte-X27A76UF.js","js/parte-XIL27BRE.js","js/parte-Y6WSFB54.js","js/parte-Z5VMGEHS.js","js/parte-ZNHYABOC.js","js/parte-ZW7QMKNR.js","manifest.webmanifest","oido-hilo.js"];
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
