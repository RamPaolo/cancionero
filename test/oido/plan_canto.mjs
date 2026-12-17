// Plan de una interpretación CANTADA de canciones del cancionero (para fabricar audios de prueba del oído):
// cada renglón en el orden en que se canta (coros, «(x2)», «DE NUEVO…»), con el tiempo de cada sílaba, los acordes
// anclados a su sílaba, pausas entre renglones y partes, y a veces una intro instrumental. Guarda la verdad.
// Uso: node test/oido/plan_canto.mjs s05,s09 [salida.json]   (SPS=0.3 segundos por sílaba, SEED=1, INTRO=1)
import fs from 'node:fs';
import { buildModel, lineText, lineRepeat } from '../../src/lib/song.js';
import { chordOf, closeVoicing } from '../../src/lib/music.js';
import { guitarShape } from '../../src/lib/voicings.js';
import { lyricWords } from '../../src/engine/lyrics.js';
const book = JSON.parse(fs.readFileSync(new URL('../../data/canciones.json', import.meta.url), 'utf8'));
const ids = process.argv[2].split(',');
const OUT = process.argv[3] || '/tmp/canto_plan.json';
let seed = +(process.env.SEED || 1);
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const SPS = +(process.env.SPS || 0.3);
const sylOf = (w) => Math.max(1, (String(w).match(/[aeiouáéíóúü]+/gi) || []).length);
let t = 1.0;
const lines = [], chords = [], truth = [], songs = [];
let curChord = null;
const pushChord = (tok, at) => {
  const c = chordOf(String(tok).replace(/^\(+|\)+$/g, ''));
  if (!c) return;
  const tk = String(tok).replace(/^\(+|\)+$/g, '');
  if (curChord) curChord.dur = +(at - curChord.t).toFixed(3);
  const gs = guitarShape(tk), v = closeVoicing(tk);
  curChord = { t: +at.toFixed(3), tok: tk, notes: gs ? gs.notes.filter((x) => x != null) : [v.left, ...v.right], piano: [v.left, ...v.right] };
  chords.push(curChord);
};
for (const id of ids) {
  const song = book.songs.find((s) => s.id === id);
  const m = buildModel(song);
  const t0song = t;
  songs.push({ id, title: song.title, t: +t.toFixed(2) });
  // intro instrumental con los acordes del primer renglón (a veces)
  if (process.env.INTRO !== '0' && rnd() < 0.6) {
    const first = m.lines[m.blocks[m.order[0]].lines[0]];
    const toks = (first.segs || []).filter((s) => s.c && chordOf(String(s.c).replace(/^\(+|\)+$/g, ''))).map((s) => s.c).slice(0, 3);
    for (const tk of toks) { pushChord(tk, t); t += 1.6 + rnd(); }
    truth.push({ t: +t0song.toFixed(2), end: +t.toFixed(2), song: id, intro: true });
  }
  m.order.forEach((bid, oi) => {
    const b = m.blocks[bid];
    let group = [];
    const sing = (li, pass) => {
      const l = m.lines[li];
      if (!l.segs || l.type === 'instr') {   // renglón instrumental: sus acordes, sin voz
        for (const s of l.segs || []) if (s.c) { pushChord(s.c, t); t += 1.2 + rnd() * 0.6; }
        return;
      }
      const lt0 = t;
      const segs = [];
      // cada segmento (con su acorde) dura según sus sílabas
      for (const s of l.segs) {
        if (s.c) pushChord(s.c, t);
        const ws = lyricWords(s.t);
        const n = ws.reduce((a, w) => a + sylOf(w), 0) || (s.t.trim() ? 1 : 0);
        const d = n * SPS * (0.85 + 0.3 * rnd());
        segs.push({ t: +t.toFixed(3), dur: +d.toFixed(3), text: s.t });
        t += d;
      }
      const hold = 0.35 + rnd() * 0.7;                     // la última sílaba se alarga
      t += hold;
      const text = lineText(l).replace(/\(\s*[xX]\s*\d+\s*\)/g, '').replace(/^\s*(mujeres|hombres|todos)\s*:/i, '').trim();
      lines.push({ t: +lt0.toFixed(3), end: +t.toFixed(3), text, segs, song: id, block: bid, line: li, oi, pass });
      truth.push({ t: +lt0.toFixed(2), end: +t.toFixed(2), song: id, block: bid, line: li, oi, pass, text });
      t += 0.15 + rnd() * 0.55;                            // respiración
    };
    for (const li of b.lines) {
      group.push(li);
      const rep = m.lines[li].type === 'instr' ? 1 : lineRepeat(m.lines[li]);
      if (rep > 1) { for (let r = 0; r < rep; r++) for (const g of group) sing(g, r); group = []; }
    }
    for (const g of group) sing(g, 0);
    t += 0.6 + rnd() * 1.6;                                // entre partes
  });
  t += 3 + rnd() * 2;                                      // entre canciones
}
if (curChord) curChord.dur = +(t - curChord.t).toFixed(3);
fs.writeFileSync(OUT, JSON.stringify({ songs, lines, chords, truth, total: +(t + 1).toFixed(2), sps: SPS }));
console.log('plan', ids.join(','), 'renglones', lines.length, 'acordes', chords.length, 'duración', t.toFixed(1), 's');
