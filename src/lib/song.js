/* Canción: del texto con [acordes] a un modelo con renglones, estrofas (bloques) y orden de interpretación.
   Formato del texto (el mismo de siempre):
     '# CORO 1'               rótulo de una parte
     '#'                      (solo) aquí termina esa parte: la rayita de puntos que cierra, como en su cancionero
     '> (DE NUEVO CORO 1)'    nota o indicación
     '! Intro: [G] [A]'       renglón instrumental (acordes sin letra)
     ''                       espacio entre estrofas (adentro de una parte que cierra con «#», solo separa)
     'Yo le a[D]labo'         letra con cada acorde anclado a su sílaba
     'en [E (A)]ti'           varios acordes en la misma sílaba: afuera del paréntesis, la primera vuelta; adentro, la segunda
     'Se[E]ñor. [(A B7) (A)](x2)'   al final de lo que se repite: lo que va después de la 1.ª vuelta y lo que va después de la 2.ª */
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
  return juntos(segs);
}
/** Los acordes que van en un mismo lugar forman un grupo (g). alt: 0 = afuera del paréntesis; 1, 2… = primer, segundo paréntesis.
    «E (A)» → E {g:0, alt:0}, (A) {g:0, alt:1};  «(A B7) (A)» → alt 1, 1, 2 */
function juntos(segs) {
  let g = -1, ab = false, alt = 0;
  segs.forEach((s, i) => {
    if (s.c == null) { ab = false; return; }
    const p = splitTok(s.c), par = p.pre.includes('('), fin = p.post.includes(')'), rep = /^\(?[xX]\s?\d+\)?$/.test(s.c), pr = segs[i - 1];
    const aqui = pr && pr.c != null && (pr.t === '' || (ab && /^\s*\(\s*[xX]\s*\d+\s*\)\s*$/.test(pr.t)));
    if (!(aqui && (ab || par || rep))) { g++; alt = 0; }
    if (par && !ab && !rep) alt++;
    s.g = g; s.alt = ab || (par && !rep) ? alt : rep && pr && aqui ? pr.alt : 0;
    ab = (ab || (par && !rep)) && !fin;
  });
  return segs;
}
export function parseLine(raw) {
  if (raw === '' || /^\s*$/.test(raw)) return { type: 'blank' };
  if (/^#\s*$/.test(raw)) return { type: 'cierre' };
  if (raw[0] === '#') return { type: 'label', text: raw.replace(/^#\s?/, '').trim() };
  if (raw[0] === '>') return { type: 'note', text: raw.replace(/^>\s?/, '').trim() };
  if (raw[0] === '!') return { type: 'instr', segs: segsOf(raw.replace(/^!\s?/, '')) };
  return { type: 'lyric', segs: segsOf(raw) };
}
export const lineText = (l) => (l.segs ? l.segs.map((s) => s.t).join('') : l.text || '');
export const lineChords = (l) => (l.segs ? l.segs.filter((s) => s.c != null && chordOf(s.c)).map((s) => s.c) : []);
/** repeticiones que pide el renglón: «(x2)» → 2. (Un «x2» escrito arriba, entre los acordes, repite esos acordes, no la letra) */
export function lineRepeat(l) {
  const t = lineText(l);
  const m = /\(\s*[xX]\s*(\d+)\s*\)|\b[xX]\s?(\d+)\b/.exec(t);
  return m ? Math.max(1, Math.min(9, +(m[1] || m[2]))) : 1;
}

/* ---------- ¿qué acordes van en cada vuelta? ---------- */
const LETRA = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/;
/** los lugares con acordes de un renglón: [{main: [k…], par: [[k…], …], cola: ¿después de la última sílaba?}] */
export function lugares(l) {
  if (l._lug) return l._lug;
  const out = []; let ult = -1;
  l.segs.forEach((s, k) => { if (LETRA.test(String(s.t || '').replace(/\(\s*[xX]\s*\d+\s*\)/g, ''))) ult = k; });
  l.segs.forEach((s, k) => {
    if (s.c == null || !chordOf(s.c)) return;
    let o = out[out.length - 1]; if (!o || o.g !== s.g) { o = { g: s.g, main: [], par: [], cola: k > ult }; out.push(o); }
    if (!s.alt) o.main.push(k); else (o.par[s.alt - 1] = o.par[s.alt - 1] || []).push(k);
  });
  for (const o of out) o.par = o.par.filter(Boolean);
  l._lug = out; return out;
}
/** Qué se toca en la vuelta v (0 = la primera) de un renglón que se canta n veces: [por segmento] 'si', 'ad' (adorno: a veces
    lo toca, a veces no) u 'otra' (es de otra vuelta). null si ese segmento no tiene acorde. */
export function deVuelta(l, v = 0, n = 1) {
  const key = v + '/' + n; if (!l._vue) l._vue = {}; if (l._vue[key]) return l._vue[key];
  const st = l.segs.map(() => null), L = lugares(l), pon = (ks, x) => { for (const k of ks) st[k] = x; }, elige = (P, i) => P.forEach((ks, j) => pon(ks, j === Math.min(i, P.length - 1) ? 'si' : 'otra'));
  const fin = L.filter((o) => o.cola), PC = fin.flatMap((o) => o.par);
  for (const o of L) {
    if (o.cola) { pon(o.main, 'si'); continue; }
    if (o.main.length && o.par.length === 1) { pon(o.main, v ? 'otra' : 'si'); pon(o.par[0], v ? 'si' : 'otra'); }
    else if (o.main.length) { pon(o.main, 'si'); elige(o.par, v); }                                 // «Dm (D) (Dm)»: el Dm siempre, y la salida de cada vuelta
    else if (o.par.length > 1) elige(o.par, v); else if (o.par.length) pon(o.par[0], 'ad');
  }
  // la cola (sobre el «(x2)»): la salida de cada vuelta; si hay una sola, es la de la última vuelta
  if (PC.length > 1) elige(PC, v); else if (PC.length) pon(PC[0], n > 1 ? (v >= n - 1 ? 'si' : 'otra') : 'ad');
  l._vue[key] = st; return st;
}
/** los renglones en el orden en que se cantan, con «(x2)» y «DE NUEVO …» desplegados: [{line, block, oi, pass, reps, v, n}]
    pass: vuelta dentro del «(x2)»; v de n: qué vuelta es para los acordes (la del «(x2)» o, si no tiene, la vez que va esa parte) */
export function enOrden(model) {
  const out = [], veces = new Map(); for (const b of model.order) veces.set(b, (veces.get(b) || 0) + 1);
  const van = new Map();
  model.order.forEach((bid, oi) => {
    const b = model.blocks[bid]; if (!b) return;
    const vez = van.get(bid) || 0, tot = veces.get(bid); van.set(bid, vez + 1);
    let grp = [];
    const put = (li, pass, reps) => out.push({ line: li, block: bid, oi, pass, reps, v: reps > 1 ? pass : vez, n: reps > 1 ? reps : tot });
    for (const li of b.lines) {
      const l = model.lines[li]; if (!l.segs) continue;
      grp.push(li); const rep = l.type === 'instr' ? 1 : lineRepeat(l);
      if (rep > 1) { for (let r = 0; r < rep; r++) for (const g of grp) put(g, r, rep); grp = []; }
    }
    for (const g of grp) put(g, 0, 1);
  });
  return out;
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
    // pre: indicaciones antes de la letra («Alternativo: …»); gaps: renglones después de los que va un espacio; guia: rayitas de puntos
    cur = { id: blocks.length, label: label || '', lines: [], notes: [], pre: [], gaps: [], guia: /^\s*(coro|estribillo|secci[oó]n|pre-?coro|puente)/i.test(label || '') };
    blocks.push(cur);
  };
  /** ¿la parte que empieza en i dice dónde termina («#» solo, antes del rótulo siguiente)? */
  const cierraEn = (i) => { for (let k = i + 1; k < lines.length; k++) { if (lines[k].type === 'cierre') return k; if (lines[k].type === 'label') return -1; } return -1; };
  for (const l of lines) {
    const dentro = cur && cur.hasta > l.i;
    if (l.type === 'blank') { if (cur && cur.lines.length) { if (dentro) cur.gaps.push(cur.lines[cur.lines.length - 1]); else cur = null; } continue; }
    if (l.type === 'cierre') { cur = null; continue; }
    if (l.type === 'label') { open(l.text); cur.hasta = cierraEn(l.i); l.block = cur.id; continue; }
    if (l.type === 'note') {
      const tgt = cur || blocks[blocks.length - 1];
      if (!tgt) { if (!/^tempo\s*:\s*-*\s*bpm\s*$/i.test(l.text.trim())) head.push(l.i); continue; }   // notas del comienzo (tempo, autor…); «tempo: --bpm» vacío no se muestra
      if (cur && !cur.lines.length && !/DE NUEVO|REPETIR/i.test(l.text)) { cur.pre.push(l.i); l.block = cur.id; continue; }
      tgt.notes.push(l.i); l.block = tgt.id;
      if (cur && cur.lines.length && !dentro) cur = null;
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
