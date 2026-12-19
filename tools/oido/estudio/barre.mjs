import { run } from './evalj.mjs';
const G = { wC: [0.08, 0.14, 0.2, 0.3], beta: [6, 9, 14], pJump: [0.003, 0.012], lost: [1e-6, 2e-5] }, N = ['mp', 'vf1', 'vf2', 'nh'];
const ks = Object.keys(G), R = [];
const rec = (i, o) => { if (i === ks.length) { const r = N.map((n) => run(n, '', { ...o, pGrp: o.pJump, pRep: o.pJump / 2 }, { useP: false })); R.push([r.reduce((a, x) => a + x.ok, 0) / N.length, r.map((x) => Math.round(100 * x.ok) + '(' + x.back + ')').join(' '), JSON.stringify(o)]); return; } for (const v of G[ks[i]]) rec(i + 1, { ...o, [ks[i]]: v }); };
rec(0, {}); R.sort((a, b) => b[0] - a[0]); for (const r of R.slice(0, 14)) console.log((100 * r[0]).toFixed(0), r[1], r[2]); console.log('...'); for (const r of R.slice(-3)) console.log((100 * r[0]).toFixed(0), r[1], r[2]);
