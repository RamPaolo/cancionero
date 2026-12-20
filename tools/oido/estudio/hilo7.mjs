// El hilo del oído tal cual (worker.js), pero en Node: mismos retrasos, mismo segundo seguidor («otra»), misma lógica de la pantalla (Tocar.jsx):
// la lista se agranda cuando pasa a otra. Devuelve lo que se vería cada 80 ms.
import fs from 'fs';
import { Seguidor, HZ } from '/home/claude/v7src/src/engine/seguidor.js';
import { LIB, cromas, phones } from './evalj.mjs';
export function hilo({ name, dir, wav = null, useP = true, lista = [], actual = null, medleys = {}, opts = {}, durs = {}, hasta = 1e9, auto = true }) {
  const cr = cromas(wav || `/home/claude/ear/${name}_48.wav`), P = useP ? phones(dir, name) : null, hv = useP ? phones(dir, name + '.voz') : null;
  let set = lista.slice(); const S = new Seguidor({ library: LIB, setlist: set, medleys, durs, opts }), D = new Seguidor({ library: LIB, setlist: [], medleys, durs, opts: { ...opts, V: [1] } });
  let dk = null, tk = null, dcur = null, fed = 0, cur = actual; const out = [], sc = [];
  if (actual) S.setCurrent(actual, 0, null);
  for (let t = 0; t < cr.length; t++) sc.push(S.moldes.score(cr[t].c).slice());
  for (let now = 0; now < Math.min(cr.length, hasta * HZ); now++) {
    const c1 = now - 2, pEnd = P ? Math.floor(((now / HZ) - 0.4575 - 0.03) / 0.32) * 8 + 8 : c1 + 1, lim = Math.min(c1 + 1, pEnd);
    for (; fed < lim; fed++) { const p = P && (fed + 1) * 36 <= P.length ? P.subarray(fed * 36, fed * 36 + 36) : null, f = { P: p, C: sc[fed], hay: hv && fed < hv.length ? hv[fed] : -1, level: cr[fed].p }; S.hearFrame(f); D.hearFrame(f); }
    if (now % 2) continue;
    const Cs = []; for (let j = fed; j <= c1; j++) if (j >= 0) Cs.push(sc[j]); const at = now / HZ;
    const r = S.view(Cs, Math.max(0, now - Math.max(fed, c1 + 1)) + S.o.ahead);
    if (S.cur) {
      const d = D.view([], 0); let b = null; for (const x of D.songs) if (!b || x.mass > b.mass) b = x;
      const letra = useP && D.letra(), other = d.song && b && b.id === d.song.id && b.mass > 0.97 && (!r.song || d.song.id !== r.song.id) && (letra || r.status !== 'following');
      if (!other) dk = null; else if (!dk || dk.id !== d.song.id) dk = { id: d.song.id, at }; else if (at - dk.at > 2.5) r.otra = { id: dk.id, tr: d.song.tr, pos: d.pos, segura: letra && b.mass > 0.99 && at - dk.at > 6 };
      if (dcur !== S.cur.id) { dcur = S.cur.id; tk = null; D.tonos(dcur, S.cur.hoja != null ? S.cur.hoja : S.cur.tr); }
      let z = null; for (const x of D.songs) if (!z || x.mass > z.mass) z = x; const o = z && z.id === S.cur.id && z.tr !== S.cur.tr && z.mass > 0.97;
      if (!o) tk = null; else if (!tk || tk.tr !== z.tr) tk = { tr: z.tr, at }; else if (at - tk.at > (useP && D.letra() ? 3 : 6)) { S.afina(z.tr, z); tk = null; }
    }
    if (auto && r.otra && r.otra.segura) { if (!set.includes(r.otra.id)) { set.splice(set.indexOf(cur) + 1, 0, r.otra.id); S.setSetlist(set); } cur = r.otra.id; S.setCurrent(cur, 0, r.otra.pos ? { ...r.otra.pos, soft: true } : null); dcur = null; r.paso = cur; }
    else if (r.song) cur = r.song.id;
    let dm = null; for (const x of D.songs) if (!dm || x.mass > dm.mass) dm = x;
    out.push({ at, song: cur, line: r.pos ? r.pos.line : null, oi: r.pos ? r.pos.oi : null, sure: r.sure, st: r.status, src: r.src, otra: r.otra ? r.otra.id : null, paso: r.paso, d: dm && dm.id, dm: dm && +dm.mass.toFixed(2), r });
  }
  return out;
}
export function cuenta(O) { let last = '', s = []; for (const x of O) { const k = [x.song, x.line, x.otra, x.paso].join('|'); if (k === last) continue; last = k; s.push(`${x.at.toFixed(1)}:${x.song} L${x.line}(${x.sure}${x.st === 'unsure' ? '?' : ''})${x.otra ? ' ¿' + x.otra + '?' : ''}${x.paso ? ' PASA→' + x.paso : ''}`); } return s.join('  '); }
if (process.argv[1].endsWith('hilo7.mjs')) {
  const [name, dir, lista, actual, voz = '1'] = process.argv.slice(2);
  const O = hilo({ name, dir, lista: lista.split(','), actual: actual === '-' ? null : actual, useP: voz === '1' }); console.log(cuenta(O)); let l = ''; const z = []; for (const x of O) { const k = x.d; if (k !== l) { z.push(`${x.at.toFixed(1)}:${x.d}(${x.dm})`); l = k; } } console.log('D:', z.join(' '));
}
