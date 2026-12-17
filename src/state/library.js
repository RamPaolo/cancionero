/* Ejercicios y piezas para practicar (aparte del cancionero; no se publican ni llegan al grupo):
   - Ejercicios de acordes que trae la app (se practican igual que una canción).
   - Piezas de notas (Escala de Do, Estrellita, Para Elisa…) y las que se agreguen desde un MIDI o MusicXML. */
import { signal, computed } from '@preact/signals';
import Prac from '../engine/prac-core.js';
import { load, save } from './store.js';

const user = signal(load('lib', []));
const persist = () => save('lib', user.value);

export const chordExercises = Prac.BUILTIN_CHORDS.map((c) => ({
  id: c.id, kind: 'acordes', title: c.title, author: 'Ejercicio', tip: c.tip || '', tempo: c.bpm, section: 'ejercicios', src: c.lines.join('\n'), exercise: true,
}));
let builtinNotes = null;
function notesBuiltin() {
  if (!builtinNotes) builtinNotes = Prac.builtin().map((b) => ({ id: b.id, kind: 'notas', title: b.title, author: b.author, tip: b.tip, score: b.score, level: b.levelHint, builtin: true }));
  return builtinNotes;
}
export const pieces = computed(() => [...notesBuiltin(), ...user.value]);
export const pieceById = (id) => pieces.value.find((p) => p.id === id) || null;
export const exerciseById = (id) => chordExercises.find((e) => e.id === id) || null;
export const LEVELS = Prac.LEVELS;

/** agrega una pieza desde un archivo (MIDI .mid, MusicXML .musicxml/.xml o .mxl) */
export async function importPiece(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  const name = file.name.replace(/\.[^.]+$/, '');
  let score;
  if (/\.midi?$/i.test(file.name) || (u8[0] === 0x4d && u8[1] === 0x54 && u8[2] === 0x68 && u8[3] === 0x64)) score = Prac.midiScore(u8);
  else if (/\.mxl$/i.test(file.name) || (u8[0] === 0x50 && u8[1] === 0x4b)) score = await Prac.mxlScore(u8);
  else score = Prac.mxlScore(Prac.textOf(u8));
  if (score && score.then) score = await score;
  if (!score || !score.notes || !score.notes.length) throw new Error('No encontré notas en ese archivo.');
  Prac.pracHands(score);
  const lv = Prac.levelNotes ? Prac.levelNotes(score) : 0;
  const it = { id: 'u' + Date.now().toString(36), kind: 'notas', title: score.title || name, author: score.author || '', score, level: typeof lv === 'object' ? lv.level : lv, mine: true, at: Date.now() };
  user.value = [it, ...user.value];
  if (!persist()) { user.value = user.value.slice(1); throw new Error('No hay espacio en este equipo para esa pieza.'); }
  return it;
}
export function removePiece(id) { user.value = user.value.filter((p) => p.id !== id); persist(); }
