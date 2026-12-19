// El seguidor en otras canciones (presentaciones simuladas, sim/): solo acordes y, si hay carpeta de sonidos, todo junto
import fs from 'fs';
import { live } from './evalv.mjs';
const [dir, oj, ...names] = process.argv.slice(2), opts = JSON.parse(oj || '{}'), D = process.env.SIM || '/home/claude/ear/sim', TR = JSON.parse(fs.readFileSync(D + '/truth.json'));
const f = (r) => `${(100 * r.ok).toFixed(0)}/${(100 * r.near).toFixed(0)}${r.jumps ? ' s' + r.jumps : ''}`; const M = { a: [0, 0], c: [0, 0], n: 0 };
for (const n of names.length ? names : Object.keys(TR)) {
  const o = { opts, truth: TR[n], wav: `${D}/${n}_48.wav` }, A = live(n, dir, { ...o, useP: false }), C = dir !== '-' ? live(n, dir, o) : null;
  M.n++; M.a[0] += A.ok; M.a[1] += A.near; if (C) { M.c[0] += C.ok; M.c[1] += C.near; }
  console.log(n.padEnd(4), 'solo acordes', f(A).padEnd(10), C ? '| todo junto ' + f(C) : '');
  if (process.env.VER) { console.log('    verdad:', TR[n].segs.map((s) => `${s.s.toFixed(1)}:L${s.line}`).join(' ')); console.log('    acordes:', A.log.join(' ')); if (C) console.log('    todo:', C.log.join(' ')); }
}
console.log('promedio: solo acordes', M.a.map((x) => (100 * x / M.n).toFixed(1)).join('/'), dir !== '-' ? '| todo junto ' + M.c.map((x) => (100 * x / M.n).toFixed(1)).join('/') : '');
