// Dentro de la canción: al saltar de parte (fuera de orden), ¿cuánto tarda en ubicarse? y ¿cuántas veces se va a otra parte sin motivo?
import fs from 'fs'; import { live } from './evalv.mjs'; import { HZ } from '/home/claude/codigo/src/engine/seguidor.js'; import { LIB } from './evalj.mjs'; import { sungLines } from '/home/claude/codigo/src/engine/seguidor.js';
const grid = JSON.parse(process.argv[2] || '[{}]'), SE = (process.env.SES || 'mez:mezf:^v').split(',').map((x) => x.split(':')), VOZ = (process.env.VOZ || '1').split(',').map(Number), T0 = JSON.parse(fs.readFileSync('truth.json'));
const sig = {}; for (const { id, model } of LIB) { const L = sungLines(model).map((x) => x.line), s = new Set(); for (let i = 0; i + 1 < L.length; i++) s.add(L[i] + '>' + L[i + 1]); sig[id] = s; }
for (const voz of VOZ) for (const opts of grid) {
  const A = { ok: 0, near: 0, n: 0 }, B = { ok: 0, near: 0, n: 0 }, rec = []; let no = 0, jf = 0, dur = 0; const R = { ok: 0, near: 0, n: 0, j: 0 };
  for (const [D, F, re] of SE) { const TR = JSON.parse(fs.readFileSync(`${D}/truth.json`));
    for (const n of Object.keys(TR).filter((x) => new RegExp(re || '.').test(x))) {
      const T = TR[n], r = live(n, F, { opts, useP: !!voz, truth: T, wav: `/home/claude/ear/${D}/${n}_48.wav` }), w = T.dur || T.segs[T.segs.length - 1].e; A.ok += r.ok * w; A.near += r.near * w; A.n += w; dur += w;
      // saltos de verdad: cuánto tarda en mostrar el renglón (o uno al lado)
      const ev = r.log.map((s) => { const m = /^([\d.]+):(?:(\S+) )?L(\d+)/.exec(s); return { t: +m[1], l: +m[3] }; }), at = (t) => { let l = null; for (const e of ev) { if (e.t > t) break; l = e.l; } return l; };
      T.segs.forEach((g, i) => { if (!i || g.song !== T.song) return; const a = T.segs[i - 1].line, b = g.line; if (sig[T.song].has(a + '>' + b)) return; const fin = (T.segs.slice(i + 1).find((z, j) => !sig[T.song].has(T.segs[i + j].line + '>' + z.line)) || { s: T.dur || 1e9 }).s; let t = g.s, ok = null; for (; t < fin; t += 0.08) { const v = T.segs.filter((z) => t >= z.s - 0.4 && t <= z.e + 0.8).map((z) => z.line), l = at(t); if (v.some((x) => x === l)) { ok = t - g.s; break; } } if (ok == null) no++; else rec.push(ok); });
      // saltos falsos: se fue a un renglón lejos del que cantaban
      for (let i = 1; i < ev.length; i++) { const t = ev[i].t, v = T.segs.filter((z) => t >= z.s - 1.5 && t <= z.e + 1.5).map((z) => z.line); if (v.length && !v.some((x) => Math.abs(x - ev[i].l) <= 1) && !sig[T.song].has(ev[i - 1].l + '>' + ev[i].l)) jf++; }
    } }
  for (const n of ['mp', 'nh', 'nhA', 'vf1', 'vf2', 'vaA', 'va']) { if (!voz && /A$|vf2/.test(n)) continue; const r = live(n, process.env.FIN || 'fin', { opts, useP: !!voz }); R.ok += r.ok; R.near += r.near; R.j += r.jumps; R.n++; }
  rec.sort((a, b) => a - b); const q = (p) => (rec.length ? rec[Math.min(rec.length - 1, Math.floor(p * rec.length))].toFixed(1) : '-');
  console.log(voz ? 'VOZ' : 'ACO', JSON.stringify(opts).padEnd(70), `en orden ${(100 * R.ok / R.n).toFixed(1)}/${(100 * R.near / R.n).toFixed(1)} s${R.j} | vueltas ${(100 * A.ok / A.n).toFixed(1)}/${(100 * A.near / A.n).toFixed(1)} | tras un salto (${rec.length + no}): mediana ${q(0.5)} s, 80 % ${q(0.8)}, 95 % ${q(0.95)}, nunca ${no} | saltos falsos ${jf} en ${(dur / 60).toFixed(0)} min`);
}
