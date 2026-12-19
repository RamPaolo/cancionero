// Prueba varias combinaciones a la vez: solo acordes, en las reales y las simuladas, limpias y con acordes equivocados
import fs from 'fs';
import { live } from './evalv.mjs';
const D = '/home/claude/ear/sim', TR = JSON.parse(fs.readFileSync(D + '/truth.json')), REAL = ['mp', 'vf1', 'nh'];
const grid = JSON.parse(process.argv[2]);
for (const opts of grid) {
  const R = { real: [0, 0, 0, 0], sim: [0, 0, 0, 0], realMal: [0, 0, 0, 0], simMal: [0, 0, 0, 0] }; const add = (k, r) => { R[k][0] += r.ok; R[k][1] += r.near; R[k][2] += r.jumps; R[k][3]++; };
  for (const n of REAL) { add('real', live(n, null, { opts, useP: false })); for (const m of [1, 2, 3]) add('realMal', live(n, null, { opts, useP: false, mal: m })); }
  for (const n of Object.keys(TR)) { const o = { opts, useP: false, truth: TR[n], wav: `${D}/${n}_48.wav` }; add('sim', live(n, null, o)); add('simMal', live(n, null, { ...o, mal: 1 })); }
  console.log(JSON.stringify(opts).padEnd(46), Object.entries(R).map(([k, v]) => `${k} ${(100 * v[0] / v[3]).toFixed(1)}/${(100 * v[1] / v[3]).toFixed(1)} s${(v[2] / v[3]).toFixed(1)}`).join('  '));
}
