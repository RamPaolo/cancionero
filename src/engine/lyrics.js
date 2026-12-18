/* El oído de la LETRA: sigue la canción por las palabras que se cantan (a capela, con guitarra, piano o con todo el
   grupo). El reconocedor de voz (Vosk, sin internet, ver voz.js) está limitado a las palabras y renglones del
   cancionero, así que lo que entiende casi siempre es una palabra de alguna canción. Aquí se decide, como una persona
   que conoce las canciones, en qué canción y en qué palabra van:

   - Cada canción es la fila de sus palabras en el ORDEN en que se cantan (estrofas, coros, «(x2)» y «DE NUEVO …»).
   - Con cada palabra que llega se actualiza qué tan probable es estar en cada lugar de esa fila: lo normal es avanzar
     una palabra (o dos o tres, si el reconocedor se saltó alguna); con más tiempo sin palabras, más adelante; a veces
     se salta o se repite una parte (vuelve al comienzo de una estrofa o coro).
   - Una palabra rara («soldados», «redimidos») pesa mucho más que una común («de», «el», «Señor»).
   - También junta, para cada canción, cuánto mejor explica lo que se oye que «palabras al azar»: así reconoce qué
     canción están cantando aunque nadie la elija (y cuándo empezaron otra).
   No depende del tono ni del instrumento: sirve igual a capela. Funciona junto con el oído de los acordes (tracker.js). */
import { lineText, lineRepeat } from '../lib/song.js';

/* ---------- palabras ---------- */
/** forma «de sonido» de una palabra en castellano (lo que suena igual se escribe igual): b/v, s/z/c, ll/y, h muda… */
export function wordKey(w) {
  let s = String(w || '').toLowerCase().replace(/ñ/g, 'ny').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  if (!s) return '';
  s = s.replace(/(.)\1{2,}/g, '$1')                 // «saaaanto», «Dioooos»
    .replace(/ch/g, 'C').replace(/qu/g, 'k').replace(/gu([ei])/g, 'G$1').replace(/g([ei])/g, 'j$1').replace(/G/g, 'g')
    .replace(/c([eiy])/g, 's$1').replace(/c/g, 'k').replace(/z/g, 's').replace(/v/g, 'b').replace(/w/g, 'u')
    .replace(/ll/g, 'y').replace(/h/g, '').replace(/C/g, 'ch').replace(/x/g, 'ks').replace(/(.)\1+/g, '$1');
  return s || '';
}
/** palabras de un renglón tal como se cantan (sin «(x2)», sin «Mujeres:», con «Su…maq» junto) */
export function lyricWords(text) {
  const t = String(text || '')
    .replace(/\(\s*[xX]\s*\d+\s*\)/g, ' ').replace(/\b[xX]\s?\d\b/g, ' ')
    .replace(/^\s*(mujeres|hombres|todos|solista|coro)\s*:/i, ' ')
    .replace(/(\p{L})[.…]+(\p{L})/gu, '$1$2')            // «Su…maq» → «Sumaq»
    .replace(/[0-9]/g, ' ');
  return (t.match(/[\p{L}']+/gu) || []).map((w) => w.toLowerCase()).filter((w) => /\p{L}/u.test(w));
}
/** para el reconocedor: la palabra en minúsculas con tildes, sin elongaciones raras («saaaanto» → «santo») */
export function grammarWord(w) {
  return String(w || '').toLowerCase().replace(/(\p{L})\1{2,}/gu, '$1').replace(/[^\p{L}' ]/gu, '');
}
function editDist(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}
/** parecido entre lo reconocido y la palabra de la letra (0 a 1) */
export function wordSim(ka, kb) {
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  const L = Math.max(ka.length, kb.length);
  if (L <= 2) return 0;
  const s = 1 - editDist(ka, kb) / L;
  return s >= 0.66 ? s : 0;
}

/* ---------- la fila de palabras de una canción, en el orden en que se canta ---------- */
export function sungWords(model) {
  const out = [];
  const inst = [];                                   // comienzos de cada vez que se canta una parte
  model.order.forEach((bid, oi) => {
    const b = model.blocks[bid];
    if (!b) return;
    let group = [];
    const emit = (li, pass) => {
      const l = model.lines[li];
      const ws = lyricWords(lineText(l));
      ws.forEach((w, wi) => out.push({ w, k: wordKey(w), block: bid, line: li, oi, wi, nw: ws.length, pass }));
    };
    const start = out.length;
    for (const li of b.lines) {
      const l = model.lines[li];
      if (!l.segs || l.type === 'instr') continue;
      group.push(li);
      const rep = lineRepeat(l);
      if (rep > 1) { for (let r = 0; r < rep; r++) for (const g of group) emit(g, r); group = []; }
    }
    for (const g of group) emit(g, 0);
    if (out.length > start) inst.push({ start, end: out.length - 1, block: bid, oi });
  });
  out.forEach((x) => { x.k = x.k || wordKey(x.w); });
  return { words: out, inst };
}

/* palabras que el reconocedor no conoce («lléname», «alábale», «Ruah», palabras en quechua): se escriben con piezas
   que sí conoce y que suenan igual («llena me», «alaba le»); el seguidor las vuelve a juntar (joinWords) */
let vIx = null, vFor = null;
/** vocab: Set de palabras del reconocedor, de la más usada a la menos usada (así viene oido/palabras.txt) */
function vocabIndex(vocab) {
  if (vFor === vocab) return vIx;
  const m = new Map();
  let r = 0;
  for (const v of vocab) {
    r++;
    if (v.includes("'")) continue;
    const k = wordKey(v);
    // la más usada de las que suenan así; las piezas de una o dos letras, solo si son muy comunes («me», «le», «a»)
    if (k && !m.has(k) && (k.length > 2 || r <= 3000)) m.set(k, { v, c: 2 + Math.log10(r + 10) });
  }
  vIx = m; vFor = vocab;
  return m;
}
/** piezas conocidas y comunes que, juntas, suenan como la palabra (o null) */
export function splitWord(w, vocab) {
  const ix = vocabIndex(vocab);
  const k = wordKey(w), n = k.length;
  if (n < 3) return null;
  const best = new Array(n + 1).fill(null);
  best[0] = { p: [], c: 0 };
  for (let i = 1; i <= n; i++) {
    for (let j = Math.max(0, i - 16); j < i; j++) {
      if (!best[j] || best[j].p.length >= 4) continue;
      const sub = k.slice(j, i);
      if (sub.length < 2 && !/^[aeoy]$/.test(sub)) continue;
      const x = ix.get(sub);
      if (!x) continue;
      const c = best[j].c + x.c;
      if (!best[i] || c < best[i].c) best[i] = { p: best[j].p.concat(x.v), c };
    }
  }
  const r = best[n];
  return r && r.p.length >= 2 ? r.p : null;
}
/** gramática para el reconocedor: renglones (en orden de las palabras) y palabras sueltas, + «[unk]».
    Con la lista de palabras del reconocedor (vocab, un Set), las que no conoce van en piezas; join dice cómo juntarlas. */
export function grammarParts(models, vocab) {
  const lines = new Set(), words = new Set(), join = {}, memo = new Map();
  const conv = (w) => {
    if (!vocab || vocab.has(w)) return [w];
    if (!memo.has(w)) { const p = splitWord(w, vocab); memo.set(w, p); if (p) join[p.join(' ')] = w; }
    return memo.get(w) || [w];
  };
  for (const m of models) {
    for (const l of m.lines) {
      if (!l.segs || l.type === 'instr') continue;
      const ws = lyricWords(lineText(l)).map(grammarWord).filter(Boolean).flatMap(conv);
      if (!ws.length) continue;
      lines.add(ws.join(' '));
      for (const w of ws) words.add(w);
    }
  }
  return { grammar: [...words].sort().concat([...lines].sort(), ['[unk]']), join };
}
export function grammarFor(models, vocab) { return grammarParts(models, vocab).grammar; }

/* ---------- el seguidor ---------- */
const DEF = {
  lam: 0.72,          // qué tan seguido el reconocedor acierta la palabra que se canta
  rate: 1.9,          // palabras por segundo (se ajusta al grupo)
  jump: 0.035,        // saltar a otra parte (repetir el coro, saltarse una estrofa)
  lost: 0.004,        // perderse y aparecer en cualquier lado
  tauE: 25,           // segundos que «recuerda» la evidencia de cada canción
  margin: 4.5,        // cuánto tiene que ganar otra canción para cambiar
};
export class LyricFollower {
  /** library: [{id, model}], setlist: [ids], medleys: {id: siguienteId} */
  constructor({ library = [], setlist = [], medleys = {}, opts = {} } = {}) {
    this.o = { ...DEF, ...opts };
    this.songs = [];
    this.byId = new Map();
    const df = new Map();
    let tot = 0;
    for (const s of library) {
      if (!s.model) continue;
      const { words, inst } = sungWords(s.model);
      if (words.length < 3) continue;
      const S = { id: s.id, model: s.model, W: words, inst, N: words.length, b: new Float64Array(words.length), E: 0, tE: 0, hits: 0 };
      // dónde empieza: casi siempre al comienzo; a veces en el coro o en otra parte
      this.resetSong(S);
      this.songs.push(S); this.byId.set(s.id, S);
      for (const w of words) { df.set(w.k, (df.get(w.k) || 0) + 1); tot++; }
    }
    // qué tan común es cada palabra en todo el cancionero (para «palabras al azar»)
    this.pbg = (k) => ((df.get(k) || 0) + 0.5) / (tot + 0.5 * (df.size + 1));
    this.pOOV = 0.5 / (tot + 0.5 * (df.size + 1));
    this.setlist = setlist.slice(); this.medleys = medleys;
    this.cur = null; this.lastT = null; this.utt = { n: 0, text: '' };
    this.shown = null; this.events = 0; this.lastHit = -1e9; this.recent = [];
  }
  resetSong(S, toStart = false) {
    S.b.fill(0);
    if (!S.inst.length) return;
    S.b[S.inst[0].start] += toStart ? 0.85 : 0.6;
    const coro = S.inst.filter((x) => S.model.blocks[x.block] && S.model.blocks[x.block].kind === 'coro');
    if (coro.length) S.b[coro[0].start] += toStart ? 0.05 : 0.15;
    for (const x of S.inst) S.b[x.start] += 0.2 / S.inst.length;
    const rest = 1 - S.b.reduce((a, v) => a + v, 0);
    for (let i = 0; i < S.N; i++) S.b[i] += rest / S.N;
  }
  setSetlist(ids) { this.setlist = ids.slice(); }
  /** palabras que el reconocedor no conoce y se cantan con piezas que sí conoce («llena me» → «lléname») */
  setJoin(join) { this.join = join && Object.keys(join).length ? join : null; }
  joinWords(ws) {
    const J = this.join;
    if (!J || ws.length < 2) return ws;
    const out = [];
    for (let i = 0; i < ws.length; i++) {
      let hit = 0;
      for (let n = Math.min(4, ws.length - i); n >= 2 && !hit; n--) {
        const k = ws.slice(i, i + n).map((x) => (typeof x === 'string' ? x : x.w)).join(' ');
        if (J[k]) { const last = ws[i + n - 1]; out.push(typeof last === 'string' ? J[k] : { ...last, w: J[k] }); hit = n; }
      }
      if (hit) i += hit - 1; else out.push(ws[i]);
    }
    return out;
  }
  /** quien dirige eligió la canción */
  setCurrent(id, pos) {
    const S = this.byId.get(id);
    if (!S) return false;
    if (this.cur !== S) { this.cur = S; S.E = Math.max(S.E, 3); }
    if (pos) this.anchor(pos.block, pos.line, pos.oi); else if (!this.shown || this.shown.id !== id) this.resetSong(S, true);
    this.shown = null;
    return true;
  }
  /** «vamos aquí» (quien dirige tocó un renglón) */
  anchor(block, line, oi) {
    const S = this.cur;
    if (!S) return;
    let p = -1;
    for (let i = 0; i < S.N; i++) {
      const w = S.W[i];
      if (w.line === line && (oi == null || w.oi === oi) && w.wi === 0) { p = i; break; }
    }
    if (p < 0) for (let i = 0; i < S.N; i++) if (S.W[i].line === line && S.W[i].wi === 0) { p = i; break; }
    if (p < 0) return;
    S.b.fill(0.02 / S.N);
    S.b[p] += 0.98;
    this.shown = null;
  }
  /** acercar la creencia a un renglón que dicen los acordes (sin borrar lo que se sabía) */
  nudge(block, line, oi, w = 0.5) {
    const S = this.cur;
    if (!S) return;
    let p = -1;
    for (let i = 0; i < S.N; i++) { const x = S.W[i]; if (x.line === line && (oi == null || x.oi === oi) && x.wi === 0) { p = i; break; } }
    if (p < 0) return;
    for (let i = 0; i < S.N; i++) S.b[i] *= 1 - w;
    S.b[p] += w;
  }
  /* una palabra reconocida (t en segundos) */
  word(raw, t) {
    const k = wordKey(raw);
    if (!k || raw === '[unk]') return null;
    const dt = this.lastT == null ? 0.5 : Math.max(0, t - this.lastT);
    // después de una pausa larga, lo más probable es que empiece algo desde su comienzo (otra canción u otra vuelta):
    // las demás canciones vuelven a su inicio; si la actual ya había terminado, pierde la ventaja que juntó
    if (dt > (this.o.pauseReset ?? 3.5)) {
      for (const S of this.songs) if (S !== this.cur) this.resetSong(S, true);
      if (this.cur && this.atEnd(this.cur)) this.cur.E *= 0.35;
    }
    this.lastT = t;
    this.events++;
    const o = this.o;
    const pb = Math.max(this.pOOV, this.pbg(k));
    // cuántas palabras pudo avanzar desde la anterior
    const base = [0.06, 0.64, 0.15, 0.07, 0.035, 0.02];         // 0, 1, 2, 3, 4, 5 palabras
    let adv = base.slice();
    if (dt > 1.4) {
      const mu = 1 + o.rate * (dt - 0.6) * 0.75, sd = 0.8 + 0.35 * mu;
      const K = Math.min(80, Math.ceil(mu + 3 * sd));
      const g = new Array(K + 1).fill(0);
      let sg = 0;
      for (let q = 1; q <= K; q++) { g[q] = Math.exp(-0.5 * ((q - mu) / sd) ** 2); sg += g[q]; }
      adv = g.map((v, q) => 0.55 * (v / sg) + 0.45 * (base[q] || 0));
    }
    let best = null;
    for (const S of this.songs) {
      const N = S.N, b = S.b, nb = new Float64Array(N);
      // predicción: avanzar (lo normal), quedarse, retroceder una, saltar a otra parte o perderse
      for (let p = 0; p < N; p++) {
        const v = b[p];
        if (v < 1e-9) continue;
        for (let q = 0; q < adv.length; q++) { const to = p + q; if (to < N) nb[to] += v * adv[q]; else nb[N - 1] += v * adv[q] * 0.5; }
        if (p > 0) nb[p - 1] += v * 0.01;
      }
      let s0 = 0; for (let p = 0; p < N; p++) s0 += nb[p];
      const keep = 1 - o.jump - o.lost;
      for (let p = 0; p < N; p++) nb[p] = (nb[p] / (s0 || 1)) * keep + o.lost / N;
      const ji = o.jump / S.inst.length;
      for (const x of S.inst) nb[x.start] += ji;
      // corrección con la palabra: L = λ·parecido + (1-λ)·«al azar»
      let ev = 0;
      for (let p = 0; p < N; p++) {
        const m = wordSim(k, S.W[p].k);
        const L = o.lam * (m >= 1 ? 1 : m * m * m) + (1 - o.lam) * pb;
        nb[p] *= L; ev += nb[p];
      }
      for (let p = 0; p < N; p++) nb[p] /= ev || 1;
      S.b = nb;
      // evidencia de la canción: cuánto mejor que palabras al azar (con memoria de ~25 s)
      const lr = Math.log((ev || 1e-30) / pb);
      const gam = Math.exp(-dt / o.tauE);
      S.E = S.E * gam + Math.max(-1.2, Math.min(5, lr));
      S.tE = t;
      if (!best || S.E > best.E) best = S;
    }
    this.recent.push({ t, w: raw });
    if (this.recent.length > 12) this.recent.shift();
    // la palabra más probable de la canción actual después de esta palabra (para el ritmo y para adelantarse)
    const C = this.cur || best;
    if (C) {
      let bp = 0, bv = -1;
      for (let p = 0; p < C.N; p++) if (C.b[p] > bv) { bv = C.b[p]; bp = p; }
      if (!this.trk || this.trk.id !== C.id) this.trk = { id: C.id, h: [] };
      this.trk.h.push({ t, p: bp, v: bv });
      if (this.trk.h.length > 10) this.trk.h.shift();
    }
    return best;
  }
  /** ¿la canción va en su último renglón (o ya lo terminó)? */
  atEnd(S) {
    let bp = 0, bv = -1;
    for (let p = 0; p < S.N; p++) if (S.b[p] > bv) { bv = S.b[p]; bp = p; }
    const last = S.inst[S.inst.length - 1];
    return bp >= S.N - Math.max(3, Math.min(10, S.W[S.N - 1].nw + 1)) || (last && bp >= last.start && bp >= S.N - 12);
  }
  /** palabras por segundo del grupo (de las últimas palabras reconocidas que avanzan de a poco) */
  wordRate() {
    const h = this.trk ? this.trk.h : [];
    const r = [];
    for (let i = 1; i < h.length; i++) {
      const dp = h[i].p - h[i - 1].p, dt = h[i].t - h[i - 1].t;
      if (dp >= 1 && dp <= 4 && dt > 0.12 && dt < 3) r.push(dp / dt);
    }
    if (r.length < 3) return this.o.rate;
    r.sort((a, b) => a - b);
    return Math.max(1.1, Math.min(3.8, r[r.length >> 1]));
  }
  /** resultado parcial del reconocedor (el texto que va entendiendo de la frase actual) */
  partial(text, t) {
    const ws = this.joinWords(String(text || '').trim().split(/\s+/).filter(Boolean));
    // cada palabra nueva se cuenta apenas aparece (la última también: así no se atrasa); si el reconocedor corrige la
    // última que ya se contó, se cuenta la corregida
    const fed = this.utt.fed || (this.utt.fed = []);
    const n0 = this.utt.n;
    if (this.o.lastToo === true) {
      if (n0 > 0 && ws.length >= n0 && ws[n0 - 1] !== fed[n0 - 1]) { this.word(ws[n0 - 1], t - 0.1); fed[n0 - 1] = ws[n0 - 1]; }
      for (let i = n0; i < ws.length; i++) { this.word(ws[i], t - 0.18 * (ws.length - 1 - i)); fed[i] = ws[i]; }
      this.utt.n = Math.max(n0, ws.length);
    } else {
      // todas menos la última; la última también si ya no cambió en un rato (lastHold segundos)
      let stable = ws.length - 1;
      const lw = ws[ws.length - 1];
      if (lw && this.utt.lw === lw && this.utt.lwN === ws.length && t - this.utt.lwT >= (this.o.lastHold ?? 9)) stable = ws.length;
      if (lw !== this.utt.lw || ws.length !== this.utt.lwN) { this.utt.lw = lw; this.utt.lwN = ws.length; this.utt.lwT = t; }
      for (let i = n0; i < stable; i++) { this.word(ws[i], t - 0.25 * (stable - 1 - i)); fed[i] = ws[i]; }
      this.utt.n = Math.max(n0, stable);
    }
    return this.decide(t);
  }
  /** resultado final de una frase: las palabras con sus tiempos */
  result(words, t) {
    const ws = this.joinWords((words || []).map((x) => (typeof x === 'string' ? { w: x, e: t } : { w: x.w || x.word, e: x.e != null ? x.e : x.end })));
    const fed = this.utt.fed || [];
    for (let i = this.utt.n; i < ws.length; i++) this.word(ws[i].w, ws[i].e != null ? ws[i].e : t);
    // si la frase final corrigió la última palabra contada, se cuenta la corregida
    if (this.utt.n > 0 && ws[this.utt.n - 1] && fed[this.utt.n - 1] && ws[this.utt.n - 1].w !== fed[this.utt.n - 1]) this.word(ws[this.utt.n - 1].w, t);
    this.utt = { n: 0, fed: [] };
    return this.decide(t);
  }
  /** prioridad de cada canción (la actual, la que sigue en el repertorio o el popurrí) */
  prior(S) {
    let p = 0;
    if (S === this.cur) p += 2.5;
    const i = this.setlist.indexOf(S.id), ci = this.cur ? this.setlist.indexOf(this.cur.id) : -1;
    if (i >= 0) p += 1;
    if (i >= 0 && ci >= 0 && i === ci + 1) p += 1.5;
    if (this.cur && this.medleys[this.cur.id] === S.id) p += 1.5;
    return p;
  }
  /** dónde va: la canción y la palabra más probables, y qué tan seguro está */
  decide(t) {
    if (!this.songs.length) return null;
    let best = null, bs = -1e9, second = -1e9;
    for (const S of this.songs) {
      // la evidencia se desvanece con el tiempo sin palabras
      const E = S.E * Math.exp(-Math.max(0, t - S.tE) / this.o.tauE);
      const v = E + this.prior(S);
      if (v > bs) { second = bs; bs = v; best = S; } else if (v > second) second = v;
    }
    const out = { t, song: null, pos: null, conf: 0, switchTo: null, lead: bs - second };
    // ¿otra canción? tiene que ganarle claro a la actual
    if (best && best !== this.cur) {
      const curV = this.cur ? this.cur.E + this.prior(this.cur) : -1e9;
      if ((!this.cur && best.E > 5 && bs - second > 2.5) || (this.cur && bs - curV > this.o.margin && best.E > 6)) {
        out.switchTo = best.id;
        this.cur = best; this.shown = null;
      }
    }
    const S = this.cur;
    if (!S) return out;
    // la palabra más probable y lo seguro que está de ese renglón (sumando las palabras del renglón)
    let bp = 0, bv = -1;
    for (let p = 0; p < S.N; p++) if (S.b[p] > bv) { bv = S.b[p]; bp = p; }
    const w = S.W[bp];
    let lineP = 0;
    for (let p = 0; p < S.N; p++) { const x = S.W[p]; if (x.line === w.line && x.oi === w.oi && x.pass === w.pass) lineP += S.b[p]; }
    out.song = S.id;
    out.fit = +S.E.toFixed(1);
    out.pos = { block: w.block, line: w.line, oi: w.oi, wi: w.wi, nw: w.nw, pass: w.pass, p: bp };
    out.conf = +lineP.toFixed(2);
    // como una persona: avanzar es fácil; volver atrás o saltar lejos necesita más seguridad
    // entre palabra y palabra se sigue al ritmo del grupo (como quien lee mientras canta): se adelanta lo que se
    // cantó desde la última palabra reconocida, hasta el comienzo del renglón que sigue
    let pp = bp;
    const h = this.trk && this.trk.id === S.id ? this.trk.h : null;
    if (h && h.length && this.o.predict !== false) {
      const last = h[h.length - 1];
      const el = t - (last.t - (this.o.lat ?? 0.35));
      const ahead = Math.floor(Math.max(0, el * this.wordRate() - 0.6));
      if (ahead > 0 && last.p === bp) {
        let lim = bp;
        while (lim + 1 < S.N && S.W[lim + 1].line === w.line && S.W[lim + 1].oi === w.oi && S.W[lim + 1].pass === w.pass) lim++;
        lim = Math.min(S.N - 1, lim + 1);                    // como mucho, la primera palabra del renglón que sigue
        pp = Math.min(lim, bp + ahead);
      }
    }
    const sh = this.shown && this.shown.id === S.id ? this.shown : null;
    // la pantalla no tiembla: avanzar es fácil; volver atrás (o saltar lejos) necesita una palabra nueva que lo
    // confirme con bastante seguridad
    const fresh = h && h.length && t - h[h.length - 1].t < 0.35;
    let ok = !sh || (pp >= sh.p && pp - sh.p < 40);
    if (!ok && sh) {
      const sameLine = S.W[pp].line === sh.line && S.W[pp].oi === S.W[sh.p].oi && S.W[pp].pass === S.W[sh.p].pass;
      if (sameLine) ok = false;                                  // dentro del mismo renglón no se retrocede
      else ok = fresh && lineP > (this.o.backP ?? 0.8);
    }
    if (ok) this.shown = { id: S.id, p: pp, line: S.W[pp].line, oi: S.W[pp].oi, at: t };
    const Sh = this.shown;
    const ws = S.W[Sh.p];
    out.shown = { block: ws.block, line: ws.line, oi: ws.oi, wi: ws.wi, nw: ws.nw, pass: ws.pass };
    return out;
  }
  /** para quien mira: las 3 mejores canciones y su evidencia */
  ranking(t) {
    return this.songs.map((S) => ({ id: S.id, E: +(S.E * Math.exp(-Math.max(0, t - S.tE) / this.o.tauE)).toFixed(1) })).sort((a, b) => b.E - a.E).slice(0, 3);
  }
}
