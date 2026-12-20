// El segundo seguidor (todas las canciones): cuánto tarda en estar seguro de la canción nueva y cuántas veces se equivoca, según cuánta ventaja se le pide
import fs from 'fs'; import { Seguidor, HZ } from '/home/claude/codigo/src/engine/seguidor.js'; import { LIB, cromas, phones } from './evalj.mjs'; import { verdad } from './verdad.mjs';
const SE = (process.env.SES || 'mez:mezf').split(',').map((x) => x.split(':')), solo = process.env.SOLO || '^[ca]', grid = JSON.parse(process.argv[2] || '[{}]'), VOZ = (process.env.VOZ || '1,0').split(',').map(Number);
const KS = [[3, 0], [6, 0], [10, 0], [3, 0.5], [6, 0.5], [3, 1], [6, 1], [10, 1], [3, 1.6], [6, 1.6], [3, 2.5], [6, 2.5]];
for (const voz of VOZ) for (const g of grid) {
  const st = KS.map(() => ({ d: [], no: 0, fa: 0, faT: 0 })); let dur = 0, ms = 0;
  for (const [D, F] of SE) { const TR = JSON.parse(fs.readFileSync(`${D}/truth.json`));
    for (const n of Object.keys(TR).filter((x) => new RegExp(solo).test(x))) {
      const T = TR[n], cr = cromas(`/home/claude/ear/${D}/${n}_48.wav`), P = voz ? phones(F, n) : null, hv = voz ? phones(F, n + '.voz') : null, S = new Seguidor({ library: LIB, setlist: [], opts: { V: [1], ...g } });
      const ch = []; T.segs.forEach((z, i) => { if (!i || z.song !== T.segs[i - 1].song) ch.push({ t: z.s, song: z.song, e: (T.segs.slice(i).find((y) => y.song !== z.song) || { s: 1e9 }).s, got: KS.map(() => null) }); });
      const run = KS.map(() => null); const t0 = performance.now();
      for (let t = 0; t < cr.length && (!P || (t + 1) * 36 <= P.length); t++) {
        S.hearFrame({ P: P ? P.subarray(t * 36, t * 36 + 36) : null, C: S.moldes.score(cr[t].c).slice(), hay: hv ? hv[t] : -1, level: cr[t].p }); if (t % 2) continue;
        const at = t / HZ; let a = null, b = null; for (const x of S.songs) if (!a || x.mass > a.mass) { b = a; a = x; } else if (!b || x.mass > b.mass) b = x;
        const marg = Math.log(a.mass / Math.max(1e-9, 1 - a.mass)), v = verdad(T.segs, at), vv = v || verdad(T.segs, at + 1.5) || verdad(T.segs, at - 2.5);
        KS.forEach(([m, h], k) => { if (marg < m) { run[k] = null; return; } if (!run[k] || run[k].id !== a.id) run[k] = { id: a.id, at, dicho: false }; if (at - run[k].at < h) return;
          const c = ch.find((z) => at >= z.t - 0.5 && at < z.e && z.song === a.id); if (c && c.got[k] == null) c.got[k] = at - c.t;
          if (vv && vv.song !== a.id) { const prev = ch[ch.findIndex((z) => z.song === vv.song && at >= z.t - 2.5) - 1]; if (!(prev && prev.song === a.id)) { st[k].faT += 2 / HZ; if (!run[k].dicho) { st[k].fa++; run[k].dicho = true; } } } });
      }
      ms += performance.now() - t0; dur += cr.length / HZ; ch.forEach((c, i) => KS.forEach((_, k) => { if (!i) return; if (c.got[k] == null) st[k].no++; else st[k].d.push(c.got[k]); }));
    } }
  console.log(voz ? 'VOZ    ' : 'ACORDES', JSON.stringify(g), `${(dur / 60).toFixed(0)} min, ${(ms / dur / 10).toFixed(1)} % del tiempo real`);
  KS.forEach(([m, h], k) => { const d = st[k].d.sort((a, b) => a - b), q = (p) => d.length ? d[Math.min(d.length - 1, Math.floor(p * d.length))].toFixed(1) : '-'; console.log(`   ventaja ${m} nats, ${h} s sostenido: mediana ${q(0.5)} s · 80 % en ${q(0.8)} s · 95 % en ${q(0.95)} · no se entera ${st[k].no} de ${d.length + st[k].no} · equivocadas ${st[k].fa} (${st[k].faT.toFixed(0)} s)`); });
}
