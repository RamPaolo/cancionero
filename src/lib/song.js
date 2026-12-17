/* Canción: del texto con [acordes] a un modelo con renglones, estrofas (bloques) y orden de interpretación.
   Formato del texto (el mismo de siempre):
     '# CORO 1'               rótulo de una parte
     '> (DE NUEVO CORO 1)'    nota o indicación
     '! Intro: [G] [A]'       renglón instrumental (acordes sin letra)
     ''                       espacio entre estrofas
     'Yo le a[D]labo'         letra con cada acorde anclado a su sílaba */
import { splitTok, parseChord, isChordTok, detectKey, parseKey, chordOf } from './music.js';

export const REPEAT_RE = /\(\s*[xX]\s*(\d+)\s*\)|(?:^|\s)[xX]\s?(\d+)(?=\s*$)/;

export function splitMulti(inner) {
  const t = inner.trim();
  if (!/[\s,]/.test(t)) return [inner];
  const parts = t.split(/[\s,]+/).filter(Boolean);
  if (parts.length > 1 && parts.every((p) => isChordTok(p) || /^\(?[xX]\s?\d+\)?$/.test(p))) return parts;
  return [inner];
}
/** «Yo le a[D]labo» → [{c:null,t:'Yo le a'},{c:'D',t:'labo'}] */
export function segsOf(s) {
  const segs = [], re = /\[([^\]]*)\]/g;
  let last = 0, m, cur = { c: null, t: '' };
  while ((m = re.exec(s))) {
    cur.t += s.slice(last, m.index);
    if (cur.c !== null || cur.t !== '') segs.push(cur);
    const parts = splitMulti(m[1]);
    for (let q = 0; q < parts.length - 1; q++) segs.push({ c: parts[q], t: '' });
    cur = { c: parts[parts.length - 1], t: '' };
    last = re.lastIndex;
  }
  cur.t += s.slice(last);
  if (cur.c !== null || cur.t !== '' || !segs.length) segs.push(cur);
  return segs;
}
export function parseLine(raw) {
  if (raw === '' || /^\s*$/.test(raw)) return { type: 'blank' };
  if (raw[0] === '#') return { type: 'label', text: raw.replace(/^#\s?/, '').trim() };
  if (raw[0] === '>') return { type: 'note', text: raw.replace(/^>\s?/, '').trim() };
  if (raw[0] === '!') return { type: 'instr', segs: segsOf(raw.replace(/^!\s?/, '')) };
  return { type: 'lyric', segs: segsOf(raw) };
}
export const lineText = (l) => (l.segs ? l.segs.map((s) => s.t).join('') : l.text || '');
export const lineChords = (l) => (l.segs ? l.segs.filter((s) => s.c != null && chordOf(s.c)).map((s) => s.c) : []);
/** repeticiones que pide el renglón: «(x2)» → 2 */
export function lineRepeat(l) {
  const t = lineText(l) + ' ' + (l.segs || []).filter((s) => s.c && /^\(?[xX]\d+\)?$/.test(s.c)).map((s) => s.c).join(' ');
  const m = /\(\s*[xX]\s*(\d+)\s*\)|\b[xX]\s?(\d+)\b/.exec(t);
  return m ? Math.max(1, Math.min(9, +(m[1] || m[2]))) : 1;
}

const KIND = [
  [/^coro|estribillo|chorus/i, 'coro'],
  [/^pre-?coro/i, 'precoro'],
  [/^puente|bridge/i, 'puente'],
  [/^intro/i, 'intro'],
  [/^final|outro|fin\b/i, 'final'],
  [/^(verso|estrofa|secci[oó]n|verse)/i, 'verso'],
  [/^(instr|interludio|solo|cambio)/i, 'instr'],
];
export function kindOf(label) {
  for (const [re, k] of KIND) if (re.test(label || '')) return k;
  return 'verso';
}
export function prettyLabel(t) {
  const s = String(t || '').trim();
  if (!s) return s;
  // «VERSO 1 (primera ronda)» → «Verso 1 (primera ronda)»: lo que está en mayúsculas pasa a normal
  return s.replace(/[A-ZÁÉÍÓÚÑÜ][A-ZÁÉÍÓÚÑÜ0-9 .,'-]+/g, (w, i) => (i === 0 ? w.charAt(0) + w.slice(1).toLowerCase() : w.toLowerCase()))
    .replace(/\b(dios|jesús|señor|espíritu santo|maría)\b/gi, (x) => x.replace(/(^|\s)\S/g, (c) => c.toUpperCase()));
}
const normLabel = (s) => String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Modelo de la canción: renglones, bloques (estrofas) y orden de interpretación */
export function buildModel(song) {
  const lines = String(song.src || '').replace(/\r/g, '').split('\n').map(parseLine);
  lines.forEach((l, i) => { l.i = i; });
  // bloques: se cortan en renglones en blanco, en rótulos y después de una nota («(DE NUEVO …)» separa partes)
  const blocks = [], head = [];
  let cur = null, unl = 0;
  const open = (label) => {
    cur = { id: blocks.length, label: label || '', lines: [], notes: [] };
    blocks.push(cur);
  };
  for (const l of lines) {
    if (l.type === 'blank') { if (cur && cur.lines.length) cur = null; continue; }
    if (l.type === 'label') { open(l.text); l.block = cur.id; continue; }
    if (l.type === 'note') {
      const tgt = cur || blocks[blocks.length - 1];
      if (!tgt) { if (!/^tempo\s*:\s*-*\s*bpm\s*$/i.test(l.text.trim())) head.push(l.i); continue; }   // notas del comienzo (tempo, autor…); «tempo: --bpm» vacío no se muestra
      tgt.notes.push(l.i); l.block = tgt.id;
      if (cur && cur.lines.length) cur = null;
      continue;
    }
    if (!cur) open('');
    cur.lines.push(l.i);
    l.block = cur.id;
  }
  // nombres: rótulo propio; los que no tienen, «Sección n» si las notas hablan de secciones sin rotularlas
  const hasSecLabel = blocks.some((b) => /^SECCION/.test(normLabel(b.label)));
  const notesText = lines.filter((l) => l.type === 'note').map((l) => l.text).join(' ');
  const autoSec = !hasSecLabel && /SECCI[OÓ]N/i.test(notesText);
  for (const b of blocks) {
    b.kind = b.label ? kindOf(b.label) : (b.lines.length && b.lines.every((i) => lines[i].type === 'instr') ? 'instr' : 'verso');
    if (!b.label && b.lines.length && b.kind !== 'instr') { unl++; b.num = unl; b.auto = (autoSec ? 'Sección ' : 'Estrofa ') + unl; }
    b.name = b.label ? prettyLabel(b.label) : (b.auto || 'Instrumental');
    b.text = b.lines.map((i) => lineText(lines[i]).trim()).join('\n');
  }
  // acordes y tonalidad
  const chords = [];
  for (const l of lines) if (l.segs) for (const s of l.segs) { if (s.c != null) { const c = chordOf(s.c); if (c) chords.push(c); } }
  const key = parseKey(song.key) || detectKey(chords);
  const tm = /tempo[^0-9]{0,12}(\d{2,3})\s*bpm/i.exec(lines.filter((l) => l.type === 'note').map((l) => l.text).join(' '));
  const model = { song, lines, blocks, head, chords, key, hasChords: chords.length > 0, tempo: song.tempo || (tm ? +tm[1] : null) };
  model.order = arrangement(model);
  return model;
}

/* Orden en que se canta: los bloques de corrido, con «(DE NUEVO …)» como repetición del bloque nombrado.
   Si el bloque anterior ya es el mismo texto, la nota es solo un rótulo («esta es la sección 1 otra vez»). */
export function arrangement(model) {
  const { blocks, lines } = model;
  const order = [];
  const find = (name) => {
    const n = normLabel(name);
    if (!n) return null;
    let b = blocks.find((x) => normLabel(x.label) === n);
    if (b) return b;
    const m = /^(SECCION|CORO|VERSO|ESTROFA)\s*(\d+)/.exec(n);
    if (m) {
      b = blocks.find((x) => normLabel(x.label).startsWith(m[1] + ' ' + m[2]));
      if (b) return b;
      if (m[1] === 'SECCION' || m[1] === 'ESTROFA' || m[1] === 'VERSO') {
        b = blocks.find((x) => !x.label && x.num === +m[2]);
        if (b) return b;
      }
    }
    return null;
  };
  for (const b of blocks) {
    if (b.lines.length) order.push(b.id);
    for (const ni of b.notes) {
      const t = lines[ni].text;
      const again = /DE NUEVO|OTRA VEZ|REPETIR|\bX\s?\d\b/i.test(t);
      if (!again) continue;
      if (/\d+\s*\.\s*[A-ZÁÉÍÓÚÑ]/.test(t.replace(/^\(?\s*DE NUEVO\s*-?\s*/i, ''))) continue;     // otra canción del popurrí
      const times = /\bX\s?(\d)\b/i.exec(t) ? +/\bX\s?(\d)\b/i.exec(t)[1] : 1;
      let targets = [];
      const re = /(CORO|SECCI[OÓ]N|VERSO|ESTROFA)\s*(\d+)(?:\s*Y\s*(\d+))?/gi;
      let m;
      while ((m = re.exec(t))) {
        targets.push(m[1] + ' ' + m[2]);
        if (m[3]) targets.push(m[1] + ' ' + m[3]);
      }
      let tb = targets.map(find).filter(Boolean);
      if (!tb.length && /DE NUEVO\s*\)?$/i.test(t.trim())) {
        // «(DE NUEVO)» a secas: el último coro, o si no el bloque anterior
        const prevCoro = [...blocks.slice(0, b.id + 1)].reverse().find((x) => x.kind === 'coro');
        tb = [prevCoro || b];
      }
      // ¿es solo un rótulo? (el bloque recién escrito ya repite el texto del destino) ¿o la repetición viene escrita después?
      if (tb.length === 1 && b.lines.length && tb[0].id !== b.id && tb[0].text === b.text) continue;
      const nb = blocks[b.id + 1], first = (x) => (x && x.lines.length ? lineText(lines[x.lines[0]]).trim() : null);
      if (tb.length && nb && first(nb) && first(nb) === first(tb[0]) && nb.id !== tb[0].id) continue;
      for (let k = 0; k < times; k++) for (const x of tb) if (x.lines.length) order.push(x.id);
    }
  }
  return order;
}

/* ---------------- Búsqueda ---------------- */
export const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
export function searchText(song) {
  const plain = String(song.src || '').split('\n').filter((l) => !/^[#>!]/.test(l)).map((l) => l.replace(/\[[^\]]*\]/g, '')).join(' ');
  return fold([song.num, song.title, song.author, plain].join(' '));
}
export function firstLine(song) {
  for (const raw of String(song.src || '').split('\n')) {
    if (!raw.trim() || /^[#>!]/.test(raw)) continue;
    return raw.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
  }
  return '';
}
/** «YO VINE A ALABAR A DIOS» → «Yo vine a alabar a Dios» (con los nombres propios en mayúscula) */
const PROPER = ['Dios', 'Señor', 'Jesús', 'Jesucristo', 'Cristo', 'María', 'Israel', 'Judá', 'Jerusalén', 'Elohim', 'Shaddai',
  'Adonai', 'Yahvé', 'Teruah', 'Apu', 'Taytayku', 'Sumaq', 'Pentecostés', 'Padre', 'Espíritu', 'Santo', 'Rey', 'Shofar'];
const PMAP = Object.fromEntries(PROPER.map((w) => [w.toLowerCase(), w]));
export function niceTitle(t) {
  const s = String(t || '');
  if (s !== s.toUpperCase()) return s;
  const words = s.toLowerCase().split(/(\s+|,|\.|¡|!|¿|\?|\(|\))/);
  let first = true;
  return words.map((w) => {
    if (!/[a-záéíóúüñ]/.test(w)) return w;
    if (PMAP[w]) { first = false; return PMAP[w]; }
    if (first) { first = false; return w[0].toUpperCase() + w.slice(1); }
    return w;
  }).join('').replace(/\bdios\b/g, 'Dios');
}
export { segsOf as segs };
