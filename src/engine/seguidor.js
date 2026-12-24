/* El SEGUIDOR: en qué renglón va el que canta, juntando a la vez todo lo que se oye, como lo haría alguien que conoce
   las canciones y sigue el cancionero con el dedo:
   - el ORDEN: una canción se canta de corrido; después de un renglón viene el siguiente (o su repetición «(x2)»). Volver
     atrás o saltarse partes pasa, pero hace falta oírlo claro para creerlo;
   - el COMPÁS: cuánto dura cada renglón (se aprende mientras cantan, y queda guardado para la próxima vez);
   - los ACORDES de la guitarra o el piano (acordes.js), cada uno en su sílaba;
   - la LETRA: los sonidos que va entendiendo el oído de la voz (voz.js), aunque la guitarra tape la mitad.
   Cada canción es una fila de casilleros (un sonido de la letra cada uno, con el acorde que le toca). Cada 40 ms se
   calcula qué tan probable es estar en cada casillero: lo que había antes, avanzado un poquito, por lo que se oyó ahora.
   No decide de a pedazos: todas las pistas empujan la misma cuenta, y por eso no salta de una estrofa a otra cuando una
   sola pista se equivoca.
   Mismo resultado que el oído anterior: {song: {id, tr}, pos: {block, line, seg, oi}, status, conf, fit, suggest}. */
import { textPhones, IGUAL, fonId } from './fonemas.js';
import { chordOf, mod12 } from '../lib/music.js';
import { lineText, enOrden, deVuelta, lugares } from '../lib/song.js';
import { Moldes } from './acordes.js';

export const HZ = 25, DT = 1 / HZ;
const NPH = 36;
// qué tan común es cada sonido en las letras del cancionero (suavizado, para que los raros no pesen de más)
const FREC = new Float64Array(NPH).fill(0.0074);
for (const [p, q] of Object.entries({ a: 128, b: 31, d: 46, e: 136, f: 7, g: 10, i: 48, k: 35, l: 57, m: 32, n: 64, o: 98, p: 24, r: 6, s: 94, t: 41, u: 27, we: 6, x: 7, 'ɲ': 5, 'ɾ': 63, 'ʝ': 29 })) FREC[fonId(p)] = (q / 1000 + 0.01) / 1.35;

/** la letra de un renglón tal como se canta, con las mismas posiciones (sin «(x2)», «Mujeres:» ni números) */
export function sungText(l) {
  return lineText(l)
    .replace(/\(\s*[xX]\s*\d+\s*\)/g, (m) => ' '.repeat(m.length)).replace(/\b[xX]\s?\d\b/g, (m) => ' '.repeat(m.length))
    .replace(/^\s*(?:mujeres|hombres|todos|solista|coro)\s*:/i, (m) => ' '.repeat(m.length)).replace(/[0-9]/g, ' ');
}

/** los renglones en el orden en que se cantan (con «(x2)» y «DE NUEVO …» desplegados) */
export const sungLines = enOrden;

/* ---------- una canción desplegada en casilleros ---------- */
export class Camino {
  constructor(id, model, tr, moldes, durs) {
    this.id = id; this.tr = tr; this.model = model;
    const ph = [], ch = [], ch2 = [], k = [], seg = [], kind = [];      // kind: 0 sonido, 1 descanso, 2 acorde solo, 3 libre
    const inst = [];
    let cur = -1, otro = -1;
    const push = (p, c, i, s, kd) => { ph.push(p); ch.push(c); ch2.push(kd === 3 ? -1 : otro); k.push(i); seg.push(s); kind.push(kd); };
    const seq = sungLines(model);
    push(0, -1, 0, -1, 3);                                              // antes de empezar (intro, afinar…)
    for (const s of seq) {
      const l = model.lines[s.line], a = ph.length, K = inst.length;
      // los acordes de ESTA vuelta. o: «también puede ser este otro» (el de la otra vuelta, o un adorno que a veces toca)
      const marks = [], st = deVuelta(l, s.v, s.n), en = []; let pos = 0; for (const g of l.segs) { en.push(pos); pos += g.t.length; }
      const id = (k) => moldes.tok(l.segs[k].c, tr);
      for (const u of lugares(l)) {
        const ks = [...u.main, ...u.par.flat()].sort((x, y) => x - y), si = ks.filter((k) => st[k] === 'si'), ad = ks.filter((k) => st[k] === 'ad'), ot = ks.find((k) => st[k] === 'otra'), pr = marks[marks.length - 1];
        if (si.length) for (const k of si) marks.push({ i: en[k], c: id(k), seg: k, o: ot != null ? id(ot) : -1 });
        else if (ad.length && (u.cola || !pr || l.type === 'instr')) for (const k of ad) marks.push({ i: en[k], c: id(k), seg: k, o: pr ? pr.c : -1 });
        else if (ad.length) marks.push({ i: en[ad[0]], c: pr.c, seg: pr.seg, o: id(ad[0]) });
      }
      const P = l.type === 'instr' ? [] : textPhones(sungText(l)).map((x) => ({ p: IGUAL[x.p], i: x.i }));
      let ci = 0, cs = -1;
      for (const x of P) { while (ci < marks.length && marks[ci].i <= x.i) { cur = marks[ci].c; otro = marks[ci].o; cs = marks[ci].seg; ci++; } push(x.p, cur, K, cs, 0); }
      const np = ph.length - a;
      if (!np && !marks.length) continue;
      if (!np) { for (const m of marks) { cur = m.c; otro = m.o; push(0, cur, K, m.seg, 2); } }
      else {
        const r0 = ph.length; push(0, cur, K, cs, 1);
        for (; ci < marks.length; ci++) { cur = marks[ci].c; otro = marks[ci].o; if (ph.length - r0 < 3) push(0, cur, K, marks[ci].seg, 1); }      // acordes después de la última sílaba
      }
      inst.push({ ...s, a, b: ph.length, np, rest: a + np, instr: !np, key: P.map((x) => x.p).join() + '|' + marks.map((m) => m.c).join() });
    }
    push(0, -1, Math.max(0, inst.length - 1), -1, 3);                   // terminó
    const n = ph.length;
    this.n = n; this.inst = inst; this.ph = Uint8Array.from(ph); this.ch = Int16Array.from(ch); this.ch2 = Int16Array.from(ch2);
    this.k = Uint16Array.from(k); this.seg = Int16Array.from(seg); this.kind = Uint8Array.from(kind);
    const f = ch.find((c) => c >= 0); for (let i = 1; i < n - 1; i++) if (this.ch[i] < 0) this.ch[i] = f == null ? -1 : f;
    this.hasChords = f != null;
    // en el descanso ya puede sonar el primer acorde del renglón que sigue
    this.ch3 = new Int16Array(n).fill(-1); inst.forEach((x, q) => { const nx = inst[q + 1]; for (let i = x.rest; i < x.b; i++) this.ch3[i] = nx ? this.ch[nx.a] : -1; });
    // cuánto dura cada renglón (desde que empieza hasta que empieza el que sigue)
    this.D0 = inst.map((x) => (durs && durs[x.line]) || (x.instr ? 2.2 * (x.b - x.a) : Math.min(7, 2.7 + 0.1 * x.np)));
    this.known = !!durs;
    this.D = this.D0.slice(); this.obs = inst.map(() => 0);
    this.lam = new Float32Array(n); this.rates();
    // a dónde se puede saltar: comienzos de parte (más los coros) y, menos, cualquier renglón
    const w = inst.map((x, q) => { if (x.instr) return 0.2; let j = q - 1; while (j >= 0 && inst[j].instr) j--; const st = j < 0 || inst[j].oi !== x.oi; return (st ? (model.blocks[x.block].kind === 'coro' ? 10 : 7) : 0.6); });
    const sw = w.reduce((x, y) => x + y, 0) || 1; this.jw = Float32Array.from(w, (x) => x / sw);
    // después de cada renglón viene el siguiente; si el siguiente es solo instrumental (intro, puente), también se puede saltar
    const K = inst.length, sung = (q) => { while (q < K && inst[q].instr) q++; return q; }, at = (q) => (q < K ? inst[q].a : n - 1);
    this.nat = inst.map((x, q) => [...new Set([q + 1, sung(q + 1)])].filter((j) => j < K));
    // dónde empieza su parte, y si es el último renglón de ella (ahí es donde se repite o se vuelve al coro)
    this.blk0 = inst.map((x, q) => { let j = q; while (j > 0 && inst[j - 1].oi === x.oi) j--; j = sung(j); return inst[j] ? inst[j].a : x.a; });
    this.fin = inst.map((x, q) => { const j = sung(q + 1); return j >= K || inst[j].oi !== x.oi; });
    const nx = (q) => { const j = sung(q + 1); return j === q + 1 ? [at(q + 1), 1, n - 1, 0] : [at(q + 1), 0.5, at(j), 0.5]; };
    this.nx = inst.map((x, q) => nx(q)); this.nx0 = nx(-1);
    // renglones con la misma letra y los mismos acordes: se oyen igual, así que cuentan juntos (y se elige por el orden)
    const key = new Map(); this.cls = Uint16Array.from(inst, (x) => { if (!key.has(x.key)) key.set(x.key, key.size); return key.get(x.key); }); this.nc = key.size;
    // el comienzo de la vuelta («(x2)»): para repetir una vez más
    this.grp0 = inst.map((x, q) => { let j = q; while (j > 0 && inst[j - 1].oi === x.oi && inst[j - 1].pass === x.pass && inst[j - 1].line < inst[j].line) j--; return j; });
  }
  /** probabilidad de pasar al casillero siguiente en cada cuadro, según lo que dura cada renglón */
  rates() {
    const { inst, lam, D } = this, FV = 0.8;
    let np = 0, d0 = 0; inst.forEach((x, q) => { if (!x.instr) { np += x.np; d0 += D[q]; } }); this.rate = np / Math.max(1, d0 * HZ);       // sonidos por cuadro
    lam[0] = 1 / (2.5 * HZ); lam[this.n - 1] = 0;
    inst.forEach((x, q) => {
      const d = D[q];
      if (x.instr) { for (let i = x.a; i < x.b; i++) lam[i] = Math.min(0.6, (x.b - x.a) / (d * HZ)); return; }
      const v = Math.min(0.8, x.np / (FV * d * HZ)), nr = x.b - x.rest;
      for (let i = x.a; i < x.rest; i++) lam[i] = v;
      for (let i = x.rest; i < x.b; i++) lam[i] = Math.min(0.5, nr / (Math.max(0.35, (1 - FV) * d) * HZ));
    });
  }
  /** se supo cuánto duró un renglón: ajusta los demás (los iguales, igual; el resto, en proporción o al mismo compás) */
  learn(q, d) {
    const { inst, D, D0, obs } = this;
    if (!(d > 0.7 && d < 14)) return;
    obs[q] = obs[q] ? 0.5 * (obs[q] + d) : d;
    const seen = []; obs.forEach((o, i) => { if (o) seen.push([o, D0[i], i]); });
    const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
    const r = med(seen.map(([o, b]) => o / b)), P = med(seen.map(([o]) => o));
    const steady = seen.length >= 2 && seen.filter(([o]) => Math.abs(o / P - 1) < 0.12 || Math.abs(o / P - 0.5) < 0.07 || Math.abs(o / P - 2) < 0.25).length >= 0.75 * seen.length;
    for (let i = 0; i < D.length; i++) {
      if (obs[i]) { D[i] = obs[i]; continue; }
      const same = seen.filter(([, , j]) => inst[j].line === inst[i].line);
      if (same.length) { D[i] = med(same.map(([o]) => o)); continue; }
      let d1 = D0[i] * (this.known ? r : Math.pow(r, 0.85));
      // en casi todas las canciones los renglones duran lo mismo, la mitad o el doble
      if (steady && !this.known) { const c = [P / 2, P, 2 * P].sort((x, y) => Math.abs(Math.log(x / d1)) - Math.abs(Math.log(y / d1)))[0]; if (Math.abs(Math.log(c / d1)) < 0.45) d1 = 0.75 * c + 0.25 * d1; }
      D[i] = d1;
    }
    this.rates();
  }
}

const DEF = {
  V: [0.8, 1, 1.25],      // más lento, normal, más rápido que lo esperado
  wC: 0.1,                // peso de los acordes en cada cuadro (25 por segundo)
  beta: 10, neutral: 0.42,
  floorC: 0.25,           // un acorde que no calza resta, pero no mucho: a veces tocan otro, o le agregan uno de paso
  det: 0.5, detMin: 0.12, detMax: 0.85,         // qué parte de los sonidos entiende el oído de la voz (se va midiendo)
  pri0: 0.7, ins: 0.1, sub: 0.5, hold: 0.1,    // cuánto silencio suele haber entre sonidos, y cuánto se equivoca el oído
  gIn: 0.02, gOut: 0.04, gE: 1,                // «canta otra letra»: cada cuánto cambian palabras, cuánto les dura, y cómo cuenta lo que se oye ahí
  wP: 0.85,                // peso de la letra
  vSi: 0.1, vNo: 0.01, vD: 0.03,                // ¿hay alguien cantando?: cuánto dice que sí, que no, y en el descanso entre renglones
  skip: 0.06,
  pRep: 0.003, pGrp: 0.004, pJump: 0.001, lost: 1e-6,        // al terminar un renglón: repetirlo, repetir la vuelta, saltar a otro lado, o «perderse»
  pFin: 0.04, pOtra: 0.04,                      // al terminar una parte: ir a otra parte, o repetirla
  endOut: 1 / (1.2 * HZ), pNext: 0.8,           // al terminar una canción: a la que sigue en el repertorio (o en el popurrí)
  stray: 2e-7,                                  // empezar otra del repertorio sin terminar esta (hay que oírla muy claro)
  pausa: [0, 0, 0],                             // … salvo que hayan dejado de cantar (`suelta` 1) o parado la música (2): cuánto se reparte por segundo entre las demás
  otraVez: 0.3,                                 // al terminar (si es la única canción que se sigue): cantarla otra vez
  entra: 0, lista: 0, viene: 0,                 // a otra canción: qué parte de las veces se entra por una estrofa que no es la primera, y cuánto más probable es una de la lista, o una que puede venir ahora
  jumpV: 0.7, holdV: 0.6, jumpC: 0.85, holdC: 2.2,       // para saltar de renglón fuera de orden: seguridad y segundos sostenidos, si lo dice la letra (V) o solo los acordes (C)
  ahead: 8,                                     // cuadros que se adelanta la pantalla (lo que tarda en llegar el sonido)
  toNext: 0.55,           // del último sonido directo al renglón que sigue (sin descanso)
  pSkipI: 1 / (5 * HZ), pRepI: 0.35,            // una parte instrumental se puede dejar en cualquier momento, o repetir
  otroAc: 0.93,                                 // el acorde de la otra vuelta («E (A)»), o un adorno: casi igual de bien
  same: 0.5,                                    // renglones iguales: cuál se muestra lo decide el orden si están así de parejos
  maxAhead: 24,
};

/* ---------- el seguidor ---------- */
export class Seguidor {
  /** library: [{id, model}], setlist: [ids], medleys: {id: la que sigue en el popurrí}, shifts: {id: tono}, durs: {id: {renglón: segundos}} (lo aprendido) */
  constructor({ library = [], setlist = [], medleys = {}, shifts = {}, durs = {}, opts = {}, moldes = null, vacio = false } = {}) {
    this.o = { ...DEF, ...opts };
    this.moldes = moldes || new Moldes();                              // compartidos: los mismos acordes con el mismo número
    this.lib = new Map(library.map((s) => [s.id, s]));
    this.setlist = setlist.slice(); this.vienen = null; this.suelta = 0; this.medleys = medleys; this.shifts = { ...shifts }; this.durs = durs;
    this.by = new Map(); this.songs = []; this.cur = null; this.locked = false;
    this.t = 0; this.det = this.o.det; this.hear = 0; this.want = 0;
    this.shown = null; this.jump = null; this.chg = null; this.learnT = null; this.sil = 0; this.fit = 0; this.fitc = 0; this.heard = []; this.lz = 0;
    if (!this.setlist.length && !vacio) this.free();
  }
  song(id, tr = null) {
    const t = tr == null ? this.shifts[id] || 0 : tr, key = id + '|' + t;
    let s = this.by.get(key);
    if (!s) {
      const l = this.lib.get(id);
      if (!l || !l.model) return null;
      const c = new Camino(id, l.model, t, this.moldes, this.durs[id]);
      if (!c.inst.length) return null;
      const N = c.n * (this.o.V.length + 1);                          // una copia por velocidad, y la de «canta otra letra»
      s = { c, id, tr: t, a: new Float64Array(N), b: new Float64Array(N), m: new Float64Array(c.inst.length), mass: 0 };
      this.by.set(key, s);
    }
    return s;
  }
  /** pone la creencia de una canción en su comienzo (o en un renglón) con un peso total */
  seed(s, w, q = null, spread = 0.08) {
    const { c, a } = s, V = this.o.V, W = V.length === 3 ? [0.25, 0.5, 0.25] : V.map(() => 1 / V.length);
    const put = (i, p) => { for (let v = 0; v < V.length; v++) a[v * c.n + i] += p * W[v]; };
    if (q != null) { put(c.inst[q].a, w * 0.97); for (let j = 0; j < c.inst.length; j++) put(c.inst[j].a, w * 0.03 * c.jw[j]); return; }
    const x = c.nx0, u = w * (1 - spread); put(0, u * 0.6); put(x[0], u * 0.4 * x[1]); put(x[2], u * 0.4 * x[3]);
    for (let j = 0; j < c.inst.length; j++) put(c.inst[j].a, w * spread * c.jw[j]);
  }
  /** todavía nadie eligió canción: cualquiera puede empezar */
  free() {
    this.cur = null; this.shown = null; this.songs = [];
    const ids = this.setlist.length ? [...new Set([...this.setlist, ...this.lib.keys()])] : [...this.lib.keys()];
    for (const id of ids) { const s = this.song(id); if (s) { s.a.fill(0); this.seed(s, this.setlist.includes(id) ? 6 : 1, null, 0.35); this.songs.push(s); } }
    this.norm();
  }
  norm() { let t = 0; for (const s of this.songs) for (const x of s.a) t += x; if (t > 0) for (const s of this.songs) { s.mass = 0; for (let i = 0; i < s.a.length; i++) { s.a[i] /= t; s.mass += s.a[i]; } } }
  setSetlist(ids) {
    this.setlist = ids.slice();
    if (this.cur) for (const id of ids) { const s = this.song(id); if (s && !this.songs.some((x) => x.id === id)) { s.a.fill(0); this.songs.push(s); } }
  }
  lock(v) { this.locked = !!v; }
  /** quien dirige eligió la canción (y el tono) */
  setCurrent(id, tr = 0, pos) {
    this.shifts[id] = tr;
    const s = this.song(id, tr);
    if (!s) return false;
    for (const x of this.by.values()) { x.a.fill(0); x.hoja = null; }
    this.cur = s; this.shown = null; this.jump = null; this.learnT = null;
    this.songs = [s];
    for (const o of new Set([...this.setlist, this.medleys[id]])) { if (o && o !== id) { const x = this.song(o); if (x) { x.mass = 0; this.songs.push(x); } } }
    if (pos && pos.line != null) { this.anchor(pos.block, pos.line, pos.oi); if (pos.soft) { this.seed(s, 0.5); this.shown = null; } } else this.seed(s, 1);
    this.norm();
    return true;
  }
  /** la misma canción en los otros 11 tonos, como candidatas (con cejilla suena en otro tono que el de la hoja) */
  tonos(id, tr = 0) {
    this.songs = this.songs.filter((x) => !x.extra);
    const b = this.songs.find((x) => x.id === id && x.tr === tr); if (!b) return;
    for (let k = -5; k <= 6; k++) {
      if (!k) continue;
      const x = this.song(id, tr + k); if (!x || x.a.length !== b.a.length) continue;
      x.extra = true; x.b.fill(0); let m = 0; for (let i = 0; i < x.a.length; i++) m += x.a[i] = 0.02 * b.a[i]; x.mass = m; x.live = m > 0; if (!this.songs.includes(x)) this.songs.push(x);
    }
    this.norm();
  }
  /** la canción de ahora suena en otro tono: sigue igual, comparando con los acordes de ese tono (en la pantalla no cambia nada) */
  afina(tr, de = null) {
    const s = this.cur; if (!s || s.tr === tr) return;
    const x = this.song(s.id, tr); if (!x || x.a.length !== s.a.length) return;
    x.a.set(s.a); x.b.fill(0); x.mass = s.mass;
    // de: lo que cree el que se dio cuenta (este venía comparando con otros acordes: puede estar en otra parte)
    if (de && de.mass > 0) { const n = x.c.n, NV = this.o.V.length + 1, nd = de.a.length / n; for (let i = 0; i < n; i++) { let p = 0; for (let v = 0; v < nd; v++) p += de.a[v * n + i]; for (let v = 0; v < NV; v++) x.a[v * n + i] = 0.4 * x.a[v * n + i] + (0.6 * s.mass * p) / (de.mass * NV); } } x.live = true; x.hoja = s.hoja != null ? s.hoja : s.tr; x.c.D = s.c.D; x.c.obs = s.c.obs; x.c.rates();
    this.songs = this.songs.map((y) => (y === s ? x : y)); for (const z of [this.shown, this.jump, this.learnT, this.chg]) if (z && z.s === s) z.s = x;
    this.cur = x;
  }
  /** pasa a otra canción con lo que ya sabía el seguidor que se dio cuenta (o: su canción, con en qué parte van) */
  adopta(o, tr = 0) {
    this.shifts[o.id] = tr; const s = this.song(o.id, tr); if (!s) return false;
    for (const x of this.by.values()) { x.a.fill(0); x.hoja = null; }
    this.cur = s; this.songs = [s]; this.shown = null; this.jump = null; this.learnT = null; this.chg = null;
    const n = s.c.n, V = this.o.V, W = V.length === 3 ? [0.25, 0.5, 0.25] : V.map(() => 1 / V.length), nd = o.a.length / n - 1;
    if (o.mass > 0 && nd === Math.round(nd)) { for (let i = 0; i < n; i++) { let p = 0; for (let v = 0; v < nd; v++) p += o.a[v * n + i]; for (let v = 0; v < V.length; v++) s.a[v * n + i] = p * W[v]; s.a[V.length * n + i] = o.a[nd * n + i]; } this.norm(); this.seed(s, 0.03); } else this.seed(s, 1);
    this.norm(); return true;
  }
  /** «vamos aquí» */
  anchor(block, line, oi) {
    const s = this.cur;
    if (!s) return;
    const I = s.c.inst; let q = I.findIndex((x) => x.line === line && (oi == null || x.oi === oi));
    if (q < 0) q = I.findIndex((x) => x.line === line);
    if (q < 0) q = I.findIndex((x) => x.block === block && x.line >= line);
    if (q < 0) return;
    for (const x of this.songs) x.a.fill(0);
    this.seed(s, 1, q); this.norm(); this.shown = { s, q, at: this.t }; this.jump = null; this.learnT = null;
  }
  /** de la canción que terminó, ¿cuál sigue? (en el repertorio; si no, en el popurrí) */
  sigue(id) { const i = this.setlist.indexOf(id), nx = i >= 0 ? this.setlist[i + 1] : null; return nx != null ? nx : this.medleys[id] || null; }
  /** un cuadro (40 ms): P = probabilidades de los 36 sonidos (o null), C = parecido de cada acorde (o null), silencio.
      work: [[canción, a, b]…] (por defecto, la creencia de verdad; para adelantarse se usa una copia) */
  step(P, C, quiet, songs = this.songs, flow = true, hay = -1) {
    const o = this.o, V = o.V, NV = V.length;
    const ev = this.ev || (this.ev = new Float64Array(4));            // por clase de casillero: 0 sonido, 1 descanso, 2 acorde solo, 3 intro/fin
    // ¿hay alguien cantando? Si se oye la voz, seguro no es una parte instrumental; si no se oye, dice muy poco (la guitarra la tapa)
    ev[0] = 1; const u = hay < 0 ? 0 : 2 * hay - 1;
    ev[1] = Math.exp(-o.vD * u); ev[2] = ev[3] = Math.exp(-(u > 0 ? o.vSi : o.vNo) * u);
    const gIn = P ? o.gIn : o.gIn * 0.1;
    let fuera = 1;                                                    // hablando antes de empezar o después de terminar
    const adv = this.adv || (this.adv = new Float64Array(NPH)), stay = this.stay || (this.stay = new Float64Array(NPH));
    if (P) {
      // «canal con ruido»: al pasar a un sonido, el oído lo oye (det), lo confunde con otro (sub) o no lo oye; y a veces
      // oye uno que no está (ins). Todo comparado con lo que suele salir: oír una «ñ» dice más que oír una «a»
      const nada = P[0] / o.pri0, algo = (1 - P[0]) / (1 - o.pri0), dt = this.det, base = (1 - o.ins) * nada + o.ins * algo;
      for (let z = 1; z < NPH; z++) { const x = P[z] / ((1 - o.pri0) * FREC[z]); adv[z] = (1 - dt) * nada + dt * ((1 - o.sub) * x + o.sub * algo); stay[z] = base + o.hold * x; }
      stay[0] = adv[0] = base; fuera = Math.max(base, o.gE);
      if (o.wP !== 1) for (let z = 0; z < NPH; z++) { adv[z] = Math.pow(adv[z], o.wP); stay[z] = Math.pow(stay[z], o.wP); }
    } else { adv.fill(1); stay.fill(1); }
    let Lc = null, neu = 1;
    if (C) {
      const m = this.moldes.T.length; if (!this.Lc || this.Lc.length < m) this.Lc = new Float64Array(m + 32); Lc = this.Lc;
      neu = Math.pow(o.neutral, o.wC);
      for (let i = 0; i < m; i++) Lc[i] = i < C.length ? Math.pow(Math.max(o.floorC, Math.exp(o.beta * C[i])), o.wC) : neu;
    }
    let tot = 0; const outs = [];
    for (const s of songs) {
      const { c, a, b } = s, { n, ph, lam, kind, inst, k } = c;
      if (!(s.mass > 1e-12)) { s.sum = 0; if (s.live) { b.fill(0); a.fill(0); s.live = false; } continue; }
      s.live = true; b.fill(0);
      const K = inst.length, GO = NV * n, MO = (NV >> 1) * n; let J = 0, mass = 0, end = 0;
      // la copia «canta otra letra»: avanza igual (compás y acordes), sin comparar la letra
      for (let i = 1; i < n; i++) {
        let x = a[GO + i]; if (x < 1e-14) continue;
        mass += x; if (i === n - 1 || kind[i] === 2) { b[MO + i] += x * stay[0]; continue; }
        const e = x * o.gOut; b[MO + i] += e * stay[ph[i]]; x -= e;
        let l = lam[i]; if (quiet) l *= 0.2; b[GO + i] += x * (1 - l) * o.gE;
        const y = x * l * o.gE, q = k[i], T = c.nx[q];
        if (i + 1 < inst[q].rest || (i + 1 < inst[q].b && kind[i] === 1)) b[GO + i + 1] += y;
        else if (i + 1 < inst[q].b) { b[GO + i + 1] += y * (1 - o.toNext); b[GO + T[0]] += y * o.toNext * T[1]; if (T[3]) b[GO + T[2]] += y * o.toNext * T[3]; }
        else { b[GO + T[0]] += y * T[1]; if (T[3]) b[GO + T[2]] += y * T[3]; }
      }
      for (let v = 0; v < NV; v++) {
        const of = v * n, rv = V[v];
        for (let i = 0; i < n; i++) {
          const x = a[of + i];
          if (x < 1e-14) continue;
          mass += x;
          if (i === n - 1) { const y = flow ? x * o.endOut : 0; b[of + i] += (x - y) * fuera; end += y; continue; }
          const kd = kind[i];
          let l = lam[i] * rv; if (l > 0.9) l = 0.9; if (quiet) l *= 0.2;
          let z = x * (1 - l); if (kd < 2) { b[GO + i] += z * gIn * o.gE; z *= 1 - gIn; }
          if (kd === 2) { const w = z * o.pSkipI, t = c.nx[k[i]], f = t[3] ? t[2] : t[0]; z -= w; b[of + f] += w * adv[ph[f]]; }
          b[of + i] += z * (i ? stay[ph[i]] : fuera);
          const y = x * l;
          if (i === 0) { const t = c.nx0; b[of + t[0]] += y * t[1] * adv[ph[t[0]]]; if (t[3]) b[of + t[2]] += y * t[3] * adv[ph[t[2]]]; continue; }
          const q = k[i], I = inst[q], T = c.nx[q];
          if (i + 1 < I.b) {
            if (i + 1 === I.rest && q + 1 < K) {                         // último sonido: al descanso o directo al que sigue
              b[of + i + 1] += y * (1 - o.toNext) * stay[0];
              const w = y * o.toNext; b[of + T[0]] += w * T[1] * adv[ph[T[0]]]; if (T[3]) b[of + T[2]] += w * T[3] * adv[ph[T[2]]];
            } else if (kd === 1 && q + 1 < K) {
              b[of + i + 1] += y * 0.5 * stay[0];
              const w = y * 0.5; b[of + T[0]] += w * T[1] * adv[ph[T[0]]]; if (T[3]) b[of + T[2]] += w * T[3] * adv[ph[T[2]]];
            } else if (kd === 0 && i + 2 < I.rest) {
              b[of + i + 1] += y * (1 - o.skip) * adv[ph[i + 1]]; b[of + i + 2] += y * o.skip * adv[ph[i + 2]];
            } else b[of + i + 1] += y * adv[ph[i + 1]];
            continue;
          }
          // fin del renglón: el que sigue; o repetirlo, o repetir la vuelta, o saltar
          const rp = kd === 2 ? o.pRepI : o.pRep, pj = c.fin[q] ? o.pFin : o.pJump, pb = c.fin[q] ? o.pOtra : 0;
          J += y * pj;
          let f = I.a; b[of + f] += y * rp * adv[ph[f]];
          f = inst[c.grp0[q]].a; b[of + f] += y * o.pGrp * adv[ph[f]];
          if (pb) { f = c.blk0[q]; b[of + f] += y * pb * adv[ph[f]]; }
          const left = y * (1 - rp - o.pGrp - pj - pb);
          b[of + T[0]] += left * T[1] * adv[ph[T[0]]]; if (T[3]) b[of + T[2]] += left * T[3] * adv[ph[T[2]]];
        }
      }
      const jj = J + mass * o.lost;                                      // saltos a otra parte, y «perderse»
      for (let q = 0; q < K; q++) { const f = inst[q].a, w = (jj * c.jw[q] * adv[ph[f]]) / NV; for (let v = 0; v < NV; v++) b[v * n + f] += w; }
      if (flow && songs.length > 1) outs.push([s, end, mass]);
      else if (end) {                                                    // sola: se queda al final, o la cantan otra vez (desde el comienzo o un coro)
        b[n - 1] += end * (1 - o.otraVez); const w = end * o.otraVez, t = c.nx0;
        for (let v = 0; v < NV; v++) { b[v * n + t[0]] += (w * 0.6 * adv[ph[t[0]]]) / NV; for (let q = 0; q < K; q++) { const f = inst[q].a; b[v * n + f] += (w * 0.4 * c.jw[q] * adv[ph[f]]) / NV; } }
      }
    }
    // de una canción a otra: cuando termina, la que sigue; y casi nunca, otra sin haber terminado esta. Se entra por el
    // comienzo o (parte «entra») por cualquier estrofa o coro: no siempre empiezan la canción desde arriba
    if (outs.length) {
      const W = new Map(), q0 = 0.18 / Math.max(1, songs.length - 1), mas = new Map(), peso = (x) => (o.viene && this.vienen && this.vienen.has(x.id) ? o.viene : o.lista && this.setlist.includes(x.id) ? o.lista : 1); let E = 0, M = 0, otra = o.stray;
      if (this.suelta && o.pausa[this.suelta]) { let t = 0; for (const x of songs) t += peso(x); otra = Math.max(otra, (o.pausa[this.suelta] * DT) / t); }
      for (const x of songs) x.sale = x.habia = 0;
      for (const [s, end, mass] of outs) { E += end; M += mass; s.sale = end; s.habia = mass; const sg = end > 0 ? this.sigue(s.id) : null; if (sg && sg !== s.id) mas.set(sg, (mas.get(sg) || 0) + end * (o.pNext - q0)); else if (end > 0 && o.viene && this.vienen) { const V = songs.filter((x) => x !== s && this.vienen.has(x.id)); for (const x of V) mas.set(x.id, (mas.get(x.id) || 0) + (end * (o.pNext - q0)) / V.length); } }
      for (const x of songs) { const w = 0.02 * x.sale + (E - x.sale) * q0 + (mas.get(x.id) || 0) + (M - x.habia) * otra * peso(x); if (w > 0) W.set(x, w); }
      for (const [x, w0] of W) {
        if (!x.live) { x.live = true; x.b.fill(0); }
        const { nx0: t, n, ph, inst, jw } = x.c, w = w0 * (1 - o.entra);
        for (let v = 0; v < NV; v++) { const z = v * n; x.b[z] += (w * 0.6 * stay[0]) / NV; x.b[z + t[0]] += (w * 0.4 * t[1] * adv[ph[t[0]]]) / NV; if (t[3]) x.b[z + t[2]] += (w * 0.4 * t[3] * adv[ph[t[2]]]) / NV; }
        if (o.entra) for (let q = 0; q < inst.length; q++) { const f = inst[q].a, y = (w0 * o.entra * jw[q] * adv[ph[f]]) / NV; for (let v = 0; v < NV; v++) x.b[v * n + f] += y; }
      }
    }
    for (const s of songs) {
      if (!s.live) continue;
      const { c, b } = s, { n, ch, ch2, ch3, kind } = c;
      let sum = 0;
      for (let i = 0; i < n; i++) {
        let e = 1;
        if (Lc) { const x = ch[i]; if (x < 0) e = neu; else { e = Lc[x]; const x2 = ch2[i], x3 = ch3[i]; if (x2 >= 0) { const e2 = Lc[x2] * o.otroAc; if (e2 > e) e = e2; } if (x3 >= 0) { const e2 = Lc[x3] * 0.85; if (e2 > e) e = e2; } } }
        e *= ev[kind[i]];
        for (let v = 0; v <= NV; v++) { const z = v * n + i; b[z] *= e; sum += b[z]; }
      }
      s.sum = sum; tot += sum; s.b = s.a; s.a = b;
    }
    const g = tot > 0 ? 1 / tot : 0;
    for (const s of songs) {
      if (!s.live) { s.mass = 0; continue; }
      const { a, c } = s, n = c.n; s.m.fill(0);
      for (let z = 0; z < a.length; z++) if (a[z] > 0) { a[z] *= g; s.m[c.k[z % n]] += a[z]; }
      s.mass = s.sum * g;
    }
    return Math.log(tot || 1e-300);
  }
  /** renglón más probable de una canción: {q, p} (p: dentro de esa canción). Los renglones iguales suman juntos y, si están
      parejos, se queda con el que toca por el orden (sh: el renglón que se está mostrando) */
  best(s, sh = null) {
    const { cls, nc, nat } = s.c, m = s.m, CM = s.CM && s.CM.length === nc ? s.CM.fill(0) : (s.CM = new Float64Array(nc));
    for (let j = 0; j < m.length; j++) CM[cls[j]] += m[j];
    let bc = 0; for (let z = 1; z < nc; z++) if (CM[z] > CM[bc]) bc = z;
    let q = -1; for (let j = 0; j < m.length; j++) if (cls[j] === bc && (q < 0 || m[j] > m[q])) q = j;
    const ok = (j) => cls[j] === bc && m[j] >= this.o.same * m[q];
    if (!sh) q = cls.findIndex((z, j) => ok(j));
    else if (q !== sh.q && !nat[sh.q].includes(q)) {
      if (ok(sh.q)) q = sh.q;
      else { let z = nat[sh.q].find(ok); if (z == null) for (let j = sh.q + 1; j < m.length && z == null; j++) if (ok(j)) z = j; if (z != null) q = z; }
    }
    return { q, p: s.mass > 0 ? CM[bc] / s.mass : 0, CM };
  }

  /** un cuadro que ya se oyó completo (acordes y, si está el oído de la voz, los sonidos y si alguien canta) */
  hearFrame({ P = null, C = null, hay = -1, level = 0 }) {
    if (P) { const f = this.pf || (this.pf = new Float64Array(NPH)); f.fill(0); for (let z = 0; z < NPH; z++) f[IGUAL[z]] += P[z]; P = f; }
    const quiet = level < -62;
    this.sil = quiet ? this.sil + DT : 0;
    const ll = this.step(P, C, this.sil > 0.5, this.songs, true, hay);
    this.t += DT; this.fit += (ll - this.fit) / (3 * HZ); this.fitc += (ll - this.fitc) / (1.6 * HZ);       // cuánto calza lo que se oye con lo que cree (largo y corto)
    if (P) {                                                           // ¿qué parte de la letra alcanza a entender?
      let z = 0, b = P[0]; for (let i = 1; i < NPH; i++) if (P[i] > b) { b = P[i]; z = i; }
      if (z && z !== this.lz) { this.heard.push([this.t, z]); if (this.heard.length > 80) this.heard.splice(0, 30); }
      const tok = z && z !== this.lz ? 1 : 0; this.lz = z;
      // (comparado con lo que suele haber en la canción, no con el renglón donde cree que va: si no, un error se alimenta solo)
      const e = this.cur ? this.cur.c.rate : 0.15, k = 1 / (12 * HZ);
      this.hear += (tok - this.hear) * k; this.want += (e - this.want) * k;
      this.det = Math.max(this.o.detMin, Math.min(this.o.detMax, (this.hear + 0.03 * this.o.det) / (this.want + 0.03)));
    }
    return ll;
  }
  /** ¿se está entendiendo la letra ahora? */
  letra() { return this.det > 0.3 && this.hear > 0.03; }
  /** adelanta una copia de lo que cree hasta «ahora»: con los acordes que ya se oyeron y la letra todavía no, y un poquito más */
  look(Cs = [], extra = this.o.ahead) {
    const L = [];
    for (const s of this.songs) {
      if (!(s.mass > 0.02)) continue;
      const g = s.g || (s.g = { c: s.c, id: s.id, tr: s.tr, a: new Float64Array(s.a.length), b: new Float64Array(s.a.length), m: new Float64Array(s.m.length), src: s });
      g.a.set(s.a); g.m.set(s.m); g.mass = s.mass; g.live = true; L.push(g);
    }
    const q = this.sil > 0.5;
    for (const C of Cs) this.step(null, C, q, L, false);
    for (let i = 0; i < extra; i++) this.step(null, null, q, L, false);
    return L;
  }
  /** decide qué se muestra. Cs: acordes ya oídos cuya letra todavía se está entendiendo */
  view(Cs = [], extra = this.o.ahead) {
    const o = this.o, L = this.look(Cs, extra), now = this.t;
    let top = null; for (const g of L) if (!top || g.mass > top.mass) top = g;
    // ---- la canción
    if (top && (!this.cur || top.src !== this.cur)) {
      const need = this.cur ? 0.93 : 0.9, hold = this.cur ? 1.2 : 1.0, ok = top.mass > need && !(this.locked && this.cur);
      if (ok) { if (!this.chg || this.chg.s !== top.src) this.chg = { s: top.src, at: now }; else if (now - this.chg.at >= hold) { this.cur = top.src; this.shown = null; this.jump = null; this.chg = null; this.learnT = null; } } else this.chg = null;
    } else this.chg = null;
    const g = this.cur ? L.find((x) => x.src === this.cur) : null;
    if (!this.cur) return this.result('searching', null, 0, top);
    if (!g) return this.result('unsure', this.shown, 0, top);
    // ---- el renglón
    const sh = this.shown && this.shown.s === this.cur ? this.shown : null, b = this.best(g, sh), { cls, nat } = g.c;
    let p = b.p;
    if (!sh) { if (b.p > 0.5) this.shown = { s: this.cur, q: b.q, at: now, p: b.p }; }
    else if (b.q !== sh.q) {
      let mx = 0; for (const x of g.m) if (x > mx) mx = x;
      if (nat[sh.q].includes(b.q) && g.m[b.q] > g.m[sh.q] && g.m[b.q] >= o.same * mx) {
        // pasó al que sigue: se aprende cuánto duró
        if (this.learnT && this.learnT.q === sh.q && this.learnT.s === this.cur) this.cur.c.learn(sh.q, now - this.learnT.at);
        this.learnT = { s: this.cur, q: b.q, at: now };
        this.shown = { s: this.cur, q: b.q, at: now, p: b.p }; this.jump = null;
      } else {
        // fuera de orden: solo si está bastante seguro y se mantiene
        // (la seguridad se mira por zona: «Mira lo que hizo…» dos veces seguidas es el mismo lugar, aunque no se sepa cuál de los dos)
        const zone = new Set([cls[b.q]]); for (const j of [b.q - 1, b.q + 1]) if (g.c.inst[j] && g.c.inst[j].oi === g.c.inst[b.q].oi) zone.add(cls[j]);
        let pz = 0; for (const z of zone) pz += b.CM[z]; pz /= g.mass;
        const cerca = zone.has(cls[sh.q]);                              // está al lado: solo si está muy claro (que no tiemble)
        if (cerca ? b.p > 0.9 : pz > (this.letra() ? o.jumpV : o.jumpC) && b.p > 0.5) { if (!this.jump || !this.jump.z.has(cls[b.q])) this.jump = { q: b.q, at: now, z: zone }; else if (now - this.jump.at >= (this.letra() ? o.holdV : o.holdC) * (cerca ? 1.5 : 1)) { this.shown = { s: this.cur, q: b.q, at: now, p: b.p }; this.jump = null; this.learnT = null; } } else this.jump = null;
        p = b.CM[cls[sh.q]] / g.mass;
      }
    } else this.jump = null;
    let end = 0; for (let z = g.c.n - 1; z < g.a.length; z += g.c.n) end += g.a[z];
    const status = this.sil > 4 ? 'waiting' : end > 0.6 ? 'end' : !this.shown || p < 0.3 ? 'unsure' : 'following';
    return this.result(status, this.shown, p, top, g);
  }
  result(status, sh, p, top, g) {
    const s = this.cur; let pos = null;
    if (s && sh) {
      const I = s.c.inst[sh.q]; let seg = -1, bv = 0;
      if (g) { const { n, cls, inst } = s.c, N = g.a.length, off = []; inst.forEach((x, j) => { if (cls[j] === cls[sh.q]) off.push(x.a - I.a); }); for (let i = I.a; i < I.b; i++) { let x = 0; for (const d of off) for (let z = i + d; z < N; z += n) x += g.a[z]; if (x > bv) { bv = x; seg = s.c.seg[i]; } } }
      pos = { block: I.block, line: I.line, seg, oi: I.oi, pass: I.pass, v: I.v, n: I.n, q: sh.q };
    }
    const voz = this.letra();
    return { song: s ? { id: s.id, tr: s.hoja != null ? s.hoja : s.tr } : null, pos, status, conf: p, sure: Math.round(100 * p), guess: top && !s ? { id: top.id, p: top.mass } : null, det: this.det, src: voz ? 'letra' : 'acordes' };
  }
  /** lo aprendido de la canción de ahora: {renglón: segundos} (si se cantó una buena parte) */
  ritmo() {
    const s = this.cur; if (!s) return null;
    const o = {}, n = {}; s.c.obs.forEach((d, q) => { if (d) { const l = s.c.inst[q].line; o[l] = (o[l] || 0) + d; n[l] = (n[l] || 0) + 1; } });
    const k = Object.keys(o); if (k.length < 3) return null;
    for (const l of k) o[l] = +(o[l] / n[l]).toFixed(2);
    return { id: s.id, d: o };
  }
}
