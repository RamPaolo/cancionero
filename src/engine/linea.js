/* Qué nota va en cada acorde cuando se toca una a la vez: la línea del bajo (con su cuerda y su traste) y la voz de apoyo
   (la nota de abajo, la tercera, la quinta o una segunda voz que se mueve lo menos posible). */
import { chordOf, chordIntervals, mod12 } from '../lib/music.js';
import { INSTRUMENTS } from '../lib/voicings.js';

const S = INSTRUMENTS.bajo.strings;                                    // Mi La Re Sol
export const LINEAS = [
  { v: 'simple', label: 'Una por acorde', hint: 'La nota principal de cada acorde. Para empezar.' },
  { v: 'quinta', label: '1 y 5', hint: 'La principal y su quinta: el bajo de casi toda alabanza.' },
  { v: 'octava', label: '1, 5 y octava', hint: 'Con la octava arriba: para los coros con más fuerza.' },
  { v: 'camino', label: 'Caminando', hint: 'Al final de cada acorde, una nota de paso que lleva al que sigue.' },
];
export const PARTES_VOZ = [
  { v: 'raiz', label: 'Nota de abajo', hint: 'La principal de cada acorde: ayuda a oír los cambios.' },
  { v: 'segunda', label: 'Segunda voz', hint: 'Notas del acorde que se mueven lo menos posible: así se arma una segunda voz.' },
  { v: 'tercera', label: 'Tercera', hint: 'La que hace al acorde alegre o triste.' },
  { v: 'quinta', label: 'Quinta', hint: 'La quinta de cada acorde.' },
];
const lugares = (m) => { const o = []; for (let s = 0; s < 4; s++) { const f = m - S[s]; if (f >= 0 && f <= 14) o.push({ m, s, f }); } return o; };
/** el lugar más cómodo del diapasón para una nota (cualquier octava si libre), cerca de donde está la mano */
function cerca(pc, mano, { solo = null, cerca: c0 = null } = {}) {
  let best = null, bc = 1e9;
  for (let m = 28; m <= 55; m++) {
    if (solo != null ? m !== solo : mod12(m) !== pc) continue;
    for (const q of lugares(m)) { const c = (mano ? Math.abs(q.f - mano.f) * (q.f === 0 ? 0.4 : 1) + Math.abs(q.s - mano.s) * 0.7 : q.f * 0.6 + q.s * 1.2) + Math.max(0, q.f - 5) * 0.9 + Math.max(0, q.m - 40) * 0.22 + (c0 != null ? Math.abs(q.m - c0) * 0.35 : 0); if (c < bc) { bc = c; best = q; } }
  }
  return best;
}
/** línea del bajo: por cada acorde, sus notas en orden: [{m, s: cuerda, f: traste, g: '1' | '3' | '5' | '8' | 'paso'}] */
export function lineaBajo(steps, shift = 0, estilo = 'simple') {
  const C = steps.map((x) => { const c = chordOf(x.tok); return c ? { raiz: mod12((c.bass != null ? c.bass : c.root) + shift), quinta: mod12(c.root + (chordIntervals(c.qual).map(mod12).includes(6) ? 6 : chordIntervals(c.qual).map(mod12).includes(8) ? 8 : 7) + shift), tercera: mod12(c.root + (chordIntervals(c.qual).map(mod12).includes(3) ? 3 : 4) + shift), inv: c.bass != null && c.bass !== c.root } : null; });
  let mano = null;
  return steps.map((x, i) => {
    const c = C[i]; if (!c) return [];
    const r = cerca(c.raiz, mano); if (!r) return []; mano = r; const out = [{ ...r, g: '1' }], q = cerca(c.quinta, r, { cerca: r.m + (c.inv ? 3 : 7) }), o = [12, -12].map((d) => (r.m + d >= 28 && r.m + d <= 55 ? cerca(c.raiz, r, { solo: r.m + d }) : null)).find((y) => y && (y.f === 0 || Math.abs(y.f - r.f) <= 4)) || null, n = x.beats || 2, sig = C[i + 1];
    if (estilo === 'quinta' && n >= 2 && q) out.push({ ...q, g: '5' });
    if (estilo === 'octava' && n >= 2) { if (n >= 3 && q) out.push({ ...q, g: '5' }); if (o) out.push({ ...o, g: '8' }); else if (n < 3 && q) out.push({ ...q, g: '5' }); }
    if (estilo === 'camino' && sig && sig.raiz !== c.raiz && n >= 2) {
      if (n >= 4) { const t = cerca(c.tercera, r, { cerca: r.m + 4 }); if (t) out.push({ ...t, g: '3' }); }
      if (n >= 3 && q) out.push({ ...q, g: '5' });
      const u = out[out.length - 1], sn = cerca(sig.raiz, r), abajo = mod12(sig.raiz - 1), arriba = mod12(sig.raiz + 1), p = sn && sn.m >= u.m ? abajo : arriba, a = cerca(p, u, { cerca: sn ? sn.m : u.m }); if (a && mod12(a.m) !== mod12(u.m)) out.push({ ...a, g: 'paso' });
    }
    return out;
  });
}
/** voz de apoyo: una nota (MIDI) por acorde, alrededor del centro cómodo de quien canta */
export function lineaVoz(steps, shift = 0, parte = 'segunda', centro = 57) {
  let prev = null;
  const cercaDe = (pc, c) => { let m = Math.round(c); while (mod12(m) !== pc) m--; return c - m > 6 ? m + 12 : m; };
  return steps.map((x) => {
    const c = chordOf(x.tok); if (!c) return prev; const I = chordIntervals(c.qual).map(mod12), t = I.includes(3) ? 3 : I.includes(4) ? 4 : I.includes(5) ? 5 : 2, k = I.includes(6) ? 6 : I.includes(8) ? 8 : 7;
    let m;
    if (parte === 'segunda') { const pcs = [t, k, 0].map((iv) => mod12(c.root + iv + shift)); m = prev == null ? cercaDe(pcs[0], centro) : pcs.map((p, j) => { const y = cercaDe(p, prev); return [y, Math.abs(y - prev) + j * 0.3 + Math.max(0, Math.abs(y - centro) - 5) * 1.5]; }).sort((a, b) => a[1] - b[1])[0][0]; }
    else { const pc = mod12(c.root + (parte === 'tercera' ? t : parte === 'quinta' ? k : 0) + shift); m = cercaDe(pc, prev == null ? centro : (prev + centro * 2) / 3); }
    prev = m; return m;
  });
}
