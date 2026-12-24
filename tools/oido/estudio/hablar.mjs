// cambios de canción mientras hablan (oraciones, avisos), sin y con guitarra suave: tiene que dar 0.   HAB=habla8 node hablar.mjs '{"od":{},"opts":{}}'
import { vivo } from './vivo.mjs'; const g = JSON.parse(process.argv[2] || '{}'); let n = 0, seg = 0;
const MIS = ['s49', 's54', 's56', 's57', 's59', 's60', 's61'];
for (const k of (process.env.CON || 'h0,h1,h2,h3,h4,g0,g1,g2,g3,g4').split(',')) for (const [cur, sig] of [['s07', null], ['s28', null], ['s54', MIS]]) {
  const O = vivo({ name: k, dir: process.env.HAB || 'habla8', wav: `/home/claude/ear/habla/${k}_48.wav`, lista: [cur, 's16', 's09', 's31'], actual: cur, od: g.od || {}, opts: g.opts || {}, sigDe: sig ? () => sig : null }); let l = cur; const c = []; for (const x of O) if (x.song !== l) { c.push(`${x.at.toFixed(0)}:${x.song}`); l = x.song; n++; }
  if (c.length) console.log('  ', k, cur, sig ? 'misa' : '', 'cambios:', c.join(' '));
} console.log('cambios hablando:', n, JSON.stringify(g));
