// Lo que de verdad ve la gente: con la posición real de cada renglón en el celular (geo.py), ¿el renglón que cantan está a la vista?, ¿cuánto se mueve
// la pantalla? Compara la forma nueva (vista.js) con la de la v7 (seguir el renglón, sepa o no sepa).
import fs from 'fs'; import { vivo } from './vivo.mjs'; import { hilo } from './hilo7.mjs'; import { verdad } from './verdad.mjs'; import { LIB } from './evalj.mjs'; import { Vista } from '/home/claude/codigo/src/ui/vista.js';
const G = JSON.parse(fs.readFileSync('geo/geo.json')), [D, F, re] = (process.env.SES || 'mez:mezf:^v').split(':'), TR = JSON.parse(fs.readFileSync(`${D}/truth.json`)), names = Object.keys(TR).filter((x) => new RegExp(re || '.').test(x));
const VI = Object.keys(G), N = {}, A = {}; for (const k of VI) { N[k] = { n: 0, v: 0, sig: 0, mov: 0 }; A[k] = { n: 0, v: 0, sig: 0, mov: 0 }; } let dur = 0;
for (const n of names) {
  const T = TR[n]; T.segs.forEach((s) => { s.song = s.song || T.song; }); const base = { name: n, dir: F, wav: `/home/claude/ear/${D}/${n}_48.wav`, lista: [T.song], actual: T.song }; dur += T.dur;
  const pinta = (O, nuevo, R) => { for (const k of VI) { const V = new Vista(); let y = 0, song = null, line0 = null; const r = R[k];
    for (const x of O) { const g = G[k][x.song]; if (!g) continue; if (x.song !== song) { song = x.song; y = 0; line0 = null; V.q = null; } const max = Math.max(0, g.alto - g.vh); let y2 = null;
      if (nuevo) { const M = LIB.find((s) => s.id === x.song).model; y2 = V.mira(x.at, { L: g.L, y, alto: g.vh, arriba: g.barra, abajo: g.pie, max }, { nivel: x.niv, line: x.line, lines: x.niv === 2 && M.blocks[x.block] ? M.blocks[x.block].lines : null, z: x.z }); }
      else if (x.line != null && x.line !== line0 && g.L[x.line]) { line0 = x.line; const [a, b] = g.L[x.line], vh = g.vh, t = a - y, hoja = /hoja/.test(k); if (hoja ? t < vh * 0.18 || b - y > vh * 0.62 : t < vh * 0.14 || t > vh * 0.42) y2 = Math.max(0, Math.min(max, a - vh * (hoja ? 0.28 : 0.24))); if (y2 != null && Math.abs(y2 - y) < 2) y2 = null; }
      if (y2 != null) { y = y2; r.mov++; }
      const v = verdad(T.segs, x.at); if (!v) continue; r.n++; if (x.song !== v.song) continue; const q = g.L[v.lines[v.lines.length > 1 ? 1 : 0]] || g.L[v.lines[0]]; if (q && q[0] >= y + g.barra - 3 && q[1] <= y + g.vh - g.pie + 3) r.v++; } } };
  pinta(vivo(base), true, N); if (!process.env.SOLO) pinta(hilo(base), false, A);
}
for (const k of VI) console.log(k.padEnd(11), `renglón cantado a la vista: ${(100 * N[k].v / N[k].n).toFixed(1)} % (v7 ${(100 * A[k].v / Math.max(1, A[k].n)).toFixed(1)} %) · movimientos por minuto: ${(N[k].mov / dur * 60).toFixed(1)} (v7 ${(A[k].mov / dur * 60).toFixed(1)})`);
