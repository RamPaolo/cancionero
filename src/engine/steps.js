/* Pasos de una canción para practicar: cada acorde en el orden en que se canta (con las repeticiones).
   En la primera vuelta van los acordes de afuera del paréntesis y en la segunda, los de adentro («E (A)», como en su
   cancionero). opt: un adorno («a veces lo agrego, a veces no»): se puede pasar de largo. */
import { chordOf } from '../lib/music.js';
import { enOrden, deVuelta } from '../lib/song.js';
const syl = (t) => ((t || '').match(/[aeiouáéíóúüAEIOUÁÉÍÓÚÜ]+/g) || []).length;

export function practiceSteps(model) {
  const steps = [];
  for (const r of enOrden(model)) {
    const l = model.lines[r.line], st = deVuelta(l, r.v, r.n);
    l.segs.forEach((s, k) => {
      const n = l.type === 'instr' ? 0 : syl(s.t);
      if (s.c != null && chordOf(s.c) && st[k] !== 'otra') {
        steps.push({ tok: String(s.c).replace(/^\(+|\)+$/g, ''), block: r.block, line: r.line, seg: k, oi: r.oi, syl: l.type === 'instr' ? 4 : n, pass: r.pass, v: r.v, n: r.n, opt: st[k] === 'ad' });
      } else if (steps.length) steps[steps.length - 1].syl += n;
    });
  }
  steps.forEach((s, i) => { s.i = i; s.beats = Math.max(1, Math.min(8, Math.round(s.syl / 2))); });
  return steps;
}
/** paso más cercano (hacia adelante) que esté en ese renglón */
export function stepAtLine(steps, line, from = 0) {
  for (let i = from; i < steps.length; i++) if (steps[i].line === line) return i;
  for (let i = 0; i < from; i++) if (steps[i].line === line) return i;
  return -1;
}
/** paso que corresponde a una posición del seguidor (parte, renglón, acorde) cerca del actual */
export function stepAtPos(steps, pos, from = 0) {
  if (!pos) return from;
  let best = -1, bd = 1e9;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.block !== pos.block || s.line !== pos.line) continue;
    const d = Math.abs(i - from) + (s.seg === pos.seg ? 0 : 0.5) + (pos.oi != null && s.oi !== pos.oi ? 3 : 0) + (pos.pass != null && s.pass !== pos.pass ? 1.5 : 0);
    if (d < bd) { bd = d; best = i; }
  }
  return best >= 0 ? best : from;
}
