// Combinaciones con la voz: las 6 grabaciones (held-out primero: mp, nh, nhA)
import { live } from './evalv.mjs';
const dir = process.argv[2], grid = JSON.parse(process.argv[3]), N = (process.argv[4] || 'mp,nh,nhA,vf1,vf2,vaA').split(',');
for (const opts of grid) { const s = [], h = [0, 0]; for (const n of N) { const r = live(n, dir, { opts }); s.push(`${n} ${(100 * r.ok).toFixed(0)}/${(100 * r.near).toFixed(0)}${r.jumps ? ' s' + r.jumps : ''}`); h[0] += r.ok; h[1] += r.near; } console.log(JSON.stringify(opts).padEnd(50), s.map((x) => x.padEnd(14)).join(''), '=', h.map((x) => (100 * x / N.length).toFixed(1)).join('/')); }
