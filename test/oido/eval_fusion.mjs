// Evalúa el oído completo (acordes + letra) con un audio cantado: lo que oye el celular (oído 4 por cuadros, como en
// el navegador) + lo que entendió el reconocedor de voz. Compara: solo acordes, solo letra, y los dos juntos.
// Uso: node test/oido/eval_fusion.mjs prueba (usa /tmp/ear/set/<prueba>.plan.json, .wav, .ev.json)
import fs from 'fs';
import { buildModel } from '../../src/lib/song.js';
import { SongTracker } from '../../src/engine/tracker.js';
import { LyricFollower } from '../../src/engine/lyrics.js';
import { Oido } from '../../src/engine/oido.js';
import { readWav, earFrames } from './frames.mjs';
const book = JSON.parse(fs.readFileSync(new URL('../../data/canciones.json', import.meta.url)));
const LIB = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
const DIR = process.env.DIR || '/tmp/ear/set';
export function scoreRun(plan, outs) {
  const T = plan.truth.filter((x) => !x.intro);
  let n = 0, line = 0, song = 0, wrong = 0; const first = {};
  for (const { t, r } of outs) {
    const i = T.findIndex((x) => t >= x.t && t <= x.end);
    let ok = [];
    if (i >= 0) ok = [T[i]];
    else { const nx = T.findIndex((x) => x.t > t); if (nx > 0 && T[nx].song === T[nx - 1].song && T[nx].t - T[nx - 1].end < 3) ok = [T[nx - 1], T[nx]]; }
    if (!ok.length) continue;
    n++;
    const sid = r && r.song ? r.song.id || r.song : null;
    if (sid === ok[0].song) { song++; if (first[sid] == null) first[sid] = t - plan.songs.find((s) => s.id === sid).t; } else if (sid) wrong++;
    const pl = r && (r.shown || r.pos);
    if (pl && sid && ok.some((x) => x.song === sid && x.line === pl.line)) line++;
  }
  return { line: line / n, song: song / n, wrong: wrong / n, first };
}
export function runAll(name, { known = false, setlist = true } = {}) {
  const plan = JSON.parse(fs.readFileSync(`${DIR}/${name}.plan.json`, 'utf8'));
  const evs = fs.existsSync(`${DIR}/${name}.ev.json`) ? JSON.parse(fs.readFileSync(`${DIR}/${name}.ev.json`, 'utf8')) : [];
  const { x, sr } = readWav(`${DIR}/${name}.wav`);
  const ids = plan.songs.map((s) => s.id);
  const mk = () => ({ library: LIB, setlist: setlist ? ids : [] });
  const tr = new SongTracker(mk()), ly = new LyricFollower(mk()), od = new Oido({ ...mk(), opts: process.env.FOPTS ? JSON.parse(process.env.FOPTS) : {} });
  if (process.env.JOIN) { const j = JSON.parse(fs.readFileSync(process.env.JOIN, 'utf8')); ly.setJoin(j); od.setJoin(j); }
  if (known) { tr.setCurrent(ids[0], 0); ly.setCurrent(ids[0]); od.setCurrent(ids[0], 0); }
  const oT = [], oL = [], oF = [];
  let k = 0, rL = null;
  for (const fr of earFrames(x, sr)) {
    const t = fr.t;
    while (k < evs.length && evs[k].t <= t) {
      const e = evs[k++];
      if (e.type === 'partial') { rL = ly.partial(e.text, e.t); od.partial(e.text, e.t); }
      else { rL = ly.result(e.words, e.t); od.result(e.words, e.text, e.t); }
    }
    const rT = tr.push(fr.obs);
    rL = ly.decide(t) || rL;
    const rF = od.push(fr.obs, t);
    oT.push({ t, r: rT }); oL.push({ t, r: rL }); oF.push({ t, r: rF });
  }
  return { plan, T: scoreRun(plan, oT), L: scoreRun(plan, oL), F: scoreRun(plan, oF) };
}
const pct = (v) => (100 * v).toFixed(0).padStart(3) + '%';
if (process.argv[1].endsWith('eval_fusion.mjs')) {
  for (const name of process.argv.slice(2)) {
    const r = runAll(name, { known: !!process.env.KNOWN });
    const f = (s) => `renglón ${pct(s.line)} canción ${pct(s.song)} otra ${pct(s.wrong)} (reconoce ${Object.values(s.first).map((v) => v.toFixed(0) + 's').join('/') || '—'})`;
    console.log(`${name}: ACORDES ${f(r.T)}\n    LETRA   ${f(r.L)}\n    JUNTOS  ${f(r.F)}`);
  }
}
