/* Cómo se toca cada acorde en cada instrumento: guitarra (formas abiertas y con cejilla), ukelele, charango y bajo */
import { chordOf, chordIntervals, mod12, simpleQual } from './music.js';

export const INSTRUMENTS = {
  guitarra: { name: 'Guitarra', strings: [40, 45, 50, 55, 59, 64], names: ['Mi', 'La', 'Re', 'Sol', 'Si', 'Mi'], frets: 5 },
  ukelele: { name: 'Ukelele', strings: [67, 60, 64, 69], names: ['Sol', 'Do', 'Mi', 'La'], frets: 5, reentrant: true },
  charango: { name: 'Charango', strings: [67, 72, 76, 69, 76], names: ['Sol', 'Do', 'Mi', 'La', 'Mi'], frets: 5, reentrant: true },
  bajo: { name: 'Bajo', strings: [28, 33, 38, 43], names: ['Mi', 'La', 'Re', 'Sol'], frets: 7 },
};

/* ---------- Guitarra: formas abiertas conocidas (cuerda 6 → 1; -1 = no se toca) ---------- */
const OPEN = {
  'C': [-1, 3, 2, 0, 1, 0], 'C7': [-1, 3, 2, 3, 1, 0], 'Cmaj7': [-1, 3, 2, 0, 0, 0], 'Cadd9': [-1, 3, 2, 0, 3, 0], 'Csus4': [-1, 3, 3, 0, 1, 1], 'Csus2': [-1, 3, 0, 0, 1, 3],
  'D': [-1, -1, 0, 2, 3, 2], 'Dm': [-1, -1, 0, 2, 3, 1], 'D7': [-1, -1, 0, 2, 1, 2], 'Dm7': [-1, -1, 0, 2, 1, 1], 'Dmaj7': [-1, -1, 0, 2, 2, 2],
  'Dsus4': [-1, -1, 0, 2, 3, 3], 'Dsus2': [-1, -1, 0, 2, 3, 0], 'D/F#': [2, -1, 0, 2, 3, 2],
  'E': [0, 2, 2, 1, 0, 0], 'Em': [0, 2, 2, 0, 0, 0], 'E7': [0, 2, 0, 1, 0, 0], 'Em7': [0, 2, 0, 0, 0, 0], 'Emaj7': [0, 2, 1, 1, 0, 0], 'Esus4': [0, 2, 2, 2, 0, 0],
  'F': [1, 3, 3, 2, 1, 1], 'Fmaj7': [-1, -1, 3, 2, 1, 0], 'F7': [1, 3, 1, 2, 1, 1], 'Fm': [1, 3, 3, 1, 1, 1],
  'G': [3, 2, 0, 0, 0, 3], 'G7': [3, 2, 0, 0, 0, 1], 'Gmaj7': [3, 2, 0, 0, 0, 2], 'Gsus4': [3, 3, 0, 0, 1, 3], 'G/B': [-1, 2, 0, 0, 0, 3],
  'A': [-1, 0, 2, 2, 2, 0], 'Am': [-1, 0, 2, 2, 1, 0], 'A7': [-1, 0, 2, 0, 2, 0], 'Am7': [-1, 0, 2, 0, 1, 0], 'Amaj7': [-1, 0, 2, 1, 2, 0],
  'Asus4': [-1, 0, 2, 2, 3, 0], 'Asus2': [-1, 0, 2, 2, 0, 0],
  'B7': [-1, 2, 1, 2, 0, 2], 'Bm': [-1, 2, 4, 4, 3, 2], 'Bm7': [-1, 2, 0, 2, 0, 2], 'B': [-1, 2, 4, 4, 4, 2],
};
// formas móviles con cejilla: E (fundamental en la 6.ª) y A (en la 5.ª)
const MOVE = {
  E: { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, -1, 1, 1, 0, -1], sus4: [0, 2, 2, 2, 0, 0], sus2: [0, 2, 4, 4, 0, 0], dim: [0, 1, 2, 0, -1, -1], aug: [0, 3, 2, 1, 1, 0] },
  A: { '': [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], '7': [-1, 0, 2, 0, 2, 0], m7: [-1, 0, 2, 0, 1, 0], maj7: [-1, 0, 2, 1, 2, 0], sus4: [-1, 0, 2, 2, 3, 0], sus2: [-1, 0, 2, 2, 0, 0], dim: [-1, 0, 1, 2, 1, -1], aug: [-1, 0, 3, 2, 2, 1] },
};
const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** forma de guitarra: {frets:[6], base (traste de arriba), barre, fingers} */
export function guitarShape(tokOrChord, opts = {}) {
  const c = typeof tokOrChord === 'string' ? chordOf(tokOrChord) : tokOrChord;
  if (!c) return null;
  const q = simpleQual(c.qual);
  const name = SH[c.root] + q;
  const slash = c.bass != null && c.bass !== c.root ? '/' + SH[c.bass] : '';
  let frets = OPEN[name + slash] || OPEN[name] || OPEN[SH[c.root] + (q === 'm7' ? 'm7' : q === '7' ? '7' : q === 'm' ? 'm' : '')];
  if (frets && OPEN[name] && !OPEN[name + slash] && slash) frets = withBass(frets, c.bass);
  if (!frets) {
    // la cejilla más baja entre la forma de Mi y la de La
    const qq = MOVE.E[q] ? q : (q === '7' || q === 'm7' ? q : (q.startsWith('m') ? 'm' : ''));
    const fE = mod12(c.root - 4), fA = mod12(c.root - 9);
    const cands = [];
    const add = (shape, f) => { if (shape && f >= 1 && f <= 11) cands.push({ frets: shape.map((x) => (x < 0 ? -1 : x + f)), barre: f }); };
    add(MOVE.E[qq], fE || 12); add(MOVE.A[qq], fA || 12);
    cands.sort((a, b) => a.barre - b.barre);
    if (!cands.length) return null;
    frets = cands[0].frets;
    if (slash) frets = withBass(frets, c.bass);
  }
  return finishShape(frets, INSTRUMENTS.guitarra.strings);
}
function withBass(frets, bassPc) {
  const S = INSTRUMENTS.guitarra.strings;
  const out = frets.slice();
  // poner la nota del bajo en la 6.ª o la 5.ª cuerda, cerca de la forma
  const used = frets.filter((f) => f > 0);
  const lo = used.length ? Math.min(...used) : 0, hi = used.length ? Math.max(...used) : 3;
  for (const s of [0, 1]) {
    for (let f = Math.max(0, lo - 1); f <= Math.max(hi, 4); f++) {
      if (mod12(S[s] + f) === bassPc) {
        out[s] = f;
        for (let k = 0; k < s; k++) out[k] = -1;
        return out;
      }
    }
  }
  return out;
}
function finishShape(frets, strings) {
  const played = frets.filter((f) => f > 0);
  const min = played.length ? Math.min(...played) : 1, max = played.length ? Math.max(...played) : 1;
  const base = max <= 4 ? 1 : min;
  // cejilla: el traste más bajo, si ocupa 2 cuerdas o más no seguidas por cuerdas al aire
  let barre = null;
  if (played.length >= 4 && min > 0) {
    const idx = frets.map((f, i) => (f === min ? i : -1)).filter((i) => i >= 0);
    if (idx.length >= 2 && frets.slice(idx[0]).every((f) => f === -1 || f >= min)) barre = { fret: min, from: idx[0], to: idx[idx.length - 1] };
  }
  const notes = frets.map((f, i) => (f < 0 ? null : strings[i] + f));
  return { frets, base, barre, notes, span: max - (played.length ? min : max) };
}

/* ---------- Instrumentos con otra afinación (ukelele, charango): se busca la forma más cómoda ---------- */
const genCache = new Map();
export function frettedShape(tokOrChord, instrument) {
  if (instrument === 'guitarra') return guitarShape(tokOrChord);
  const inst = INSTRUMENTS[instrument];
  const c = typeof tokOrChord === 'string' ? chordOf(tokOrChord) : tokOrChord;
  if (!inst || !c) return null;
  const key = instrument + ':' + c.root + ':' + c.qual + ':' + c.bass;
  if (genCache.has(key)) return genCache.get(key);
  const iv = chordIntervals(c.qual).map((i) => mod12(i));
  const pcs = [...new Set(iv.map((i) => mod12(c.root + i)))];
  const need = new Set([c.root, mod12(c.root + (iv.includes(3) ? 3 : iv.includes(4) ? 4 : iv[1] || 7))]);
  if (iv.includes(10)) need.add(mod12(c.root + 10));
  if (iv.includes(11)) need.add(mod12(c.root + 11));
  const S = inst.strings, n = S.length;
  let best = null;
  for (let pos = 0; pos <= 7; pos++) {
    const opts = S.map((open) => {
      const o = [];
      for (let f = 0; f <= 12; f++) {
        if (f !== 0 && (f < pos || f > pos + 3)) continue;
        if (pcs.includes(mod12(open + f))) o.push(f);
      }
      return o;
    });
    if (opts.some((o) => !o.length)) continue;
    const rec = (i, acc) => {
      if (i === n) {
        const got = new Set(acc.map((f, k) => mod12(S[k] + f)));
        for (const p of need) if (!got.has(p)) return;
        const pressed = acc.filter((f) => f > 0);
        const span = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
        if (span > 3) return;
        const fingers = pressed.length;
        let cost = span * 1.2 + (pressed.length ? Math.max(...pressed) : 0) * 0.35 + Math.max(0, fingers - 3) * 1.5 - acc.filter((f) => f === 0).length * 0.25;
        if (!inst.reentrant) { const low = Math.min(...acc.map((f, k) => S[k] + f)); if (mod12(low) !== (c.bass != null ? c.bass : c.root)) cost += 2; }
        if (!best || cost < best.cost) best = { cost, frets: acc.slice() };
        return;
      }
      for (const f of opts[i]) { acc.push(f); rec(i + 1, acc); acc.pop(); }
    };
    rec(0, []);
  }
  const res = best ? finishShape(best.frets, S) : null;
  genCache.set(key, res);
  return res;
}

/* ---------- Bajo: dónde está la nota (fundamental o la del bajo) y su quinta ---------- */
export function bassPositions(tokOrChord) {
  const c = typeof tokOrChord === 'string' ? chordOf(tokOrChord) : tokOrChord;
  if (!c) return null;
  const S = INSTRUMENTS.bajo.strings;
  const root = c.bass != null ? c.bass : c.root;
  // fundamental en la 4.ª (Mi) o 3.ª (La) cuerda, lo más abajo posible
  const fE = mod12(root - mod12(S[0])), fA = mod12(root - mod12(S[1]));
  const onE = { string: 0, fret: fE };
  const onA = { string: 1, fret: fA };
  const main = fE <= 4 || fE <= fA ? onE : onA;
  const fifth = { string: main.string + 1, fret: main.fret + 2 };
  const octave = { string: main.string + 2, fret: main.fret + 2 };
  const third = isMinor(c) ? { string: main.string + 1, fret: main.fret - 2 } : { string: main.string + 1, fret: main.fret - 1 };
  return { root: main, fifth, octave, third: third.fret >= 0 ? third : null, midi: S[main.string] + main.fret, pc: root };
}
const isMinor = (c) => /^m(?!aj)|^min/.test(c.qual);
