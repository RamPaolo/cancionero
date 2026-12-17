// Plan de una «interpretación» de canciones (acordes con su duración) para fabricar un audio de prueba
import fs from 'node:fs';
import { buildModel, lineText } from '../src/lib/song.js';
import { practiceSteps } from '../src/engine/steps.js';
import { closeVoicing, chordOf } from '../src/lib/music.js';
import { guitarShape } from '../src/lib/voicings.js';
const book = JSON.parse(fs.readFileSync('data/canciones.json', 'utf8'));
const ids = process.argv[2].split(',');
const limits = (process.argv[3] || '').split(',').map(Number);
const secPerSyl = +(process.env.SPS || 0.33);
let t = 1.5; const plan = []; const truth = []; const lines = {};
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
ids.forEach((id, k) => {
  const song = book.songs.find((s) => s.id === id);
  const m = buildModel(song);
  const steps = practiceSteps(m);
  lines[id] = m.lines.map((l) => ({ text: lineText(l).trim(), block: l.block }));
  const t0 = t;
  for (const s of steps) {
    if (limits[k] && t - t0 > limits[k]) break;
    const c = chordOf(s.tok); if (!c) continue;
    const v = closeVoicing(s.tok);
    const gs = process.env.INSTR === 'guitar' ? guitarShape(s.tok) : null;
    const dur = Math.max(1.2, s.syl * secPerSyl * (0.9 + 0.2 * rnd()));
    plan.push({ t: +t.toFixed(3), dur: +dur.toFixed(3), notes: gs ? gs.notes.filter((x) => x != null) : [v.left, ...v.right], tok: s.tok, strum: !!gs });
    truth.push({ t: +t.toFixed(3), song: id, title: song.title, block: s.block, oi: s.oi, line: s.line, lineText: lineText(m.lines[s.line]).trim() });
    t += dur;
  }
  t += 2.5;  // pausa entre canciones
});
fs.writeFileSync(process.env.OUT || '/tmp/perf_plan.json', JSON.stringify({ plan, truth, total: t, lines }));
console.log('pasos', plan.length, 'duración', t.toFixed(1), 's');
