/* ¿Tocó bien el acorde? Para el modo «Esperar» de la práctica (con teclado por cable). Con micrófono se usa el oído
   de práctica del motor anterior (makeHearer en audio.js). */
import { chordOf, chordPcs, chordIntervals, mod12 } from '../lib/music.js';

/** lo que hay que tocar según la parte: 'acordes' (todo), 'bajo' (solo la nota de abajo), 'derecha' (el acorde sin el bajo),
    'facil' (dos notas del acorde, una la fundamental) */
export function targetOf(tok, shift = 0, part = 'acordes') {
  const c = chordOf(tok);
  if (!c) return null;
  const root = mod12(c.root + shift);
  const bass = mod12((c.bass != null ? c.bass : c.root) + shift);
  const pcs = chordPcs({ ...c, bass: null }).map((p) => mod12(p + shift));
  const iv = chordIntervals(c.qual).map((x) => mod12(x));
  // la quinta se puede omitir (muchos la dejan); la fundamental y la tercera no
  const hasThird = iv.includes(3) || iv.includes(4);
  const must = pcs.filter((p) => !(mod12(p - root) === 7 && hasThird));
  return { tok, root, bass, pcs, must, part };
}
export function judgeNotes(notes, T) {
  if (!T) return { verdict: 'none' };
  if (!notes.length) return { verdict: 'none' };
  const have = new Set(notes.map(mod12));
  const low = mod12(Math.min(...notes));
  if (T.part === 'bajo') return low === T.bass ? { verdict: 'ok' } : { verdict: 'bad', extra: [low], want: [T.bass] };
  const allowed = new Set([...T.pcs, T.bass]);
  const extra = [...have].filter((p) => !allowed.has(p));
  if (T.part === 'facil') {
    const hits = [...have].filter((p) => allowed.has(p));
    if (extra.length) return { verdict: 'bad', extra };
    return hits.includes(T.root) && hits.length >= 2 ? { verdict: 'ok' } : { verdict: 'partial', missing: T.must.filter((p) => !have.has(p)) };
  }
  const missing = T.must.filter((p) => !have.has(p));
  if (extra.length) return { verdict: 'bad', extra, missing };
  if (missing.length) return { verdict: 'partial', missing };
  return { verdict: 'ok' };
}
