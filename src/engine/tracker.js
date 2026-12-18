/* El seguidor: escucha lo que suena (acordes por micrófono o por cable MIDI) y decide, como lo haría una persona,
   en qué canción y en qué parte va el grupo. Funciona con el orden escrito, pero acepta que repitan, se salten o
   cambien el orden de las partes, que cambien de canción o la toquen en otro tono.

   Cómo piensa (en simple): cada canción es un camino de acordes por sus partes. Con lo que oye cada 50 ms calcula
   qué tan probable es estar en cada punto de ese camino (y en cada canción candidata). Se queda con lo más probable,
   pero solo cambia de canción cuando está seguro. Si hay silencio o gente hablando, espera sin avanzar. */
import { chordOf, chordPcs, chordIntervals, mod12, simpleQual } from '../lib/music.js';
import { lineText, lineRepeat } from '../lib/song.js';

const DT = 0.05;                 // segundos por cuadro
const K = 3;                     // sub-pasos por acorde (duración más realista que «en cualquier momento»)
const VOWELS = /[aeiouáéíóúüAEIOUÁÉÍÓÚÜ]+/g;
const sylCount = (t) => ((t || '').match(VOWELS) || []).length;

/* ---------- diccionario de acordes (compartido por todas las canciones) ---------- */
export class ChordDict {
  constructor() { this.keys = new Map(); this.list = []; }
  id(root, pcs, bass) {
    const k = root + ':' + pcs.slice().sort((a, b) => a - b).join(',') + '/' + bass;
    let i = this.keys.get(k);
    if (i == null) {
      i = this.list.length; this.keys.set(k, i);
      const w = new Float32Array(12), inC = new Uint8Array(12);
      for (const p of pcs) {
        const iv = mod12(p - root);
        w[p] = iv === 0 ? 1.25 : (iv === 3 || iv === 4) ? 1.0 : iv === 7 ? 0.55 : (iv === 10 || iv === 11) ? 0.75 : 0.5;
        inC[p] = 1;
      }
      let sw = 0; for (let p = 0; p < 12; p++) sw += w[p];
      this.list.push({ root, pcs, bass, w, inC, sw, triad: root * 2 + (pcs.includes(mod12(root + 3)) && !pcs.includes(mod12(root + 4)) ? 1 : 0) });
    }
    return i;
  }
  fromTok(tok, tr) {
    const c = chordOf(tok);
    if (!c) return -1;
    const root = mod12(c.root + tr);
    const pcs = chordPcs({ ...c, bass: null }).map((p) => mod12(p + tr));
    const bass = c.bass != null ? mod12(c.bass + tr) : root;
    return this.id(root, pcs, bass);
  }
  /** puntaje de cada acorde con lo que suena: todas sus notas presentes, poco de afuera, y el bajo */
  scores(obs, out) {
    const P = obs.pcs, n = this.list.length;
    if (!out || out.length < n) out = new Float32Array(Math.max(n, 32));
    const bc = obs.bassConf || 0;
    for (let i = 0; i < n; i++) {
      const c = this.list[i];
      let cov = 0, outv = 0, out2 = 0;
      for (let p = 0; p < 12; p++) {
        const v = P[p];
        if (c.inC[p]) cov += c.w[p] * Math.min(1, v / 0.6);
        else if (v > 0.3) { const e = (v - 0.3) / 0.7; if (e > outv) { out2 = outv; outv = e; } else if (e > out2) out2 = e; }
      }
      cov /= c.sw;
      let s = cov * 1.6 - 0.55 * outv - 0.25 * out2;
      if (obs.bass >= 0 && bc > 0) s += bc * (obs.bass === c.bass ? 0.45 : c.inC[obs.bass] ? 0.1 : -0.35);
      out[i] = s;
    }
    return out;
  }
}

/* ---------- el camino de una canción ---------- */
// acordes de una parte (bloque), con las repeticiones «(x2)» como vueltas atrás
function blockEvents(model, bid) {
  const { lines, blocks } = model;
  const b = blocks[bid];
  const ev = [];
  let groupStart = 0;
  b.lines.forEach((li, k) => {
    const l = lines[li];
    if (!l.segs) return;
    const isInstr = l.type === 'instr';
    const rep = isInstr ? 1 : lineRepeat(l);
    let any = false;
    l.segs.forEach((sg, si) => {
      if (sg.c == null || !chordOf(sg.c)) { if (ev.length) ev[ev.length - 1].syl += sylCount(sg.t); return; }
      any = true;
      ev.push({ tok: sg.c, block: bid, line: li, seg: si, syl: isInstr ? 3 : sylCount(sg.t), lineK: k, opt: /^\(/.test(sg.c) || /\)$/.test(sg.c) });
    });
    if (!any && ev.length) ev[ev.length - 1].syl += sylCount(lineText(l));
    if (rep > 1 && ev.length) {
      const first = ev.findIndex((e) => e.lineK >= groupStart);
      if (first >= 0) { ev[ev.length - 1].loopTo = first; ev[ev.length - 1].loopN = rep - 1; }
      groupStart = k + 1;
    }
  });
  return ev;
}

/* El camino sigue el ORDEN en que se canta (estrofa 1 → coro → estrofa 2 → coro…): así sabe qué estrofa toca aunque
   tengan los mismos acordes. Al terminar cada parte puede seguir el orden, repetir, saltarse una o volver a otra. */
export function buildGraph(model, tr, dict) {
  const per = new Map();
  for (const b of new Set(model.order)) if (model.blocks[b] && model.blocks[b].lines.length) per.set(b, blockEvents(model, b));
  const inst = [], instOI = [];                // cada vez que se canta una parte con acordes (y su lugar en el orden)
  model.order.forEach((b, oi) => { if (per.has(b) && per.get(b).length) { inst.push(b); instOI.push(oi); } });
  if (!inst.length) return null;
  const ev = [], st = [];
  const firstOf = [], lastOf = [];
  inst.forEach((bid, k) => {
    const base = ev.length;
    const bev = per.get(bid);
    bev.forEach((e) => ev.push({ ...e, inst: k, loopTo: e.loopTo != null ? base + e.loopTo : undefined }));
    firstOf[k] = st.length;
    for (let i = base; i < ev.length; i++) {
      const e = ev[i];
      const cid = dict.fromTok(e.tok, tr);
      const last = st[st.length - 1];
      if (last && last.cid === cid && last.inst === k && ev[i - 1].loopTo == null) { last.events.push(i); last.syl += e.syl; }
      else st.push({ cid, block: bid, inst: k, events: [i], syl: e.syl, opt: e.opt });
      e.state = st.length - 1;
    }
    lastOf[k] = st.length - 1;
  });
  const n = st.length, NI = inst.length;
  const isCoro = (k) => model.blocks[inst[k]].kind === 'coro';
  const coroInst = inst.map((b, k) => k).filter(isCoro);
  const exits = st.map(() => []);
  for (let j = 0; j < n; j++) {
    const sj = st[j];
    const lastEv = ev[sj.events[sj.events.length - 1]];
    const add = (to, p) => { const e = exits[j].find((x) => x[0] === to); if (e) e[1] += p; else exits[j].push([to, p]); };
    let mass = 1;
    if (lastEv.loopTo != null) { add(ev[lastEv.loopTo].state, 0.42); mass = 0.58; }
    const k = sj.inst;
    if (lastOf[k] !== j) {
      add(j + 1, mass * 0.96);
      add(j + 2 < n && st[j + 2].inst === k ? j + 2 : j + 1, mass * 0.04);
      continue;
    }
    // fin de una parte
    if (k + 1 < NI) {
      add(firstOf[k + 1], mass * 0.74);                        // lo que sigue en el orden
      add(firstOf[k], mass * 0.08);                            // repetir esta parte
      if (k + 2 < NI) add(firstOf[k + 2], mass * 0.07);        // se saltaron una parte
      else add(n, mass * 0.07);
      for (const c of coroInst) add(firstOf[c], mass * 0.05 / Math.max(1, coroInst.length));
      for (let q = 0; q < NI; q++) add(firstOf[q], mass * 0.03 / NI);
      add(n, mass * 0.03);
    } else {                                                   // última parte: terminar, repetirla o volver al coro
      add(n, mass * 0.55);
      add(firstOf[k], mass * 0.2);
      if (coroInst.length) add(firstOf[coroInst[coroInst.length - 1]], mass * 0.15); else add(firstOf[0], mass * 0.15);
      for (let q = 0; q < NI; q++) add(firstOf[q], mass * 0.1 / NI);
    }
    let t = 0; for (const x of exits[j]) t += x[1];
    for (const x of exits[j]) x[1] /= t;
  }
  // arranque: la primera parte (o el coro: a veces se empieza por ahí)
  const start = new Float32Array(n + 1);
  start[firstOf[0]] += 0.65;
  if (coroInst.length) start[firstOf[coroInst[0]]] += 0.15;
  for (let q = 0; q < NI; q++) start[firstOf[q]] += 0.2 / NI;
  const bag = new Float32Array(24);
  st.forEach((x) => { bag[dict.list[x.cid].triad] += Math.max(1, x.syl); });
  let bs = 0; for (let i = 0; i < 24; i++) bs += bag[i];
  for (let i = 0; i < 24; i++) bag[i] /= bs || 1;
  return { st, ev, exits, start, n, NI, inst, instOI, firstOf, lastOf, bag, order: inst };
}

/* ---------- una hipótesis: «es esta canción, en este tono» ---------- */
class Hyp {
  constructor(id, tr, g, spsyl) {
    this.id = id; this.tr = tr; this.g = g; this.E = 0; this.age = 0; this.spsyl = spsyl;
    const N = (g.n) * K + 1;                     // + FIN
    this.a = new Float64Array(N); this.b = new Float64Array(N);
    this.reset(g.start);
    this.enter = new Float64Array(g.n);          // cuándo se entró a cada acorde (para el tempo)
    this.best = -1; this.bestSince = 0;
  }
  reset(dist) {
    this.a.fill(0);
    const n = this.g.n;
    for (let j = 0; j <= n; j++) if (dist[j]) this.a[j === n ? n * K : j * K] = dist[j];
    let s = 0; for (let i = 0; i < this.a.length; i++) s += this.a[i];
    if (s > 0) for (let i = 0; i < this.a.length; i++) this.a[i] /= s;
  }
  anchor(j) { const d = new Float32Array(this.g.n + 1); d[j] = 1; this.reset(d); this.E = Math.max(this.E, 0); }
  /** un cuadro: predice (avanza el tiempo) y corrige con lo que suena. Devuelve log(evidencia) */
  step(L, endL, frozen) {
    const { st, exits, n } = this.g, a = this.a, b = this.b;
    if (frozen) return 0;
    b.fill(0);
    for (let j = 0; j < n; j++) {
      const dur = Math.max(0.45, st[j].syl * this.spsyl + (st[j].opt ? 0.2 : 0.35));
      const q = Math.min(0.6, K * DT / dur);
      for (let k = 0; k < K; k++) {
        const v = a[j * K + k];
        if (v < 1e-12) continue;
        b[j * K + k] += v * (1 - q);
        if (k < K - 1) b[j * K + k + 1] += v * q;
        else for (const [to, p] of exits[j]) b[to === n ? n * K : to * K] += v * q * p;
      }
    }
    b[n * K] += a[n * K];
    // re-entrada suave (por si se perdió: puede reaparecer en cualquier comienzo de parte)
    const eps = 0.0015, start = this.g.start;
    for (let j = 0; j <= n; j++) if (start[j]) { const i = j === n ? n * K : j * K; b[i] = b[i] * (1 - eps) + eps * start[j]; }
    let c = 0;
    for (let j = 0; j < n; j++) {
      const l = L[st[j].cid];
      for (let k = 0; k < K; k++) { const i = j * K + k; const v = b[i] * l; a[i] = v; c += v; }
    }
    a[n * K] = b[n * K] * endL; c += a[n * K];
    if (!(c > 0)) { this.reset(this.g.start); return -30; }
    for (let i = 0; i < a.length; i++) a[i] /= c;
    this.age++;
    return Math.log(c);
  }
  /** estado más probable y su probabilidad (sumando sus sub-pasos) */
  map() {
    const { n } = this.g;
    let bj = -1, bv = -1;
    for (let j = 0; j < n; j++) { const v = this.a[j * K] + this.a[j * K + 1] + this.a[j * K + 2]; if (v > bv) { bv = v; bj = j; } }
    const end = this.a[n * K];
    if (end > bv) return { j: n, p: end, end: true };
    let sub = 0; const s3 = bv || 1;
    sub = (this.a[bj * K + 1] + 2 * this.a[bj * K + 2]) / (2 * s3);       // 0 = recién empieza, 1 = por terminar
    return { j: bj, p: bv, sub };
  }
  instMass(k) {
    const { firstOf, lastOf } = this.g; let s = 0;
    for (let j = firstOf[k]; j <= lastOf[k]; j++) s += this.a[j * K] + this.a[j * K + 1] + this.a[j * K + 2];
    return s;
  }
}

/* ---------- el seguidor completo ---------- */
export class SongTracker {
  /** library: [{id, model, section}], setlist: [ids] */
  constructor({ library = [], setlist = [], medleys = {}, opts = {} } = {}) {
    this.dict = new ChordDict();
    this.lib = new Map();
    this.graphs = new Map();                 // id|tr → grafo
    this.opts = { beta: 6, margin: 4, hold: 1.5, tau: 14, maxHyp: 14, autoSwitch: true, evScale: 1, floor: -6, bgStay: 0.97, clampD: 2.5, ...opts };
    this.hyps = [];
    this.cur = null;                         // hipótesis actual
    this.locked = false;
    this.spsyl = 0.3;                        // segundos por sílaba (se ajusta al grupo)
    this.t = 0; this.silence = 0; this.frames = 0;
    this.bagObs = new Float32Array(24);
    this.bgA = null; this.bgE = 0;
    this.lastOut = null; this.pending = null; this.shown = null; this.amb = null;
    this.medleys = medleys;
    for (const s of library) this.lib.set(s.id, s);
    this.setlist = setlist.slice();
    for (const p of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {          // acordes básicos (para el modelo «cualquier cosa»)
      this.dict.id(p, [p, mod12(p + 4), mod12(p + 7)], p);
      this.dict.id(p, [p, mod12(p + 3), mod12(p + 7)], p);
    }
    this.L = new Float32Array(64); this.S = null;
  }
  graph(id, tr) {
    const k = id + '|' + tr;
    if (!this.graphs.has(k)) {
      const s = this.lib.get(id);
      this.graphs.set(k, s && s.model && s.model.hasChords ? buildGraph(s.model, tr, this.dict) : null);
    }
    return this.graphs.get(k);
  }
  hyp(id, tr, create = true) {
    let h = this.hyps.find((x) => x.id === id && x.tr === tr);
    if (!h && create) {
      const g = this.graph(id, tr);
      if (!g) return null;
      h = new Hyp(id, tr, g, this.spsyl);
      h.E = 0;                                   // empieza «neutral»: tan buena como cualquier acorde al azar
      this.hyps.push(h);
    }
    return h;
  }
  setSetlist(ids) { this.setlist = ids.slice(); }
  /** quien dirige eligió la canción (y el tono) */
  setCurrent(id, tr = 0, pos) {
    const h = this.hyp(id, mod12(tr) > 6 ? mod12(tr) - 12 : mod12(tr));
    if (!h) { this.cur = null; return false; }
    this.cur = h;
    h.E = Math.max(h.E, 3);
    for (const x of this.hyps) if (x !== h) x.E = Math.min(x.E, 0);
    if (pos) this.anchor(pos.block, pos.line); else h.reset(h.g.start);
    this.pending = null; this.shown = null;
    return true;
  }
  /** quien dirige tocó un renglón: «vamos aquí» */
  anchor(block, line) {
    const h = this.cur;
    if (!h) return;
    const g = h.g;
    // la vez de esa parte que viene desde donde estamos (si no hay, la última)
    const curInst = this.shown ? this.shown.inst : -1;
    const ks = g.inst.map((b, k) => k).filter((k) => g.inst[k] === block);
    if (!ks.length) return;
    const k = ks.find((q) => q >= curInst) ?? ks[ks.length - 1];
    let j = g.firstOf[k];
    for (let i = 0; i < g.ev.length; i++) { const e = g.ev[i]; if (e.inst === k && (line == null || e.line >= line)) { j = e.state; break; } }
    h.anchor(j); this.shown = null;
  }
  lock(v) { this.locked = !!v; }
  candidates() {
    // vecinos del repertorio y del popurrí, más las que «suenan parecido» (reparto de acordes)
    const want = new Map();
    const curId = this.cur && this.cur.id;
    const idx = curId ? this.setlist.indexOf(curId) : -1;
    const add = (id, tr, w) => { if (id && this.lib.has(id)) { const k = id + '|' + tr; want.set(k, Math.max(want.get(k) || 0, w)); } };
    if (idx >= 0) { add(this.setlist[idx + 1], 0, 3); add(this.setlist[idx - 1], 0, 1); add(this.setlist[idx + 2], 0, 1); }
    else for (const id of this.setlist.slice(0, 4)) add(id, 0, 2);
    // las del repertorio también en tonos cercanos (a veces se toca más alto o más bajo)
    for (const id of this.setlist.slice(0, 14)) for (const d of [-2, -1, 1, 2]) add(id, d, 0.3);
    if (curId && this.medleys[curId]) add(this.medleys[curId], 0, 3);
    if (this.cur) for (const d of [-2, -1, 1, 2]) add(curId, this.cur.tr + d, 0.4);
    // parecido por acordes (todas las canciones en otros tonos)
    let tot = 0; for (let i = 0; i < 24; i++) tot += this.bagObs[i];
    if (tot > 30) {
      const obs = Array.from(this.bagObs, (v) => v / tot);
      const sims = [];
      for (const [id] of this.lib) {
        const g0 = this.graph(id, 0);
        if (!g0) continue;
        for (let tr = -5; tr <= 6; tr++) {
          if (tr === 0) continue;
          let sim = 0;
          for (let i = 0; i < 24; i++) { const src = g0.bag[i]; if (!src) continue; const root = i >> 1, mn = i & 1; const ti = mod12(root + tr) * 2 + mn; sim += Math.min(src, obs[ti]); }
          if (this.setlist.includes(id)) sim += 0.08;
          if (tr === 0) sim += 0.03;
          sims.push([id, tr, sim]);
        }
      }
      sims.sort((a, b) => b[2] - a[2]);
      for (const [id, tr, sim] of sims.slice(0, 4)) if (sim > 0.5) add(id, tr, sim);
    }
    return want;
  }
  /** un cuadro de lo que suena: {pcs[12], bass, bassConf, loud, tonal} */
  push(obs) {
    this.frames++; this.t += DT;
    const quiet = !obs.loud || !obs.tonal;
    // vuelve la música después de una pausa: lo más probable es que empiece una canción (desde su comienzo).
    // Las demás canciones se ponen en su inicio, sin el «en contra» que juntaron con la canción anterior.
    if (!quiet && this.silence >= 1.5 && this.allMade) {
      for (const h of this.hyps) if (h !== this.cur) { h.reset(h.g.start); if (h.E < 0) h.E *= 0.5; }
      this.resumedAt = this.t;
    }
    this.silence = quiet ? this.silence + DT : 0;
    if (!this.allMade) {                      // todas las canciones en su tono escrito están siempre en juego
      for (const [id] of this.lib) this.hyp(id, 0);
      this.allMade = true;
    }
    // puntajes y probabilidades de cada acorde
    this.S = this.dict.scores(obs, this.S);
    const n = this.dict.list.length;
    if (this.L.length < n) this.L = new Float32Array(n * 2);
    let mx = -1e9; for (let i = 0; i < n; i++) if (this.S[i] > mx) mx = this.S[i];
    const beta = this.opts.beta * (obs.src === 'midi' ? 1.4 : 1);
    for (let i = 0; i < n; i++) this.L[i] = Math.exp(beta * (this.S[i] - mx));
    const endL = Math.exp(beta * (0.35 - Math.max(0.35, mx)));
    // lo que se oyó en los últimos segundos (para encontrar canciones parecidas en otros tonos)
    const g = Math.exp(-DT / 10);
    for (let i = 0; i < 24; i++) this.bagObs[i] *= g;
    if (!quiet) {
      let bi = 0, bv = -1e9;
      for (let i = 0; i < 24; i++) { const v = this.S[i]; if (v > bv) { bv = v; bi = i; } }      // los 24 primeros: mayores y menores básicos
      if (bv > 0.7) this.bagObs[this.dict.list[bi].triad] += 1;
    }
    // vara de medir: «cualquier acorde al azar» (si una canción no explica lo que suena mejor que esto, no es)
    let lb = 0;
    if (!quiet) {
      if (!this.bgA || this.bgA.length !== n) { this.bgA = new Float64Array(n).fill(1 / n); }
      let c = 0; const stay = this.opts.bgStay, sw = (1 - stay) / n;
      for (let i = 0; i < n; i++) { const v = (this.bgA[i] * stay + sw) * this.L[i]; this.bgA[i] = v; c += v; }
      for (let i = 0; i < n; i++) this.bgA[i] /= c || 1;
      lb = Math.log(c || 1e-30);
    }
    // candidatas en otros tonos (cada segundo)
    if (this.frames % 20 === 1) {
      const want = this.candidates();
      for (const [k] of want) { const [id, trs] = k.split('|'); this.hyp(id, +trs); }
      this.want = want;
      // se quitan las de otro tono que ya no aportan
      this.hyps = this.hyps.filter((h) => h.tr === 0 || h === this.cur || want.has(h.id + '|' + h.tr) || h.E > -4);
    }
    const gam = Math.exp(-DT / this.opts.tau), sc = this.opts.evScale, floor = this.opts.floor;
    for (const h of this.hyps) {
      h.spsyl = this.spsyl;
      const le = h.step(this.L, endL, quiet);
      if (!quiet) {
        // ventaja sobre «al azar», con tope por cuadro (una canción que no suena ahora puede empezar en cualquier momento)
        const d = Math.max(-this.opts.clampD, Math.min(this.opts.clampD, le - lb));
        h.E = Math.max(floor, h.E * gam + sc * d);
      }
    }
    return this.decide(quiet);
  }
  prior(h) {
    let p = 0;
    if (h === this.cur) p += 2;                                   // la actual tiene ventaja: no se cambia por un ratito
    const i = this.setlist.indexOf(h.id);
    if (i >= 0) p += 1.2;
    const ci = this.cur ? this.setlist.indexOf(this.cur.id) : -1;
    if (i >= 0 && ci >= 0 && i === ci + 1) p += this.ended ? 3 : 1.5;   // la que sigue en el repertorio (más si la actual ya terminó)
    if (!this.cur && i === 0) p += 1;
    if (this.cur && this.medleys[this.cur.id] === h.id) p += 1.5;  // la que sigue en el popurrí
    if (h.tr !== 0 && !(this.cur && this.cur.id === h.id && this.cur.tr === h.tr)) p -= 2.5;
    return p;
  }
  decide(quiet) {
    const cur = this.cur;
    let best = null, bestS = -1e9, second = -1e9;
    const score = new Map();
    for (const h of this.hyps) {
      const v = h.E + this.prior(h);
      score.set(h, v);
      if (v > bestS) { if (!best || best.id !== h.id) second = bestS; bestS = v; best = h; }
      else if (v > second && (!best || h.id !== best.id)) second = v;
    }
    // la mejor de las otras (ni la elegida ni la que suena ahora)
    let other = -1e9;
    for (const h of this.hyps) if (h !== best && (!best || h.id !== best.id) && (!cur || h.id !== cur.id)) other = Math.max(other, score.get(h));
    const out = { t: this.t, quiet, silence: this.silence, song: null, pos: null, conf: 0, suggest: null, status: 'searching', cands: [] };
    out.cands = this.hyps.slice().sort((a, b) => b.E - a.E).slice(0, 4).map((h) => ({ id: h.id, tr: h.tr, fit: +h.E.toFixed(1) }));
    // ¿cambio de canción?
    if (best && best !== cur && !quiet) {
      // sin canción todavía: tiene que ganarle claramente a la segunda (si no, se espera; mejor nada que la equivocada)
      let lead = cur ? bestS - (cur.E + this.prior(cur)) : Math.min(bestS - second, bestS) * 1.6;
      // si la que sonaba ya terminó, la nueva también tiene que ganarle claro a las demás parecidas
      // (como una persona: espera a oír algo que distinga la canción antes de cambiar la pantalla de todos)
      const plausible = lead > this.opts.margin;
      if (cur && (this.ended || cur.E < 1) && !this.setlist.includes(best.id) && this.medleys[cur.id] !== best.id) lead = Math.min(lead, (bestS - other) * 1.6);
      // hay música que encaja, pero con dos o tres canciones parecidas: se le pregunta a quien dirige (un toque)
      if (plausible && lead <= this.opts.margin && best.E > 4) {
        if (!this.amb) this.amb = this.t;
        if (this.t - this.amb > 2.5) {
          const seen = new Set(), opts = [];
          for (const h of this.hyps.slice().sort((a, b) => score.get(b) - score.get(a))) {
            if ((cur && h.id === cur.id) || seen.has(h.id) || h.E < 2) continue;
            seen.add(h.id); opts.push({ id: h.id, tr: h.tr });
            if (opts.length === 3) break;
          }
          if (opts.length >= 2) out.options = opts;
        }
      } else this.amb = null;
      const strong = best.E >= (this.setlist.includes(best.id) ? 4 : 6);
      if (lead > this.opts.margin && best.E > (cur ? 2.5 : 5)) {
        if (!this.pending || this.pending.h !== best) this.pending = { h: best, since: this.t };
        const held = this.t - this.pending.since;
        if (held >= this.opts.hold) {
          if (!cur || (!this.locked && this.opts.autoSwitch && strong)) { this.cur = best; this.pending = null; this.shown = null; this.ended = false; }
          else out.suggest = { id: best.id, tr: best.tr, fit: +best.E.toFixed(1), sameSong: !!(cur && cur.id === best.id) };
        }
      } else if (this.pending && (this.pending.h !== best || lead < 1)) this.pending = null;
    } else this.amb = null;
    const h = this.cur;
    if (!h) return out;
    out.song = { id: h.id, tr: h.tr };
    out.fit = +h.E.toFixed(1);
    if (quiet) { if (this.silence > 2.5) this.ended = true; out.status = this.silence > 6 ? 'pause' : 'waiting'; out.pos = this.shown; out.conf = this.shown ? this.shown.conf : 0; return out; }
    const m = h.map();
    if (m.end) { this.ended = true; out.status = 'end'; out.pos = this.shown; out.conf = m.p; return out; }
    if (h.E > 3) this.ended = false;
    const g = h.g, cs = g.st[m.j];
    const bm = h.instMass(cs.inst);
    const conf = +Math.max(m.p, bm * 0.8).toFixed(2);
    const sh = this.shown && this.shown.h === h ? this.shown : null;
    const held = h.bestCand && h.bestCand.j === m.j ? this.t - h.bestSince : 0;
    // cuánto tiempo seguido lo más probable está adelante / atrás de lo que se muestra, o en otra parte
    const where = !sh ? 0 : cs.inst !== sh.inst ? 3 : m.j > sh.j ? 1 : m.j < sh.j ? 2 : 0;
    if (where !== h.wWhere || (where === 3 && cs.inst !== h.wInst)) { h.wWhere = where; h.wInst = cs.inst; h.wSince = this.t; }
    const wHeld = this.t - h.wSince;
    // Como una persona: la pantalla no tiembla. Avanza al acorde siguiente apenas se oye; saltar más lejos, volver
    // atrás o cambiar de parte fuera de orden necesita más seguridad y un ratito sostenido.
    let accept = !sh || sh.j === m.j;
    if (!accept) {
      if (where === 1) {
        accept = m.j === sh.j + 1 ? (m.p > 0.35 || held > 0.15) : ((m.p > 0.45 && wHeld > 0.35) || wHeld > 0.9);
      } else if (where === 2) {
        // hacia atrás en la misma parte: solo si hay una vuelta escrita («(x2)») que lleve ahí
        let loop = false;
        for (let x = m.j; x <= Math.min(g.n - 1, sh.j + 1) && !loop; x++) loop = g.exits[x].some(([to]) => to === m.j && x >= m.j);
        accept = loop ? (m.p > 0.42 || wHeld > 0.3) : ((m.p > 0.6 && wHeld > 1.3) || wHeld > 3);
      } else {
        const natural = (g.exits[g.lastOf[sh.inst]] || []).some(([to, p]) => to === g.firstOf[cs.inst] && p > 0.2);
        accept = natural ? (bm > 0.45 || wHeld > 0.5) : ((bm > 0.6 && wHeld > 1.0) || wHeld > 2.5);
      }
    }
    if (accept && (!sh || sh.j !== m.j)) {
      if (sh && m.j === sh.j + 1) this.learnTempo(sh, h);
      this.shown = { h, j: m.j, inst: cs.inst, oi: g.instOI[cs.inst], at: held > 0 ? h.bestSince : this.t };
    }
    if (!h.bestCand || h.bestCand.j !== m.j) { h.bestCand = { j: m.j }; h.bestSince = this.t; }
    // el renglón: si el acorde dura varios renglones, según el tiempo que va sonando (sin adelantarse)
    const S = this.shown, sst = g.st[S.j];
    let ei = sst.events[0];
    if (sst.events.length > 1) {
      const el = this.t - S.at; let acc = 0;
      for (const ev of sst.events) { ei = ev; acc += Math.max(0.5, g.ev[ev].syl * this.spsyl + 0.1); if (acc > el) break; }
    }
    const e = g.ev[ei];
    S.block = e.block; S.line = e.line; S.seg = e.seg; S.conf = S.j === m.j ? conf : Math.min(conf, 0.5); S.blockConf = +bm.toFixed(2);
    out.pos = this.shown;
    out.conf = this.shown.conf;
    out.status = out.fit > 1.5 ? 'following' : 'unsure';
    const nx = g.exits[this.shown.j] && g.exits[this.shown.j].slice().sort((a, b) => b[1] - a[1])[0];
    out.nextTok = nx && nx[0] < g.n ? g.ev[g.st[nx[0]].events[0]].tok : null;
    return out;
  }
  learnTempo(prev, h) {
    const st = h.g.st[prev.j];
    const took = this.t - (prev.at || this.t);
    if (!st || st.syl < 2 || took < 0.6 || took > 12) return;
    // segundos por sílaba que dio este acorde; se usa la mediana de los últimos (un acorde raro no cambia el tempo)
    const est = Math.max(0.12, Math.min(0.9, (took - 0.3) / st.syl));
    this.tempoObs = (this.tempoObs || []).concat(est).slice(-9);
    const srt = this.tempoObs.slice().sort((a, b) => a - b), med = srt[srt.length >> 1];
    this.spsyl = Math.max(0.14, Math.min(0.8, this.spsyl + 0.35 * (med - this.spsyl)));
  }
  /** qué acorde suena (el mejor del diccionario), para mostrar */
  heardChord() {
    if (!this.S) return null;
    let bi = -1, bv = -1e9;
    for (let i = 0; i < this.dict.list.length; i++) if (this.S[i] > bv) { bv = this.S[i]; bi = i; }
    return bi >= 0 && bv > 0.75 ? this.dict.list[bi] : null;
  }
}

/* ---------- de lo que suena a «observación» ---------- */
/** notas MIDI que suenan → observación */
export function obsFromMidi(notes) {
  const pcs = new Float32Array(12);
  let lo = 999;
  for (const m of notes) { pcs[mod12(m)] = 1; if (m < lo) lo = m; }
  return { pcs, bass: notes.length ? mod12(lo) : -1, bassConf: notes.length >= 2 ? 0.9 : notes.length ? 0.6 : 0, loud: notes.length > 0, tonal: notes.length > 0, src: 'midi' };
}
/** cuadro del oído 4 (y el croma crudo) → observación */
export function obsFromEar(f, raw) {
  const pcs = new Float32Array(12);
  let mx = 0;
  if (raw) { for (let p = 0; p < 12; p++) if (raw[p] > mx) mx = raw[p]; }
  for (let p = 0; p < 12; p++) {
    const a = f.pcs ? f.pcs[p] : 0;
    const b = mx > 0 ? Math.pow(raw[p] / mx, 1.5) * 0.75 : 0;
    pcs[p] = Math.max(a, f.tonal ? b * 0.85 : 0);
  }
  let bass = -1, bc = 0;
  if (f.keys) {
    let lo = 999;
    for (const k in f.keys) { const m = +k; if (f.keys[k] >= 0.5 && m < lo && m < 60) lo = m; }
    if (lo < 999) { bass = mod12(lo); bc = Math.min(1, f.keys[lo]); }
  }
  // cuántas notas distintas (sin contar octavas) oye a la vez: una voz sola ≈ 1; con guitarra o piano, 3 o más
  let npc = 0;
  if (f.keys) { let bits = 0; for (const k in f.keys) if (f.keys[k] >= 0.5) bits |= 1 << mod12(+k); for (; bits; bits &= bits - 1) npc++; }
  return { pcs, bass, bassConf: bc * 0.8, loud: !!f.loud, tonal: !!f.tonal || mx > 0, npc, src: 'mic' };
}
export { simpleQual, chordIntervals };
