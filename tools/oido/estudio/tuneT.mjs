// Todo junto: reales (las 6), simuladas en orden (limpias y con acordes equivocados) y con vueltas
import fs from 'fs'; import { live } from './evalv.mjs';
const [RP, S1, S2, gj] = process.argv.slice(2), grid = JSON.parse(gj), T1 = JSON.parse(fs.readFileSync('sim/truth.json')), T2 = JSON.parse(fs.readFileSync('sim2/truth.json'));
for (const opts of grid) {
  const R = {}, add = (k, r) => { const x = (R[k] = R[k] || [0, 0, 0, 0]); x[0] += r.ok; x[1] += r.near; x[2] += r.jumps; x[3]++; }, rs = [];
  for (const n of ['mp', 'nh', 'nhA', 'vf1', 'vf2', 'vaA']) { const r = live(n, RP, { opts }); add('reales', r); rs.push((100 * r.ok).toFixed(0) + '/' + (100 * r.near).toFixed(0)); }
  for (const n of Object.keys(T1)) { const o = { opts, truth: T1[n], wav: `/home/claude/ear/sim/${n}_48.wav` }; add('orden', live(n, S1, o)); add('mal', live(n, S1, { ...o, mal: 1 })); }
  for (const n of Object.keys(T2)) add('vueltas', live(n, S2, { opts, truth: T2[n], wav: `/home/claude/ear/sim2/${n}_48.wav` }));
  console.log(JSON.stringify(opts).padEnd(44), Object.entries(R).map(([k, v]) => `${k} ${(100 * v[0] / v[3]).toFixed(1)}/${(100 * v[1] / v[3]).toFixed(1)} s${(v[2] / v[3]).toFixed(1)}`).join('  '), '|', rs.join(' '));
}
