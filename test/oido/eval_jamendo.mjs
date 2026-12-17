// Evalúa el oído de la letra con canciones reales (Jamendo, voz + banda, con tiempos de cada palabra):
// qué parte del tiempo la app muestra el renglón correcto, cuánto tarda en reconocer la canción (sin decirle cuál es)
// y cuántas veces se equivoca de canción. Usa lo que entendió Vosk (test/oido/vosk_eventos.py) con la gramática de todo
// el cancionero + estas canciones. Uso: node test/oido/eval_jamendo.mjs [carpeta_eventos] [nombres...]
import fs from 'fs';
import { buildModel } from '../../src/lib/song.js';
import { LyricFollower } from '../../src/engine/lyrics.js';
const JAM = '/tmp/ear/jam', EV = process.argv[2] || '/tmp/ear/ev';
const names = process.argv.slice(3).length ? process.argv.slice(3) : fs.readFileSync('/tmp/ear/jamlist.txt', 'utf8').trim().split('\n');
const book = JSON.parse(fs.readFileSync(new URL('../../data/canciones.json', import.meta.url)));
const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
const jams = fs.readFileSync('/tmp/ear/jamlist.txt', 'utf8').trim().split('\n').map((n) => ({ id: 'jam:' + n, model: buildModel({ id: 'jam:' + n, src: fs.readFileSync(`${JAM}/${n}.src.txt`, 'utf8') }) }));
const LIB = lib.concat(jams);
const OPTS = process.env.OPTS ? JSON.parse(process.env.OPTS) : {};
function gt(n) {
  const fileLines = fs.readFileSync(`${JAM}/${n}.txt`, 'utf8').split('\n');
  const csv = fs.readFileSync(`${JAM}/${n}.words.csv`, 'utf8').trim().split('\n').slice(1).map((r) => r.split(',').map(Number));
  const lines = []; let wi = 0;
  fileLines.forEach((t, fi) => {
    const nW = t.trim() ? t.trim().split(/\s+/).length : 0;
    if (!nW) return;
    const ws = csv.slice(wi, wi + nW); wi += nW;
    if (ws.length) lines.push({ fi, s: ws[0][0], e: ws[ws.length - 1][1] });
  });
  return lines;
}
function run(n, known) {
  const evs = JSON.parse(fs.readFileSync(`${EV}/${n}.json`, 'utf8'));
  const G = gt(n), id = 'jam:' + n;
  const f = new LyricFollower({ library: LIB, opts: OPTS });
  if (known) f.setCurrent(id);
  let k = 0, out = null, firstId = null, wrongSong = 0, songT = 0, okT = 0, nearT = 0, tot = 0, switches = 0, lastSong = known ? id : null;
  const T1 = G[G.length - 1].e + 1;
  for (let t = G[0].s - 2; t < T1; t += 0.1) {
    while (k < evs.length && evs[k].t <= t) {
      const e = evs[k++];
      out = e.type === 'partial' ? f.partial(e.text, e.t) : f.result(e.words, e.t);
      if (out && out.song && out.song !== lastSong) { switches++; lastSong = out.song; }
    }
    out = f.decide(t) || out;           // la app pregunta cada 0,1 s
    // ¿qué renglón se canta ahora? (entre renglones vale el anterior o el siguiente)
    let gi = G.findIndex((g) => t >= g.s && t <= g.e);
    let ok = [], singing = gi >= 0;
    if (gi >= 0) ok = [G[gi].fi];
    else { const nx = G.findIndex((g) => g.s > t); if (nx > 0 && G[nx].s - G[nx - 1].e < 4) ok = [G[nx - 1].fi, G[nx].fi]; }
    if (!ok.length) continue;
    tot++;
    const song = out && out.song;
    if (song === id) { songT++; if (firstId == null) firstId = t - G[0].s; } else if (song) wrongSong++;
    const sh = out && out.song === id && out.shown ? out.shown.line : null;
    if (sh != null && ok.includes(sh)) okT++;
    if (sh != null) { const gl = G.findIndex((g) => g.fi === ok[0]); const sl = G.findIndex((g) => g.fi === sh); if (Math.abs(gl - sl) <= 1) nearT++; }
  }
  return { n, tot, songT, okT, nearT, firstId, wrongSong, switches };
}
let S = { tot: 0, ok: 0, near: 0, song: 0, wrong: 0 }, U = { tot: 0, ok: 0, near: 0, song: 0, wrong: 0 }, ids = [];
for (const n of names) {
  const a = run(n, true), b = process.env.KNOWN ? a : run(n, false);
  S.tot += a.tot; S.ok += a.okT; S.near += a.nearT;
  U.tot += b.tot; U.ok += b.okT; U.near += b.nearT; U.song += b.songT; U.wrong += b.wrongSong;
  ids.push(b.firstId);
  console.log(`${n.slice(0, 26).padEnd(26)} | sabiendo la canción: renglón ${(100 * a.okT / a.tot).toFixed(0)}% (±1: ${(100 * a.nearT / a.tot).toFixed(0)}%) | sin saberla: la reconoce a los ${b.firstId == null ? '—' : b.firstId.toFixed(1) + ' s'}, canción correcta ${(100 * b.songT / b.tot).toFixed(0)}% del tiempo, otra ${(100 * b.wrongSong / b.tot).toFixed(0)}%, renglón ${(100 * b.okT / b.tot).toFixed(0)}%, cambios ${b.switches}`);
}
console.log(`TOTAL sabiendo: renglón ${(100 * S.ok / S.tot).toFixed(1)}% (±1 ${(100 * S.near / S.tot).toFixed(1)}%) | sin saber: canción ${(100 * U.song / U.tot).toFixed(1)}%, otra ${(100 * U.wrong / U.tot).toFixed(1)}%, renglón ${(100 * U.ok / U.tot).toFixed(1)}% | reconoce en ${ids.filter((x) => x != null).map((x) => x.toFixed(0)).join(', ')} s`);
