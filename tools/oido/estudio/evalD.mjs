// «¿Están tocando «X»?»: falsas alarmas con la canción correcta elegida, y cuánto tarda en darse cuenta si eligieron otra
import fs from 'fs'; import { Seguidor, HZ } from '/home/claude/codigo/src/engine/seguidor.js'; import { LIB, cromas, phones } from './evalj.mjs';
const [RP, S1] = process.argv.slice(2), T0 = JSON.parse(fs.readFileSync('truth.json')), T1 = JSON.parse(fs.readFileSync('sim/truth.json')); const need = +(process.env.P || 0.97), hold = +(process.env.H || 2.5);
const L = [...Object.keys(T0).map((n) => [n, T0[n], `${n}_48.wav`, RP]), ...Object.keys(T1).map((n) => [n, T1[n], `sim/${n}_48.wav`, S1])];
for (const voz of [true, false]) {
  let falsas = 0, tot = 0; const tarda = [], out = [];
  for (const [n, T, wav, dir] of L) {
    const cr = cromas('/home/claude/ear/' + wav), P = voz ? phones(dir, n) : null, hv = voz ? phones(dir, n + '.voz') : null;
    const D = new Seguidor({ library: LIB, setlist: [], opts: { V: [1] } }), otro = T.song === 's15' ? 's16' : 's15'; let k = null, t1 = null, fa = 0, mal = 0;
    for (let t = 0; t < cr.length && (!P || (t + 1) * 36 <= P.length); t++) {
      D.hearFrame({ P: P ? P.subarray(t * 36, t * 36 + 36) : null, C: D.moldes.score(cr[t].c).slice(), hay: hv ? hv[t] : -1, level: cr[t].p }); if (t % 2) continue;
      const d = D.view([], 0); let b = null; for (const x of D.songs) if (!b || x.mass > b.mass) b = x;
      const id = d.song && b.id === d.song.id && b.mass > need ? d.song.id : null; if (!id) k = null; else if (!k || k.id !== id) k = { id, at: t / HZ }; const prop = k && t / HZ - k.at > hold ? k.id : null;
      if (prop && prop !== T.song) fa += 2 / HZ; if (prop === T.song && t1 == null) t1 = t / HZ; if (prop && prop !== T.song && prop !== otro && t1 == null) mal += 2 / HZ;
    }
    falsas += fa; tot += cr.length / HZ; if (t1 != null) tarda.push(t1 - T.segs[0].s); out.push(`${n}:${t1 == null ? 'no' : (t1 - T.segs[0].s).toFixed(0)}${fa ? ' falsa ' + fa.toFixed(0) + 's' : ''}`);
  }
  tarda.sort((a, b) => a - b); console.log(voz ? 'con letra:   ' : 'solo acordes:', `avisos falsos ${(100 * falsas / tot).toFixed(1)} % del tiempo · se da cuenta en ${tarda.length} de ${L.length}, mediana ${tarda.length ? tarda[tarda.length >> 1].toFixed(1) : '-'} s |`, out.join('  '));
}
