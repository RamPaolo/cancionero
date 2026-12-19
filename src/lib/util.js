/* Utilidades pequeñas */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const uid = (n = 10) => {
  const A = 'abcdefghijkmnpqrstuvwxyz23456789';
  const b = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(b, (x) => A[x % A.length]).join('');
};
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const fmtDate = (d) => new Date(d).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (d) => new Date(d).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' });
export const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
export const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
/** descarga un texto como archivo */
export function download(name, text, type = 'application/json') {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
/** compartir (WhatsApp, etc.) con respaldo de copiar al portapapeles */
export async function shareText({ title, text, url }) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  try { await navigator.clipboard.writeText([text, url].filter(Boolean).join('\n')); return 'copied'; } catch (e) { return 'fail'; }
}
export const whatsappLink = (text) => 'https://wa.me/?text=' + encodeURIComponent(text);
/** pantalla siempre encendida mientras se canta o se toca */
let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* el navegador no lo permite */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && keepAwake.want) keepAwake(true); });

export const nCanciones = (n) => n + (n === 1 ? ' canción' : ' canciones');
