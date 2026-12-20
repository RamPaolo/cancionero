import { vivo } from './vivo.mjs'; import { hilo } from './hilo7.mjs'; const od = JSON.parse(process.argv[2] || '{}'); let n = 0, n7 = 0;
for (const k of (process.env.CON || 'h0,h1,h2,h3,h4,g0,g1,g2,g3,g4').split(',')) for (const cur of ['s07', 's28']) {
  const a = { name: k, dir: process.env.HAB || 'hablaf', wav: `/home/claude/ear/habla/${k}_48.wav`, lista: [cur, 's16', 's09', 's31'], actual: cur }, O = vivo({ ...a, od }); let l = cur; const c = []; for (const x of O) if (x.song !== l) { c.push(`${x.at.toFixed(0)}:${x.song}`); l = x.song; n++; }
  const n3 = O.filter((x) => x.niv === 3).length / O.length; let O7 = [], c7 = []; if (!process.env.SOLO) { O7 = hilo(a); l = cur; for (const x of O7) if (x.song !== l) { c7.push(`${x.at.toFixed(0)}:${x.song}`); l = x.song; n7++; } }
  console.log(k, cur, 'cambios:', c.join(' ') || '-', `| señala renglón ${(100 * n3).toFixed(0)} % | v7:`, c7.join(' ') || '-');
} console.log('total', n, 'v7', n7);
