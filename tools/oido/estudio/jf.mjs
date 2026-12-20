// Lista los saltos falsos dentro de la canción (para comparar oídos): node jf.mjs mez mezh ^v
import fs from 'fs'; import { live } from './evalv.mjs'; import { LIB } from './evalj.mjs'; import { sungLines } from '/home/claude/codigo/src/engine/seguidor.js';
const [D, F, re] = process.argv.slice(2); const opts = { lost: 1e-5, holdV: 0.35 };
const TR = JSON.parse(fs.readFileSync(`${D}/truth.json`)); const sig = {}, txt = {};
for (const { id, model } of LIB) { const S = sungLines(model), L = S.map((x) => x.line), s = new Set(); for (let i = 0; i + 1 < L.length; i++) s.add(L[i] + '>' + L[i + 1]); sig[id] = s; txt[id] = Object.fromEntries(S.map((x) => [x.line, (x.text || x.letra || x.w || '').toString().slice(0, 38)])); }
let tot = 0, mal = 0, dur = 0; const por = {};
for (const n of Object.keys(TR).filter((x) => new RegExp(re || '.').test(x))) {
  const T = TR[n], r = live(n, F, { opts, useP: true, truth: T, wav: `/home/claude/ear/${D}/${n}_48.wav` }); dur += T.dur || T.segs.at(-1).e;
  const ev = r.log.map((s) => { const m = /^([\d.]+):(?:(\S+) )?L(\d+)/.exec(s); return { t: +m[1], l: +m[3] }; });
  for (let i = 1; i < ev.length; i++) { const t = ev[i].t, v = T.segs.filter((z) => t >= z.s - 1.5 && t <= z.e + 1.5).map((z) => z.line);
    if (v.length && !v.some((x) => Math.abs(x - ev[i].l) <= 1) && !sig[T.song].has(ev[i - 1].l + '>' + ev[i].l)) { const hasta = (ev[i + 1] || { t: t + 5 }).t; tot++; mal += Math.min(20, hasta - t); por[n] = (por[n] || 0) + 1;
      console.log(`${n} ${T.song} t=${t.toFixed(1)} canta L${v.join('/')} «${txt[T.song][v[0]] || ''}» y mostró L${ev[i].l} «${txt[T.song][ev[i].l] || ''}» durante ${(hasta - t).toFixed(1)} s (venía de L${ev[i - 1].l})`); } } }
console.log(`total ${tot} saltos, ${mal.toFixed(0)} s en ${(dur / 60).toFixed(0)} min`, JSON.stringify(por));
