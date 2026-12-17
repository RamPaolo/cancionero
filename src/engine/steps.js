/* Pasos de una canción para practicar: cada acorde en el orden en que se canta (con las repeticiones). */
import { chordOf } from '../lib/music.js';
import { lineText, lineRepeat } from '../lib/song.js';
const syl = (t) => ((t || '').match(/[aeiouáéíóúüAEIOUÁÉÍÓÚÜ]+/g) || []).length;

export function practiceSteps(model) {
  const steps = [];
  model.order.forEach((bid, oi) => {
    const b = model.blocks[bid];
    let group = [];
    for (const li of b.lines) {
      const l = model.lines[li];
      if (!l.segs) continue;
      const evs = [];
      for (let si = 0; si < l.segs.length; si++) {
        const s = l.segs[si];
        if (s.c != null && chordOf(s.c)) evs.push({ tok: String(s.c).replace(/^\(+|\)+$/g, ''), block: bid, line: li, seg: si, oi, syl: l.type === 'instr' ? 4 : syl(s.t) });
        else if (evs.length) evs[evs.length - 1].syl += syl(s.t);
        else if (group.length && group[group.length - 1].length) { const g = group[group.length - 1]; g[g.length - 1].syl += syl(s.t); }
        else if (steps.length) steps[steps.length - 1].syl += syl(s.t);
      }
      if (!evs.length && l.type !== 'instr') {
        const t = syl(lineText(l));
        const g = group.length && group[group.length - 1].length ? group[group.length - 1] : null;
        if (g) g[g.length - 1].syl += t; else if (steps.length) steps[steps.length - 1].syl += t;
      }
      group.push(evs);
      const rep = l.type === 'instr' ? 1 : lineRepeat(l);
      if (rep > 1) {
        for (let r = 0; r < rep; r++) for (const g of group) for (const e of g) steps.push({ ...e, pass: r });
        group = [];
      }
    }
    for (const g of group) for (const e of g) steps.push({ ...e, pass: 0 });
  });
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
    const d = Math.abs(i - from) + (s.seg === pos.seg ? 0 : 0.5) + (pos.oi != null && s.oi !== pos.oi ? 3 : 0);
    if (d < bd) { bd = d; best = i; }
  }
  return best >= 0 ? best : from;
}
