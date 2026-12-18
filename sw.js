/* Service worker del cancionero: guarda el programa para abrir al instante y funcionar sin internet.
   Las canciones (cancionero.json) se piden primero por internet y, si no hay, se usa la copia guardada.
   Si en este celular estaba la app anterior (cachés «cfp-»), esta versión se activa enseguida para que
   su botón «Actualizar» funcione, y se borra la copia vieja. La versión anterior sigue en «anterior/». */
const BUILD = '20261218003618';
const SHELL = 'fdp3-app-' + BUILD;
const DATA = 'fdp3-datos';
const OIDO = 'fdp3-oido';           // la biblioteca del oído de la voz (se guarda cuando se usa; no se borra al actualizar)
const FILES = ["./","css/app-5e537b3722.css","fuentes/balsamiq-sans-latin-400-normal.woff2","fuentes/balsamiq-sans-latin-700-italic.woff2","fuentes/balsamiq-sans-latin-700-normal.woff2","fuentes/barlow-condensed-latin-600-normal.woff2","fuentes/barlow-condensed-latin-700-normal.woff2","fuentes/fredoka-latin-500-normal.woff2","fuentes/fredoka-latin-600-normal.woff2","fuentes/nunito-latin-400-normal.woff2","fuentes/nunito-latin-600-italic.woff2","fuentes/nunito-latin-600-normal.woff2","fuentes/nunito-latin-700-normal.woff2","fuentes/nunito-latin-800-normal.woff2","iconos/apple-touch-icon.png","iconos/favicon-32.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono-maskable-512.png","iconos/icono.svg","imagenes/buen-pastor.svg","imagenes/hoja/abajo.webp","imagenes/hoja/banda.webp","imagenes/hoja/cinta.webp","imagenes/hoja/enredadera.webp","imagenes/hoja/franja.webp","imagenes/hoja/tira.webp","imagenes/jesus-cordero.webp","index.html","js/app-LYZGIR4X.js","js/parte-3PI7DO54.js","js/parte-3QKTFF4E.js","js/parte-4KCHT3JH.js","js/parte-5UHZLTOR.js","js/parte-6YFRTQ2V.js","js/parte-ADRGUDH6.js","js/parte-AJQOJJS7.js","js/parte-AV7N4SN6.js","js/parte-B7CUGV4X.js","js/parte-BIPVIWJZ.js","js/parte-DBEFX3XG.js","js/parte-DGYCTG4O.js","js/parte-DJAUTZ7O.js","js/parte-E3NWEY7E.js","js/parte-G3RZYZHF.js","js/parte-GFPAZZMI.js","js/parte-HW47G5QX.js","js/parte-JLPRP3O2.js","js/parte-LUXN2S77.js","js/parte-MMLQ32SX.js","js/parte-NJGYXHME.js","js/parte-NOJD7R5S.js","js/parte-O4VUVQBT.js","js/parte-OACP2UIE.js","js/parte-OHRYVL3I.js","js/parte-OPGMNUIQ.js","js/parte-PGUHUIIW.js","js/parte-QF3BCYKV.js","js/parte-SABPII2Y.js","js/parte-TFXSYIWJ.js","js/parte-VMFV3OGZ.js","js/parte-WTDM4VTV.js","js/parte-XO76I27P.js","js/parte-Z374COAE.js","js/parte-Z5VMGEHS.js","js/parte-ZKZISZ4E.js","manifest.webmanifest"];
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
  if (p.startsWith(ROOT + 'oido/')) {
    // el modelo (40 MB) lo guarda vosk-browser aparte; aquí la biblioteca (vosk.js) y la lista de palabras, para usarlas
    // sin internet
    if (!p.endsWith('/vosk.js') && !p.endsWith('/palabras.txt')) return;
    e.respondWith((async () => {
      const c = await caches.open(OIDO);
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit) { fetch(e.request).then((r) => r.ok && c.put(e.request, r)).catch(() => {}); return hit; }
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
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
