// Dos horas seguidas con el mismo oyente (como una reunión entera): ¿se pone lento, gasta memoria o se confunde al final?
import fs from 'fs'; import { Oyente } from '/home/claude/codigo/src/engine/oyente.js'; import { HZ } from '/home/claude/codigo/src/engine/seguidor.js'; import { LIB, cromas, phones } from './evalj.mjs'; import { verdad } from './verdad.mjs';
const MIN = +process.argv[2] || 120, ses = [['mez', 'mezh', /^[cv]/], ['habla', 'hablah', /^[hg]/]].flatMap(([D, F, re]) => { const T = JSON.parse(fs.readFileSync(`${D}/truth.json`)); return Object.keys(T).filter((n) => re.test(n)).map((n) => ({ n, D, F, T: T[n] })); });
const c = ses.filter((s) => s.D === 'mez'), h = ses.filter((s) => s.D === 'habla'); let total = 0, k = 0; const mem = () => { global.gc && global.gc(); return process.memoryUsage().heapUsed / 1e6; };
let set = [c[0].T.song]; const O = new Oyente({ library: LIB, setlist: set, medleys: {}, durs: {}, otras: true }); O.actual(set[0], 0, null, true);
let win = { t0: performance.now(), fr: 0, n: 0, ok: 0, tarda: [], falsos: 0, max: 0 }, base = mem(); const rows = [];
while (total < MIN * 60) {
  const s = (k % 4 === 3 && h.length) ? h[(k >> 2) % h.length] : c[k % c.length]; k++; const wav = `/home/claude/ear/${s.D}/${s.n}_48.wav`, cr = cromas(wav), P = phones(s.F, s.n), hv = phones(s.F, s.n + '.voz'), segs = (s.T.segs || []).map((g) => ({ ...g, song: g.song || s.T.song })); let fed = 0; const sc = [], score = (t) => sc[t] || (sc[t] = O.moldes.score(cr[t].c).slice()); let pend = [], prev = O.cur;
  segs.forEach((g, i) => { if (i ? g.song !== segs[i - 1].song : g.song !== O.cur) pend.push({ t: g.s, song: g.song, done: false }); });
  for (let now = 0; now < cr.length; now++) {
    const c1 = now - 2, pEnd = Math.floor(((now / HZ) - 0.4575 - 0.06) / 0.32) * 8 + 8, lim = Math.min(c1 + 1, pEnd), at = now / HZ, a = performance.now();
    for (; fed < lim; fed++) O.oye({ P: (fed + 1) * 36 <= P.length ? P.subarray(fed * 36, fed * 36 + 36) : null, C: score(fed), hay: hv && fed < hv.length ? hv[fed] : -1, level: cr[fed].p });
    win.fr++; if (now % 2) continue;
    const Cs = []; for (let j = fed; j <= c1; j++) if (j >= 0) Cs.push(score(j)); O.ver(Cs, Math.max(0, now - Math.max(fed, c1 + 1)) + O.S.o.ahead, true); const d = performance.now() - a; if (d > win.max) win.max = d;
    if (O.cur !== prev) { if (!set.includes(O.cur)) { set.splice(set.indexOf(prev) + 1, 0, O.cur); O.ponLista(set); } const v = verdad(segs, at) || verdad(segs, at + 1.5) || verdad(segs, at - 2); if (!v || v.song !== O.cur) { win.falsos++; console.log('   falso', s.n, at.toFixed(1), prev, '→', O.cur, 'era', v ? v.song + ' L' + v.lines[0] : '-'); } prev = O.cur; }
    for (const p of pend) if (!p.done && at >= p.t - 0.5 && O.cur === p.song) { p.done = true; win.tarda.push(Math.max(0, at - p.t)); }
    const v = verdad(segs, at); if (v) { win.n++; if (v.song === O.cur) win.ok++; }
  }
  total += cr.length / HZ;
  if (total >= (rows.length + 1) * 15 * 60 || total >= MIN * 60) { win.tarda.sort((a, b) => a - b); const r = `${(total / 60).toFixed(0).padStart(4)} min | canción bien ${(100 * win.ok / win.n).toFixed(1)} % | cambios ${win.tarda.length}, mediana ${(win.tarda[win.tarda.length >> 1] || 0).toFixed(1)} s | falsos ${win.falsos} | ${((performance.now() - win.t0) / win.fr).toFixed(2)} ms por cuadro (peor ${win.max.toFixed(0)}) | memoria ${(mem() - base).toFixed(1)} MB | lista ${set.length}`; rows.push(r); console.log(r); win = { t0: performance.now(), fr: 0, n: 0, ok: 0, tarda: [], falsos: 0, max: 0 }; }
}
