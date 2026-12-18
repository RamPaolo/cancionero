// Pruebas rápidas de las piezas del cancionero (node --test test/)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transposeTok, chordOf, chordPcs, detectKey, suggestCapo, closeVoicing, noteName, spellForKey } from '../src/lib/music.js';
import { buildModel, lineText, firstLine } from '../src/lib/song.js';
import { practiceSteps } from '../src/engine/steps.js';
import { targetOf, judgeNotes } from '../src/engine/judge.js';
import { guitarShape } from '../src/lib/voicings.js';
import { easter, season } from '../src/lib/liturgy.js';
import { SongTracker, obsFromMidi } from '../src/engine/tracker.js';

const book = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url)));
const byId = new Map(book.songs.map((s) => [s.id, s]));

test('el cancionero tiene las 67 canciones y las partes de la misa', () => {
  assert.equal(book.songs.length, 67);
  assert.ok(book.mass.length >= 10);
  for (const s of book.songs) {
    assert.ok(s.id && s.title && typeof s.src === 'string', s.id);
    const m = buildModel(s);
    assert.ok(m.blocks.length > 0, s.id + ' sin partes');
  }
});

test('transponer: cambia el tono sin mover el acorde de su sílaba', () => {
  assert.equal(transposeTok('Am', { shift: 2, spell: 'sharp', notation: 'en' }), 'Bm');
  assert.equal(transposeTok('F#m7', { shift: -1, spell: 'sharp', notation: 'en' }), 'Fm7');
  assert.equal(transposeTok('Bb', { shift: 0, spell: 'flat', notation: 'es' }), 'Sib');
  assert.equal(transposeTok('G7', { shift: 0, spell: 'sharp', notation: 'num' }), '5⁷');   // números de Diego (Do = 1)
  assert.equal(transposeTok('(D/F#)', { shift: 2, spell: 'sharp', notation: 'en' }), '(E/G#)');
  assert.equal(spellForKey(5, false), 'flat');          // Fa mayor se escribe con bemoles
  assert.equal(noteName(10, 'flat', 'en'), 'Bb');
});

test('acordes: notas, tonalidad y cejilla', () => {
  assert.deepEqual(chordPcs(chordOf('C7')).sort((a, b) => a - b), [0, 4, 7, 10]);
  const k = detectKey(['G', 'C', 'D', 'Em', 'G'].map(chordOf));
  assert.equal(k.pc, 7); assert.equal(k.minor, false);
  assert.equal(suggestCapo(['Eb', 'Ab', 'Bb'].map(chordOf)) > 0, true);
  const v = closeVoicing('Am');
  assert.ok(v.right.length >= 3 && v.left < v.right[0]);
  const g = guitarShape('D');
  assert.deepEqual(g.frets, [-1, -1, 0, 2, 3, 2]);
});

test('canción: partes, repeticiones y orden («DE NUEVO CORO»)', () => {
  const m = buildModel(byId.get('s54'));                 // Danos un corazón
  assert.ok(m.blocks.some((b) => /coro/i.test(b.name)));
  assert.ok(m.order.length > m.blocks.length - 1, 'el coro se repite en el orden');
  const steps = practiceSteps(m);
  assert.ok(steps.length > 40);
  assert.equal(steps[0].tok, 'Am');
  assert.ok(lineText(m.lines[firstLine(m, m.order[0])] || { text: '' }).length >= 0);
});

test('juez de práctica: acepta el acorde aunque falte la quinta, rechaza una tecla equivocada', () => {
  const T = targetOf('C');
  assert.equal(judgeNotes([48, 60, 64, 67], T).verdict, 'ok');
  assert.equal(judgeNotes([48, 60, 64], T).verdict, 'ok');
  assert.equal(judgeNotes([48, 60], T).verdict, 'partial');
  assert.equal(judgeNotes([48, 60, 64, 61], T).verdict, 'bad');
});

test('tiempos de la Iglesia: Pascua y Adviento', () => {
  const e = easter(2027);
  assert.equal(e.getUTCMonth(), 2); assert.equal(e.getUTCDate(), 28);   // 28 de marzo de 2027
  assert.equal(season('2026-12-13').id, 'adviento');
  assert.equal(season('2026-12-25').id, 'navidad');
});

test('seguidor: reconoce la canción tocada por cable y avanza de parte', () => {
  const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s), section: s.section }));
  const t = new SongTracker({ library: lib, setlist: [], medleys: {} });
  const m = buildModel(byId.get('s54'));
  const steps = practiceSteps(m);
  let out = null, seen = new Set();
  for (const st of steps.slice(0, 40)) {
    const v = closeVoicing(st.tok);
    const notes = [v.left, ...v.right];
    const frames = Math.round(Math.max(1.2, st.syl * 0.3) / 0.05);
    for (let f = 0; f < frames; f++) { out = t.push(obsFromMidi(notes)); if (out.song && out.pos) seen.add(out.pos.block); }
  }
  assert.equal(out.song && out.song.id, 's54');
  assert.ok(seen.size >= 2, 'pasó por más de una parte');
});

test('oído de la letra: reconoce la canción por las palabras cantadas y sigue el renglón (sin elegirla)', async () => {
  const { LyricFollower, sungWords } = await import('../src/engine/lyrics.js');
  const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
  const f = new LyricFollower({ library: lib });
  const m = buildModel(byId.get('s54'));
  const W = sungWords(m).words;
  let r = null, t = 1;
  // se canta la canción con un par de palabras que el reconocedor no entiende (cada 5 palabras, una equivocada)
  for (let i = 0; i < 40; i++) { const w = i % 5 === 3 ? 'casa' : W[i].w; t += 0.45; r = f.partial(W.slice(0, i + 1).map((x, k) => (k % 5 === 3 ? 'casa' : x.w)).join(' '), t); }
  r = f.result(W.slice(0, 40).map((x, k) => ({ w: k % 5 === 3 ? 'casa' : x.w, e: 1 + 0.45 * (k + 1) })), t + 0.3);
  assert.equal(r.song, 's54');
  const want = W[39];
  assert.ok(Math.abs(r.shown.line - want.line) <= 1, 'renglón cerca del que se canta (' + r.shown.line + ' vs ' + want.line + ')');
});

test('oído de la letra: palabras que el reconocedor no conoce se cantan en piezas y se vuelven a juntar', async () => {
  const { splitWord, LyricFollower, grammarParts } = await import('../src/engine/lyrics.js');
  const vocab = new Set(fs.readFileSync(new URL('../tools/oido/palabras.txt', import.meta.url), 'utf8').split('\n').filter(Boolean));
  assert.deepEqual(splitWord('lléname', vocab), ['llena', 'me']);
  assert.deepEqual(splitWord('alábale', vocab), ['alaba', 'le']);
  const g = grammarParts(book.songs.filter((s) => !s.draft).map((s) => buildModel(s)), vocab);
  assert.equal(g.join['llena me'], 'lléname');
  assert.ok(!g.grammar.includes('lléname') && g.grammar.some((x) => /llena me/.test(x)));
  const f = new LyricFollower({ library: [] });
  f.setJoin(g.join);
  assert.deepEqual(f.joinWords(['señor', 'llena', 'me', 'de', 'ti']), ['señor', 'lléname', 'de', 'ti']);
});

test('oído completo: con voces solas no se deja engañar por los «acordes» de la voz; con instrumentos vuelven los acordes', async () => {
  const { Oido } = await import('../src/engine/oido.js');
  const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
  const od = new Oido({ library: lib });
  const voz = { pcs: new Float32Array(12).fill(0).map((v, i) => (i === 4 ? 1 : i === 11 ? 0.6 : i === 8 ? 0.4 : 0)), bass: -1, bassConf: 0, loud: true, tonal: true, npc: 1, src: 'mic' };
  let r = null;
  for (let i = 0; i < 80; i++) r = od.push(voz, i * 0.05);
  assert.equal(od.solo, true, 'una sola nota a la vez = voces solas');
  assert.equal(r.voz, true);
  assert.ok(od.ch.frames <= 12, 'el oído de acordes dejó de escuchar la voz sola en menos de un segundo (' + od.ch.frames + ' cuadros)');
  const guit = { ...voz, npc: 3 };
  for (let i = 0; i < 80; i++) r = od.push(guit, 4 + i * 0.05);
  assert.equal(od.solo, false, 'con instrumentos vuelve el oído de acordes');
  assert.ok(od.ch.frames > 0);
});
