// Evalúa lo que MOSTRARÍA la pantalla, en vivo y con los retrasos de verdad: la letra llega en trozos de 320 ms, los acordes 85 ms tarde
import fs from 'fs';
import { Seguidor, HZ } from '/home/claude/codigo/src/engine/seguidor.js';
import { LIB, cromas, phones, okLines } from './evalj.mjs';
const TRUTH = JSON.parse(fs.readFileSync('/home/claude/ear/truth.json'));
export function live(name, dir, { opts = {}, useP = true, useC = true, sid = null, start = null, setlist = null, durs = {}, from = 0, libre = false, truth = null, wav = null, mal = 0 } = {}) {
  const T = truth || TRUTH[name], id = sid || T.song, cr = cromas(wav || `/home/claude/ear/${name}_48.wav`), P = useP ? phones(dir, name) : null, hv = useP ? phones(dir, name + '.voz') : null;
  const S = new Seguidor({ library: LIB, opts, durs, setlist: setlist || [id] }); if (!libre) S.setCurrent(id, 0, start);
  let fed = 0, n = 0, ok = 0, near = 0, jumps = 0, last = null, t1 = null, ideal = 0, song = 0; const log = [], sc = []; const p36 = new Float64Array(36);
  for (let t = 0; t < cr.length; t++) sc.push(S.moldes.score(cr[t].c).slice());
  // acordes equivocados (o distintos a los de la hoja) durante 1 a 2,5 s, cada tanto: se copian de otro momento de la misma canción
  if (mal) { let z = mal * 7919 + 13; const rnd = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; }; const or = sc.slice(); for (let t = Math.round(6 * HZ); t < cr.length - 80;) { const L = Math.round((1 + 1.5 * rnd()) * HZ), a = Math.floor(rnd() * (cr.length - L)); for (let j = 0; j < L; j++) sc[t + j] = or[a + j]; t += L + Math.round((5 + 8 * rnd()) * HZ); } }
  for (let now = 0; now < cr.length; now++) {
    // «now»: cuadro de reloj. Hay acordes hasta now-2 (85 ms); hay letra hasta el último trozo completo
    const c1 = now - 2, pEnd = P ? Math.floor(((now / HZ) - 0.4575 - 0.03) / 0.32) * 8 + 8 : c1 + 1;         // 30 ms de cálculo
    const lim = Math.min(c1 + 1, pEnd);
    for (; fed < lim; fed++) { let p = null; if (P && (fed + 1) * 36 <= P.length) { for (let z = 0; z < 36; z++) p36[z] = P[fed * 36 + z]; p = p36; } S.hearFrame({ P: p, C: useC ? sc[fed] : null, hay: hv && fed < hv.length ? hv[fed] : -1, level: cr[fed].p }); }
    if (now % 3) continue;
    const Cs = []; if (useC) for (let j = fed; j <= c1; j++) if (j >= 0) Cs.push(sc[j]);
    const r = S.view(Cs, Math.max(0, now - Math.max(fed, c1 + 1)) + (opts.ahead ?? S.o.ahead));
    const line = r.pos && r.song.id === T.song ? r.pos.line : null, sec = now / HZ;
    if (r.pos && (last == null || last.q !== r.pos.q || last.id !== r.song.id)) { if (last && last.id === r.song.id && r.pos.q !== last.q + 1) jumps++; last = { q: r.pos.q, id: r.song.id }; log.push(`${sec.toFixed(1)}:${r.song.id !== T.song ? r.song.id + ' ' : ''}L${r.pos.line}${r.pos.pass ? "'" : ''}(${r.sure})`); }
    const g = okLines(T.segs, sec); if (!g) continue;
    n++; if (r.song && r.song.id === T.song) { song++; if (t1 == null) t1 = sec; } if (line == null) continue; if (g.includes(line)) ok++; else if (g.some((x) => Math.abs(x - line) <= 1)) near++;
  }
  return { ok: ok / n, near: (ok + near) / n, song: song / n, t1, jumps, log, S };
}
if (process.argv[1].endsWith('evalv.mjs')) {
  const [dir, oj, ...names] = process.argv.slice(2), opts = JSON.parse(oj || '{}');
  for (const n of names.length ? names : ['mp', 'vf1', 'vf2', 'nh', 'nhA', 'vaA']) {
    const f = (r) => `${(100 * r.ok).toFixed(0)}/${(100 * r.near).toFixed(0)}${r.jumps ? ' s' + r.jumps : ''}`;
    const A = live(n, dir, { opts, useP: false }), C = live(n, dir, { opts }), L = live(n, dir, { opts, libre: true, setlist: [] });
    console.log(n.padEnd(4), 'solo acordes', f(A).padEnd(10), '| todo junto', f(C).padEnd(10), '| sin elegir canción', f(L).padEnd(10), `canción ${(100 * L.song).toFixed(0)}% desde ${L.t1}s`);
    if (process.env.VER) console.log('    todo:', C.log.join(' '), '\n    libre:', L.log.join(' ')); if (process.env.VERA) console.log('    acordes:', A.log.join(' '));
  }
}
