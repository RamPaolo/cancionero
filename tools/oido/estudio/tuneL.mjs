// ¿Y si cantan una letra distinta a la de la hoja? Se cambian palabras de la hoja (no del canto): 1 de cada 5, y algún renglón entero.
// Además: presentaciones con vueltas de verdad (que sí salte cuando corresponde).
import fs from 'fs'; import { live } from './evalv.mjs'; import { LIB } from './evalj.mjs';
const [RP, S1, S2, gj] = process.argv.slice(2), grid = JSON.parse(gj), T0 = JSON.parse(fs.readFileSync('truth.json')), T1 = JSON.parse(fs.readFileSync('sim/truth.json')), T2 = JSON.parse(fs.readFileSync('sim2/truth.json'));
const W = []; for (const { model } of LIB) for (const l of model.lines) if (l.segs) for (const w of l.segs.map((g) => g.t).join('').split(/[^\p{L}]+/u)) if (w.length > 2) W.push(w);
function cambia(model, seed) {
  let z = seed * 7919 + 17; const rnd = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; };
  const ya = new Map();          // los renglones iguales cambian igual (si no, saltaría con razón a la copia que sí calza)
  const otro = (full) => { const k = full.toLowerCase().replace(/[^\p{L}]+/gu, ' ').trim(); if (!ya.has(k)) { const todo = rnd() < 0.08; ya.set(k, k.split(' ').map((w) => (w.length > 2 && (todo || rnd() < 0.2) ? W[Math.floor(rnd() * W.length)].slice(0, Math.max(3, w.length + 1)) : null))); } const ws = ya.get(k); let q = 0; return full.replace(/\p{L}+/gu, (w) => ws[q++] ?? w); };
  return { ...model, lines: model.lines.map((l) => {
    if (!l.segs || l.type === 'instr') return l;
    const full = l.segs.map((g) => g.t).join(''), t2 = otro(full), ch = []; let p = 0; for (const g of l.segs) { if (g.c != null) ch.push([Math.round((p * t2.length) / Math.max(1, full.length)), g.c]); p += g.t.length; }
    const segs = []; if (!ch.length || ch[0][0] > 0) segs.push({ c: null, t: t2.slice(0, ch.length ? ch[0][0] : t2.length) }); ch.forEach(([a, c], q) => segs.push({ c, t: t2.slice(a, q + 1 < ch.length ? ch[q + 1][0] : t2.length) })); return { ...l, segs };
  }) };
}
for (const opts of grid) {
  const R = {}, add = (k, r) => { const x = (R[k] = R[k] || [0, 0, 0, 0]); x[0] += r.ok; x[1] += r.near; x[2] += r.jumps; x[3]++; };
  for (const n of Object.keys(T0)) add('reales', live(n, RP, { opts }));
  for (const sd of [1, 2, 3]) {
    const todas = [...Object.keys(T0).filter((n) => n !== 'vf2').map((n) => [n, T0[n], RP, null]), ...(sd < 3 ? Object.keys(T1).map((n) => [n, T1[n], S1, `/home/claude/ear/sim/${n}_48.wav`]) : [])];
    for (const [n, T, dir, wav] of todas) { const e = LIB.find((s) => s.id === T.song), m0 = e.model; e.model = cambia(m0, sd * 31 + n.length + n.charCodeAt(n.length - 1)); add(wav ? 'letra distinta (sim)' : 'letra distinta (reales)', live(n, dir, wav ? { opts, truth: T, wav } : { opts })); e.model = m0; }
  }
  for (const n of Object.keys(T2)) add('vueltas', live(n, S2, { opts, truth: T2[n], wav: `/home/claude/ear/sim2/${n}_48.wav` }));
  console.log(JSON.stringify(opts).padEnd(40), Object.entries(R).map(([k, v]) => `${k} ${(100 * v[0] / v[3]).toFixed(1)}/${(100 * v[1] / v[3]).toFixed(1)} s${(v[2] / v[3]).toFixed(2)}`).join('  '));
}
