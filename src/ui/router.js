/* Rutas con «#/…» (funciona en GitHub Pages y sin internet) */
import { signal } from '@preact/signals';

function parse() {
  const h = decodeURIComponent((location.hash || '#/').slice(1)) || '/';
  const [p, qs] = h.split('?');
  const parts = p.split('/').filter(Boolean);
  const q = {};
  if (qs) for (const kv of qs.split('&')) { const [k, v] = kv.split('='); if (k) q[k] = v == null ? '1' : v; }
  return { path: '/' + parts.join('/'), parts, q };
}
export const route = signal(parse());
let depth = 0;
window.addEventListener('hashchange', () => { route.value = parse(); });
/** ir a una ruta («/cantar/s01») */
export function go(path, opts = {}) {
  const h = '#' + (path.startsWith('/') ? path : '/' + path);
  if (opts.replace) { history.replaceState(history.state, '', h); route.value = parse(); }
  else if (location.hash !== h) { depth++; location.hash = h; }
}
/** volver: a la pantalla anterior de la app, o a la indicada si se entró directo (por un enlace) */
export function back(fallback = '/') {
  if (depth > 0) { depth--; history.back(); } else go(fallback, { replace: true });
}
export const linkTo = (path) => '#' + path;
/** dirección pública de la app (para compartir enlaces y QR) */
export function appUrl(hashPath = '') {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  return base + (hashPath ? '#' + hashPath : '');
}
