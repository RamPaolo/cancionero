/* El compás aprendido: cuánto duró cada renglón las veces que lo cantaron con la app escuchando. La próxima vez el
   seguidor ya sabe cómo la cantan ellos. Se guarda en este celular; si la canción se edita (cambian los renglones), se olvida. */
import { modelOf, songById } from '../state/store.js';
const KEY = 'fdp3.ritmo';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
export function ritmos() {
  const o = load(), out = {};
  for (const id of Object.keys(o)) { const s = songById.value.get(id); if (s && modelOf(s).lines.length === o[id].n) out[id] = o[id].d; }
  return out;
}
export function guardaRitmo(r) {
  if (!r || !r.id) return;
  const s = songById.value.get(r.id); if (!s) return;
  const o = load(), n = modelOf(s).lines.length, old = o[r.id] && o[r.id].n === n ? o[r.id].d : {}, d = { ...old };
  for (const l of Object.keys(r.d)) d[l] = +(old[l] ? old[l] * 0.4 + r.d[l] * 0.6 : r.d[l]).toFixed(2);
  o[r.id] = { n, d, at: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* sin memoria */ }
}
