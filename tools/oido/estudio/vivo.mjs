// La app de verdad en chico: el oyente nuevo, con los retrasos del celular, en las sesiones armadas. Mide lo que ve la gente.
import fs from 'fs'; import { Oyente } from '/home/claude/codigo/src/engine/oyente.js'; import { HZ } from '/home/claude/codigo/src/engine/seguidor.js'; import { LIB, cromas, phones } from './evalj.mjs'; import { verdad } from './verdad.mjs';
export function vivo({ name, dir, wav = null, useP = true, lista = [], actual = null, medleys = {}, opts = {}, od = {}, durs = {}, otras = true, cada = null, gestos = [], sigDe = null }) {
  const cr = cromas(wav || `/home/claude/ear/${name}_48.wav`), P = useP ? phones(dir, name) : null, hv = useP ? phones(dir, name + '.voz') : null;
  let set = lista.slice(), fed = 0, G = gestos.slice(); const O = new Oyente({ library: LIB, setlist: set, medleys, durs, opts, od, otras }), out = [], sc = []; if (actual) O.actual(actual, 0, null, true);
  const score = (t) => sc[t] || (sc[t] = O.moldes.score(cr[t].c).slice());
  let us = null; for (let now = 0; now < cr.length; now++) {
    if (sigDe && now % 25 === 0) { const v = sigDe(now / HZ), k = v.join(); if (k !== us) { us = k; O.ponLista(set, v); } }       // (misa: los cantos del momento de ahora y del que sigue)
    const c1 = now - 2, pEnd = P ? Math.floor(((now / HZ) - 0.4575 - 0.06) / 0.32) * 8 + 8 : c1 + 1, lim = Math.min(c1 + 1, pEnd), at = now / HZ;
    for (; fed < lim; fed++) O.oye({ P: P && (fed + 1) * 36 <= P.length ? P.subarray(fed * 36, fed * 36 + 36) : null, C: score(fed), hay: hv && fed < hv.length ? hv[fed] : -1, level: cr[fed].p });
    while (G.length && G[0].t <= at) { const g = G.shift(); if (!set.includes(g.song)) set.splice(set.indexOf(O.cur) + 1, 0, g.song); O.ponLista(set); O.actual(g.song, 0, null); }
    if (now % 2) continue;
    const Cs = []; for (let j = fed; j <= c1; j++) if (j >= 0) Cs.push(score(j)); const antes = O.cur, r = O.ver(Cs, Math.max(0, now - Math.max(fed, c1 + 1)) + O.S.o.ahead, useP);
    if (O.cur && O.cur !== antes && !set.includes(O.cur)) { set.splice(set.indexOf(antes) + 1, 0, O.cur); O.ponLista(set); }
    const x = { at, song: O.cur, line: r.pos ? r.pos.line : null, block: r.parte, oi: r.pos ? r.pos.oi : null, niv: r.nivel, sure: r.sure, st: r.status, cand: r.cand || [], z: r.z, pz: r.pz, pb: r.pb, fuera: r.fuera, pc: r.pc, cr: r.cr, cp: r.cp, cs: r.cs }; out.push(x); if (cada) cada(x, O, r);
  }
  return out;
}
export function mide(names, TR, D, F, { useP = true, modo = 'fuera', od = {}, opts = {}, ver = false, otras = true } = {}) {
  const A = { n: 0, song: 0, ok: 0, near: 0, falsos: 0, cambios: 0, tarda: [], nunca: 0, dur: 0, niv: [0, 0, 0, 0], m3: 0, m3mal: 0, m2: 0, m2mal: 0, cand: 0, candOk: 0, malSong: 0, avisado: 0, det: [] };
  for (const n of names) {
    const T = TR[n], ids = [...new Set(T.segs.map((s) => s.song || T.song))]; T.segs.forEach((s) => { s.song = s.song || T.song; }); if (modo === 'lista' && ids.length < 2) continue;
    const lista = modo === 'hoy' ? process.env.LISTA.split(',') : modo === 'fuera' || modo === 'misa' || modo === 'gestos' ? [T.song] : modo === 'orden' ? [...ids, 's22'] : [T.song, ...ids.filter((x) => x !== T.song).reverse(), 's22'];
    const orden = []; T.segs.forEach((g) => { if (!orden.length || orden[orden.length - 1].id !== g.song) orden.push({ id: g.song, s: g.s }); }); const MIS = 's49,s54,s56,s55,s50,s52,s57,s59,s58,s60,s66,s61,s62,s51,s53,s64,s63'.split(','); let sem = n.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7); const azar = () => { sem = (sem * 16807 + 11) % 2147483647; return sem; };
    const señuelos = orden.map(() => { const L = []; while (L.length < 4) { const x = MIS[Math.abs(azar()) % MIS.length]; if (!L.includes(x)) L.push(x); } return L; });
    const sigDe = modo === 'misa' ? (t) => { let k = 0; while (k + 1 < orden.length && orden[k + 1].s <= t + 0.01) k++; return [orden[k].id, ...(orden[k + 1] ? [orden[k + 1].id] : []), ...señuelos[k]]; } : null;
    const gestos = modo === 'gestos' ? orden.slice(1).map((o) => ({ t: o.s - 1, song: o.id })) : [];
    const O = vivo({ gestos, sigDe, name: n, dir: F, wav: D ? `/home/claude/ear/${D}/${n}_48.wav` : null, lista, actual: T.song0 || T.song, useP, od, opts, otras }); let last = O[0].song; const ch = [], fa = [];
    T.segs.forEach((g, i) => { if (i ? g.song !== T.segs[i - 1].song : g.song !== (T.song0 || T.song)) ch.push({ t: g.s, song: g.song, e: (T.segs.slice(i).find((z) => z.song !== g.song) || { s: 1e9 }).s, l: g.line }); });
    for (const x of O) {
      if (x.song !== last) { A.cambios++; const v = verdad(T.segs, x.at) || verdad(T.segs, x.at + 1.5) || verdad(T.segs, x.at - 2); if (!v || v.song !== x.song) { A.falsos++; fa.push(`${x.at.toFixed(1)}:${last}→${x.song} (era ${v ? v.song + ' L' + v.lines[0] : '-'})`); } last = x.song; }
      const v = verdad(T.segs, x.at); if (!v) continue; A.n++; A.niv[x.niv]++; const bien = x.song === v.song; if (bien) { A.song++; if (v.lines.includes(x.line)) A.ok++; else if (v.lines.some((z) => Math.abs(z - x.line) <= 1)) A.near++; } else { A.malSong++; if (x.cand.some((c) => c.id === v.song)) A.avisado++; }
      const M = LIB.find((s) => s.id === v.song).model; if (x.niv === 3) { A.m3++; if (!bien || !v.lines.some((z) => Math.abs(z - x.line) <= 1)) A.m3mal++; } if (x.niv === 2) { A.m2++; if (!bien || !v.lines.some((z) => M.lines[z].block === x.block)) A.m2mal++; } if (x.cand.length) { A.cand++; if (x.cand.some((c) => c.id === v.song)) A.candOk++; }
    }
    for (const c of ch) { const h = O.find((x) => x.at >= c.t - 0.5 && x.at < c.e && x.song === c.song); if (h) { A.tarda.push(Math.max(0, h.at - c.t)); if (h.at - c.t > 6) fa.push(`tarda ${(h.at - c.t).toFixed(1)} s a ${c.song} L${c.l} (${c.t.toFixed(0)} s)`); } else { A.nunca++; fa.push(`nunca a ${c.song} L${c.l} (${c.t.toFixed(0)} s)`); } } A.dur += T.dur || T.segs[T.segs.length - 1].e;
    if (ver && fa.length) A.det.push(n + ': ' + fa.join(' · '));
  }
  A.tarda.sort((a, b) => a - b); A.q = (p) => (A.tarda.length ? A.tarda[Math.min(A.tarda.length - 1, Math.floor(p * A.tarda.length))] : NaN); return A;
}
const pc = (a, b) => (b ? (100 * a / b).toFixed(1) : '-') + ' %';
export const linea = (A) => `canción bien ${pc(A.song, A.n)} | renglón ${(100 * A.ok / A.n).toFixed(1)}/${(100 * (A.ok + A.near) / A.n).toFixed(1)} | cambio: mediana ${A.q(0.5).toFixed(1)} s, 80 % ${A.q(0.8).toFixed(1)}, 95 % ${A.q(0.95).toFixed(1)}, nunca ${A.nunca}/${A.tarda.length + A.nunca} | cambios falsos ${A.falsos} en ${(A.dur / 60).toFixed(0)} min\n          señala: renglón ${pc(A.m3, A.n)} (mal ${pc(A.m3mal, A.m3)}), parte ${pc(A.m2, A.n)} (mal ${pc(A.m2mal, A.m2)}), canción ${pc(A.niv[1], A.n)}, duda ${pc(A.niv[0], A.n)} | con la canción equivocada en pantalla, ofrece la correcta ${pc(A.avisado, A.malSong)}`;
if (process.argv[1].endsWith('vivo.mjs')) {
  const grid = JSON.parse(process.argv[2] || '[{}]'), [D, F, re] = (process.env.SES || 'mez:mezf:^[ca]').split(':'), TR = JSON.parse(fs.readFileSync(`${D}/truth.json`)), names = Object.keys(TR).filter((x) => new RegExp(re || '.').test(x));
  for (const voz of (process.env.VOZ || '1').split(',').map(Number)) for (const modo of (process.env.MODO || 'fuera,lista').split(',')) for (const g of grid) { const A = mide(names, TR, D, F, { useP: !!voz, modo, od: g.od || {}, opts: g.opts || {}, ver: !!process.env.VER }); console.log(voz ? 'VOZ    ' : 'ACORDES', modo.padEnd(6), JSON.stringify(g), '\n         ', linea(A)); if (process.env.VER) console.log('   ' + A.det.join('\n   ')); }
}
