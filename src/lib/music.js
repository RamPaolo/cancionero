/* Teoría musical del cancionero: acordes, notas, tonalidades, cambio de tono y notaciones.
   Sin interfaz: se usa en la app y en las pruebas con Node. */

export const SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const LATIN = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const BASE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
// tonalidades mayores que se escriben con bemoles (Fa, Sib, Mib, Lab, Reb)
const FLAT_MAJOR = new Set([5, 10, 3, 8, 1]);
// Números como los aprendió Diego: Do = 1, Re = 2 … Si = 7 (las teclas negras con #)
export const NUMS = ['1', '1#', '2', '2#', '3', '4', '4#', '5', '5#', '6', '6#', '7'];
const DEGREE = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

const CORE_RE = /^[A-G][#b]?(?:maj|min|aug|dim|sus|add|m|M|\+|°|ø)*\d*(?:(?:sus|add|maj|b|#)\d+)*(?:\/[A-G][#b]?)?$/;
const SPLIT_RE = /^([(\[{]*)(.*?)([)\]},.:;]*)$/;
const PARSE_RE = /^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/;

export const mod12 = (n) => ((n % 12) + 12) % 12;
const pcOf = (letter, acc) => mod12(BASE[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0));

/** «(A7)» → {pre:'(', core:'A7', post:')'} */
export function splitTok(tok) {
  const m = SPLIT_RE.exec(tok);
  return m ? { pre: m[1], core: m[2], post: m[3] } : { pre: '', core: tok, post: '' };
}
export const isChordCore = (core) => CORE_RE.test(core);
export const isChordTok = (tok) => isChordCore(splitTok(tok).core);

const _cache = new Map();
/** «F#m7/C#» → {root:6, rootName:'F#', qual:'m7', bass:1, bassName:'C#'} (o null si no es acorde) */
export function parseChord(core) {
  if (_cache.has(core)) return _cache.get(core);
  const m = PARSE_RE.exec(core);
  let r = null;
  if (m && CORE_RE.test(core)) {
    r = { root: pcOf(m[1], m[2]), rootName: m[1] + m[2], qual: m[3] || '', bass: m[4] ? pcOf(m[4], m[5]) : null, bassName: m[4] ? m[4] + m[5] : null };
  }
  _cache.set(core, r);
  return r;
}
/** acorde de un token cualquiera («(A7)», «Dm,») o null */
export const chordOf = (tok) => parseChord(splitTok(tok).core);
export const isMinorQual = (q) => /^m(?!aj)/.test(q) || /^min/.test(q);

export function noteName(pc, spell, notation) {
  let n = (spell === 'flat' ? FLAT : SHARP)[mod12(pc)];
  if (notation === 'es') n = LATIN[n[0]] + n.slice(1);
  else if (notation === 'num') n = NUMS[mod12(pc)];
  return n;
}
export function spellForKey(pc, minor) {
  const major = minor ? mod12(pc + 3) : mod12(pc);
  return FLAT_MAJOR.has(major) ? 'flat' : 'sharp';
}

/** intervalos del acorde (semitonos desde la fundamental) */
export function chordIntervals(q) {
  let iv;
  if (/^(dim|°)/.test(q)) iv = [0, 3, 6];
  else if (/^(aug|\+)/.test(q)) iv = [0, 4, 8];
  else if (/^m(?!aj)|^min/.test(q)) iv = [0, 3, 7];
  else iv = [0, 4, 7];
  if (/sus2/.test(q)) iv = [0, 2, 7];
  else if (/sus/.test(q)) iv = [0, 5, 7];
  if (/^5$/.test(q)) iv = [0, 7];
  if (/ø|m7b5/.test(q)) iv = [0, 3, 6, 10];
  else if (/dim7|°7/.test(q)) iv = [0, 3, 6, 9];
  else if (/maj7|M7|maj9/.test(q)) iv = iv.concat([11]);
  else if (/(^|[^d])(7|9|11|13)/.test(q) && !/add/.test(q)) iv = iv.concat([10]);
  if (/(^|[^j])6/.test(q) && !/13/.test(q)) iv = iv.concat([9]);
  if (/add9|add2|(^|[^d])9/.test(q)) iv = iv.concat([14]);
  if (/add4|11/.test(q)) iv = iv.concat([17]);
  if (/13/.test(q)) iv = iv.concat([21]);
  return iv;
}
/** clases de altura (0-11) del acorde, con la fundamental primero */
export function chordPcs(ch) {
  if (!ch) return [];
  const out = [];
  for (const i of chordIntervals(ch.qual)) { const p = mod12(ch.root + i); if (!out.includes(p)) out.push(p); }
  if (ch.bass != null && !out.includes(ch.bass)) out.push(ch.bass);
  return out;
}
/** tipo simple del acorde: '' mayor, 'm' menor, '7', 'm7', 'maj7', 'dim', 'aug', 'sus4', 'sus2' */
export function simpleQual(q) {
  if (/^(dim|°)|m7b5|ø/.test(q)) return 'dim';
  if (/^(aug|\+)/.test(q)) return 'aug';
  if (/^maj7|^M7/.test(q)) return 'maj7';
  if (/^m7/.test(q)) return 'm7';
  if (/^m(?!aj)|^min/.test(q)) return 'm';
  if (/^7|^9|^13/.test(q)) return '7';
  if (/^sus4|^sus$/.test(q)) return 'sus4';
  if (/^sus2/.test(q)) return 'sus2';
  return '';
}

/** Nombre de un acorde transpuesto y en la notación pedida.
    opts: {shift, spell:'sharp'|'flat', notation:'en'|'es'|'num'|'deg', key:{pc,minor} (para 'deg'), keep} */
export function transposeTok(tok, opts) {
  const p = splitTok(tok);
  const c = parseChord(p.core);
  if (!c) return tok;
  const shift = opts.shift || 0, notation = opts.notation || 'en';
  let rootS, bassS;
  if (notation === 'deg' && opts.key) {
    // grados respecto de la tonalidad original (no cambian al transponer)
    const k = opts.key.pc;
    rootS = DEGREE[mod12(c.root - k)];
    bassS = c.bass == null ? null : DEGREE[mod12(c.bass - k)];
    return p.pre + rootS + supQual(c.qual) + (bassS ? '/' + bassS : '') + p.post;
  }
  if (opts.keep && shift === 0 && notation !== 'num') {
    rootS = c.rootName; bassS = c.bassName;
    if (notation === 'es') {
      rootS = LATIN[rootS[0]] + rootS.slice(1);
      if (bassS) bassS = LATIN[bassS[0]] + bassS.slice(1);
    }
  } else {
    rootS = noteName(c.root + shift, opts.spell, notation);
    bassS = c.bass == null ? null : noteName(c.bass + shift, opts.spell, notation);
  }
  return p.pre + rootS + (notation === 'num' ? supQual(c.qual) : c.qual) + (bassS ? '/' + bassS : '') + p.post;
}
const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** en números, el «7» del acorde va chiquito arriba para no confundirlo con la nota: «5⁷», «2m⁷» */
export const supQual = (q) => String(q || '').replace(/\d/g, (d) => SUP[d]);

/* ---------------- Tonalidad ---------------- */
const W_MAJOR = { maj: { 0: 3, 5: 2, 7: 2.6, 2: 0.6, 4: 0.5, 10: 0.6, 9: 0.2, 8: 0.2 }, min: { 2: 1.8, 4: 1.2, 9: 2, 5: 0.5, 7: 0.3 } };
const W_MINOR = { min: { 0: 3, 5: 2, 7: 1.2, 2: 0.3 }, maj: { 7: 2.6, 3: 2, 8: 2, 10: 2, 5: 0.6, 0: 0.3, 2: 0.3 } };
/** tonalidad más probable de una lista de acordes parseados */
export function detectKey(chords) {
  if (!chords.length) return { pc: 0, minor: false };
  let best = null;
  for (let r = 0; r < 12; r++) {
    for (const minor of [false, true]) {
      const W = minor ? W_MINOR : W_MAJOR;
      let score = 0;
      for (const c of chords) {
        const iv = mod12(c.root - r), m = isMinorQual(c.qual);
        score += (m ? W.min : W.maj)[iv] || -0.4;
      }
      const isTonic = (c) => c.root === r && isMinorQual(c.qual) === minor;
      if (isTonic(chords[0])) score += 3;
      if (isTonic(chords[chords.length - 1])) score += 4;
      if (!best || score > best.score) best = { pc: r, minor, score };
    }
  }
  return { pc: best.pc, minor: best.minor };
}
export function keyName(key, notation, spell) {
  return noteName(key.pc, spell || spellForKey(key.pc, key.minor), notation === 'num' ? 'en' : notation) + (key.minor ? 'm' : '');
}
/** «Am», «Sib», «F#m» → {pc, minor} */
export function parseKey(s) {
  if (!s) return null;
  const t = String(s).trim().replace(/^Do/i, 'C').replace(/^Re/i, 'D').replace(/^Mi/i, 'E').replace(/^Fa/i, 'F').replace(/^Sol/i, 'G').replace(/^La/i, 'A').replace(/^Si/i, 'B');
  const c = parseChord(t.replace(/menor$/i, 'm').replace(/\s+/g, ''));
  return c ? { pc: c.root, minor: isMinorQual(c.qual) } : null;
}

/* ---------------- Cejilla (capo) ---------------- */
const EASY = { 'C': 0, 'D': 0, 'E': 0, 'G': 0, 'A': 0, 'Am': 0, 'Em': 0, 'Dm': 0,
  'C7': 0, 'D7': 0, 'E7': 0, 'G7': 0, 'A7': 0, 'B7': 0.3, 'Am7': 0, 'Em7': 0, 'Dm7': 0.2,
  'Cmaj7': 0.2, 'Fmaj7': 0.4, 'Asus4': 0.2, 'Dsus4': 0.2, 'Esus4': 0.2, 'Asus2': 0.2, 'Dsus2': 0.2,
  'F': 1.2, 'Bm': 1.4, 'Bm7': 1, 'F#m': 1.8, 'Gm': 1.8, 'B': 1.6, 'F#': 2, 'A#': 2.2, 'C#m': 2,
  'G#m': 2.4, 'Cm': 2, 'Fm': 2.2, 'A#m': 2.6, 'D#m': 2.8, 'F#m7': 1.2, 'C#m7': 1.4, 'G#7': 2.4, 'C#7': 2.4 };
function shapeCost(c, shift) {
  const sq = simpleQual(c.qual);
  const name = SHARP[mod12(c.root + shift)] + (sq === 'dim' || sq === 'aug' ? '' : sq);
  if (name in EASY) return EASY[name];
  const triad = SHARP[mod12(c.root + shift)] + (isMinorQual(c.qual) ? 'm' : '');
  if (triad in EASY) return EASY[triad] + 0.3;
  return 3;
}
/** mejor cejilla (0-7) para tocar con formas abiertas lo que suena (acordes ya parseados, desplazamiento que suena) */
export function suggestCapo(chords, soundShift = 0) {
  const seen = new Set(), list = [];
  for (const c of chords) { const k = c.root + '|' + simpleQual(c.qual); if (!seen.has(k)) { seen.add(k); list.push(c); } }
  let best = { capo: 0, cost: Infinity };
  for (let capo = 0; capo <= 7; capo++) {
    let cost = capo * 0.45;
    for (const c of list) cost += shapeCost(c, soundShift - capo);
    if (cost < best.cost - 1e-9) best = { capo, cost };
  }
  return best.capo;
}

/** acordes de la escala mayor (o menor natural) de una tonalidad, en orden I..VII */
export function diatonic(key) {
  const majSteps = [0, 2, 4, 5, 7, 9, 11], majQ = ['', 'm', 'm', '', '', 'm', 'dim'];
  const minSteps = [0, 2, 3, 5, 7, 8, 10], minQ = ['m', 'dim', '', 'm', 'm', '', ''];
  const steps = key.minor ? minSteps : majSteps, q = key.minor ? minQ : majQ;
  const spell = spellForKey(key.pc, key.minor);
  return steps.map((s, i) => {
    const pc = mod12(key.pc + s);
    return { pc, qual: q[i], name: noteName(pc, spell, 'en') + (q[i] === 'dim' ? 'dim' : q[i]), degree: i + 1 };
  });
}

/* ---------------- Piano ---------------- */
/** voz cercana: mano derecha (inversión que menos se mueve desde el acorde anterior) y bajo en la izquierda */
export function closeVoicing(tokOrChord, prev) {
  const c = typeof tokOrChord === 'string' ? chordOf(tokOrChord) : tokOrChord;
  if (!c) return null;
  let pcs = [];
  const seen = new Set();
  for (const x of chordIntervals(c.qual)) { const pc = mod12(c.root + x); if (!seen.has(pc)) { seen.add(pc); pcs.push({ pc, iv: mod12(x) }); } }
  if (pcs.length > 4) pcs = pcs.filter((p) => p.iv !== 7).slice(0, 4);
  const cands = [];
  for (let r = 0; r < pcs.length; r++) {
    const order = pcs.slice(r).concat(pcs.slice(0, r));
    for (let base = 48; base <= 76; base++) {
      if (mod12(base) !== order[0].pc) continue;
      const notes = [base];
      for (let k = 1; k < order.length; k++) { let nx = notes[k - 1] + 1; while (mod12(nx) !== order[k].pc) nx++; notes.push(nx); }
      if (notes[0] < 53 || notes[notes.length - 1] > 81) continue;
      cands.push({ notes, inv: r });
    }
  }
  const center = (n) => (n[0] + n[n.length - 1]) / 2;
  const cost = (n, inv) => {
    if (!prev || !prev.right) return inv * 3 + Math.abs(center(n) - 64) / 4;
    let d = 0;
    for (const x of n) { let b = 99; for (const y of prev.right) b = Math.min(b, Math.abs(x - y)); d += b; }
    for (const y of prev.right) { let b = 99; for (const x of n) b = Math.min(b, Math.abs(x - y)); d += b; }
    return d + Math.abs(center(n) - 64) * 0.15;
  };
  cands.sort((a, b) => cost(a.notes, a.inv) - cost(b.notes, b.inv) || a.inv - b.inv);
  const best = cands[0];
  const bassPc = c.bass != null ? c.bass : c.root;
  const left = 40 + mod12(bassPc - 40);       // bajo siempre entre Mi2 y Re#3: la mano izquierda no salta
  const n = best.notes.length;
  const fingers = n === 3 ? (best.inv === 1 ? [1, 2, 5] : [1, 3, 5]) : n === 4 ? [1, 2, 3, 5] : n === 2 ? [1, 5] : [1, 2, 3, 4, 5];
  return { right: best.notes, left, fingers, inv: best.inv, root: c.root, bass: bassPc };
}
/** voz fija y fácil: fundamental desde Do4 (para principiantes) */
export function rootVoicing(tokOrChord) {
  const c = typeof tokOrChord === 'string' ? chordOf(tokOrChord) : tokOrChord;
  if (!c) return null;
  let rootMidi = 60 + c.root;
  if (rootMidi > 66) rootMidi -= 12;
  const iv = chordIntervals(c.qual).filter((i) => i < 12);
  const right = iv.map((i) => rootMidi + i);
  const bassPc = c.bass != null ? c.bass : c.root;
  const left = 40 + mod12(bassPc - 40);
  return { right, left, fingers: right.length === 3 ? [1, 3, 5] : [1, 2, 3, 5].slice(0, right.length), inv: 0, root: c.root, bass: bassPc };
}
export const midiName = (m, notation = 'es') => noteName(m, 'sharp', notation === 'num' ? 'num' : notation) + (notation === 'num' ? '' : Math.floor(m / 12) - 1);
export const isBlack = (m) => [1, 3, 6, 8, 10].includes(mod12(m));

/** nombre corto y amigable de la calidad del acorde (para explicarle a un principiante) */
export function qualWords(q) {
  const s = simpleQual(q);
  return { '': 'mayor', m: 'menor', '7': 'séptima', m7: 'menor séptima', maj7: 'séptima mayor', dim: 'disminuido', aug: 'aumentado', sus4: 'suspendido 4', sus2: 'suspendido 2' }[s] || '';
}
