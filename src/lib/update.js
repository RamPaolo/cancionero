/* Service worker y versión nueva. Si ya quedó bajada la vez pasada, se pone sola apenas abren la app (así el grupo siempre tiene la
   última sin tocar nada); si llega mientras la están usando, aviso «Hay una versión nueva → Actualizar» (nunca en medio de un en vivo) */
import { signal } from '@preact/signals';
export const updateReady = signal(false);
export const installPrompt = signal(null);
let reg = null;
export function startUpdates() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt.value = e; });
  if (!('serviceWorker' in navigator) || location.protocol === 'file:' || /[?&]nosw/.test(location.search)) return;
  navigator.serviceWorker.register('sw.js').then((r) => {
    reg = r;
    const watch = (w) => w && w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) updateReady.value = true; });
    if (r.waiting && navigator.serviceWorker.controller) {
      let ya = null; try { ya = sessionStorage.getItem('fdp3.puesta'); sessionStorage.setItem('fdp3.puesta', '1'); } catch (e) { ya = '1'; }
      if (!ya && performance.now() < 8000) r.waiting.postMessage('activar'); else updateReady.value = true;        // (una vez por apertura, para no dar vueltas)
    }
    r.addEventListener('updatefound', () => watch(r.installing));
    setInterval(() => r.update().catch(() => {}), 30 * 60e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') r.update().catch(() => {}); });
  }).catch((e) => console.warn('sin service worker', e));
  // se recarga solo si es una versión nueva (la primera vez que se abre, el service worker toma la página sin recargar:
  // así no se pierde lo que se estaba haciendo, por ejemplo la descarga del oído de la voz)
  let reloaded = false;
  const hadCtl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded && hadCtl) { reloaded = true; location.reload(); } });
}
export function applyUpdate() {
  if (reg && reg.waiting) reg.waiting.postMessage('activar'); else location.reload();
}
export async function promptInstall() {
  const e = installPrompt.value;
  if (!e) return false;
  e.prompt();
  const r = await e.userChoice.catch(() => null);
  installPrompt.value = null;
  return r && r.outcome === 'accepted';
}
