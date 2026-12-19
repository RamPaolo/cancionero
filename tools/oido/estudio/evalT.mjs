// La misma grabación, pero sonando en otro tono que la hoja (como con cejilla): ¿se da cuenta y sigue igual?
import fs from 'fs'; import { Seguidor, HZ } from '/home/claude/codigo/src/engine/seguidor.js'; import { LIB, cromas, phones, okLines } from './evalj.mjs';
const [RP, S1] = process.argv.slice(2), T0 = JSON.parse(fs.readFileSync('truth.json')), T1 = JSON.parse(fs.readFileSync('sim/truth.json'));
const L = [...['mp', 'vf1', 'nh', 'nhA'].map((n) => [n, T0[n], `${n}_48.wav`, RP]), ...['s01', 's12', 's20', 's25', 's30', 's40', 's47', 's62'].map((n) => [n, T1[n], `sim/${n}_48.wav`, S1])];
for (const voz of [true, false]) for (const k of (process.env.K || "0,2,5,7,10").split(",").map(Number)) {
  let ok = 0, near = 0, N = 0; const det = [];
  for (const [n, T, wav, dir] of L) {
    const cr = cromas('/home/claude/ear/' + wav), P = voz ? phones(dir, n) : null, hv = voz ? phones(dir, n + '.voz') : null;
    const S = new Seguidor({ library: LIB, setlist: [T.song] }), D = new Seguidor({ library: LIB, setlist: [], opts: { V: [1] } }); S.setCurrent(T.song, 0); let tk = null, cam = []; D.tonos(T.song, 0); let o1 = 0, n1 = 0, m = 0;
    for (let t = 0; t < cr.length && (!P || (t + 1) * 36 <= P.length); t++) {
      const c = new Float32Array(12); for (let p = 0; p < 12; p++) c[(p + k) % 12] = cr[t].c[p]; const C = S.moldes.score(c), C2 = D.moldes.score(c), f = { P: P ? P.subarray(t * 36, t * 36 + 36) : null, hay: hv ? hv[t] : -1, level: cr[t].p };
      S.hearFrame({ ...f, C }); D.hearFrame({ ...f, C: C2 }); if (t % 3) continue;
      const r = S.view([], 8); let b = null; for (const x of D.songs) if (!b || x.mass > b.mass) b = x; const o = b && b.id === S.cur.id && b.tr !== S.cur.tr && b.mass > 0.97;
      if (!o) tk = null; else if (!tk || tk.tr !== b.tr) tk = { tr: b.tr, at: t / HZ }; else if (t / HZ - tk.at > (voz && D.letra() ? 3 : 6)) { S.afina(b.tr, b); cam.push(`${b.tr}@${(t / HZ).toFixed(0)}s`); tk = null; }
      const g = okLines(T.segs, t / HZ); if (!g) continue; m++; if (r.pos && g.includes(r.pos.line)) o1++; else if (r.pos && g.some((x) => Math.abs(x - r.pos.line) <= 1)) n1++;
    }
    ok += o1 / m; near += (o1 + n1) / m; N++; det.push(n + ':' + (cam.join(',') || '-') + ' ' + (100 * o1 / m).toFixed(0));
  }
  console.log(voz ? 'letra  ' : 'acordes', 'suena +' + k, `renglón ${(100 * ok / N).toFixed(1)}/${(100 * near / N).toFixed(1)} |`, det.join('  '));
}
