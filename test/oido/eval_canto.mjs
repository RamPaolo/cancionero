// Evalúa el oído con interpretaciones cantadas de canciones del cancionero (test/oido/cantar.py): qué parte del tiempo
// la app muestra el renglón que se canta (el mismo renglón de la hoja: el coro repetido es el mismo renglón), cuánto
// tarda en reconocer cada canción y si se equivoca de canción. Uso: node eval_canto.mjs plan.json eventos.json [conocida]
import fs from 'fs';
import { buildModel } from '../../src/lib/song.js';
import { LyricFollower } from '../../src/engine/lyrics.js';
const [planF, evF, mode] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planF, 'utf8'));
const evs = JSON.parse(fs.readFileSync(evF, 'utf8'));
const book = JSON.parse(fs.readFileSync(new URL('../../data/canciones.json', import.meta.url)));
const LIB = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
const OPTS = process.env.OPTS ? JSON.parse(process.env.OPTS) : {};
export function evaluate(plan, evs, { known = false, verbose = false } = {}) {
  const f = new LyricFollower({ library: LIB, setlist: process.env.SETLIST ? plan.songs.map((s) => s.id) : [], opts: OPTS });
  if (process.env.JOIN) f.setJoin(JSON.parse(fs.readFileSync(process.env.JOIN, 'utf8')));
  const T = plan.truth.filter((x) => !x.intro);
  if (known) f.setCurrent(plan.songs[0].id);
  let k = 0, out = null, n = 0, okLine = 0, okSong = 0, wrong = 0, back = 0, prevKey = null;
  const first = {};
  for (let t = 0; t < plan.total; t += 0.1) {
    while (k < evs.length && evs[k].t <= t) { const e = evs[k++]; out = e.type === 'partial' ? f.partial(e.text, e.t) : f.result(e.words, e.t); }
    out = f.decide(t) || out;
    // verdad: el renglón que se canta (en las pausas cortas vale el anterior o el siguiente)
    const i = T.findIndex((x) => t >= x.t && t <= x.end);
    let ok = [];
    if (i >= 0) ok = [T[i]];
    else { const nx = T.findIndex((x) => x.t > t); if (nx > 0 && T[nx].song === T[nx - 1].song && T[nx].t - T[nx - 1].end < 3) ok = [T[nx - 1], T[nx]]; }
    if (!ok.length) continue;
    n++;
    const song = out && out.song;
    if (song === ok[0].song) { okSong++; if (first[song] == null) first[song] = t - plan.songs.find((s) => s.id === song).t; }
    else if (song) wrong++;
    const sh = out && out.shown;
    if (sh && song && ok.some((x) => x.song === song && x.line === sh.line)) okLine++;
    const key = sh ? song + ':' + sh.line : null;
    if (key && prevKey && key !== prevKey) { const a = +prevKey.split(':')[1], b = +key.split(':')[1]; if (prevKey.split(':')[0] === song && b < a && ok.length && !ok.some((x) => x.line === b)) back++; }
    prevKey = key;
  }
  return { n, line: okLine / n, song: okSong / n, wrong: wrong / n, first, backs: back };
}
if (planF) {
  const r = evaluate(plan, evs, { known: mode === 'conocida' });
  console.log(`renglón ${(100 * r.line).toFixed(1)}% | canción ${(100 * r.song).toFixed(1)}% | otra ${(100 * r.wrong).toFixed(1)}% | la reconoce en ${Object.entries(r.first).map(([k, v]) => k + ' ' + v.toFixed(1) + 's').join(', ')} | vueltas atrás equivocadas ${r.backs}`);
}
