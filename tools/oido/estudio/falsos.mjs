// cambios de canción equivocados en cualquier carpeta de medida.   node falsos.mjs carpeta fonemas modo(fuera|gestos)
import fs from 'fs'; import { vivo } from './vivo.mjs'; const [C, F, modo] = process.argv.slice(2), T = JSON.parse(fs.readFileSync(C + '/truth.json'));
for (const n of Object.keys(T)) { const t = T[n], orden = []; t.segs.forEach((g) => { const id = g.song || t.song; if (!orden.length || orden[orden.length - 1].id !== id) orden.push({ id, s: g.s, e: g.e }); else orden[orden.length - 1].e = g.e; });
  const O = vivo({ name: n, dir: F, wav: `/home/claude/ear/${C}/${n}_48.wav`, lista: [t.song], actual: t.song, gestos: modo === 'gestos' ? orden.slice(1).map((o) => ({ t: o.s - 1, song: o.id })) : [] }); let l = t.song; const c = [];
  for (const x of O) if (x.song !== l) { const o = orden.find((q) => x.at >= q.s - 1.2 && x.at <= q.e + 1); if (!(o && o.id === x.song)) c.push(`${x.at.toFixed(1)}: ${l}→${x.song} (${o ? 'cantan ' + o.id + ' hace ' + (x.at - o.s).toFixed(1) + ' s' : 'entre cantos'})`); l = x.song; }
  console.log(n, orden.map((o) => o.id + '@' + o.s.toFixed(0)).join(' '), '|', c.join(' | ')); }
