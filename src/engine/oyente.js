/* EL OYENTE: decide QUÉ SE MUESTRA, según lo seguro que esté. Adentro hay dos seguidores (seguidor.js):
   - S sigue la canción de ahora, renglón por renglón;
   - D escucha con TODAS las canciones a la vez, sin saber cuál está en la pantalla: se da cuenta si cambiaron a otra.
   La regla de oro: solo señala lo que sabe. Cuatro niveles, y cada uno muestra lo suyo sin mentir:
     3  sabe el renglón              → lo marca y la pantalla lo sigue
     2  sabe la estrofa o el coro    → marca la parte entera
     1  sabe la canción, no el lugar → no marca nada: deja la letra quieta, con la zona más probable a la vista
     0  duda de la canción           → no salta: sigue la de ahora y ofrece las más probables para elegir de un toque
   Nada de esto se prende ni se apaga: sale solo de lo que va oyendo. */
import { Seguidor, HZ } from './seguidor.js';

export const OD = {
  // ---- cambiar de canción
  seguro: 0.85, clarisimo: 0.9975,         // qué tan segura tiene que estar D de la canción nueva
  seguroSig: 0.6, calzaSig: 0,             // … y si es de las que pueden venir ahora (los cantos de este momento de la misa, la siguiente de la lista)
  seguroNo: 0.95, calzaNo: 0.45,           // … y en la misa, si NO es de esas (una alabanza que se parece en un «aleluya»)
  esperaSig: 0.3, esperaLista: 0.5, esperaOtra: 0.5,        // y cuántos segundos seguidos: la que sigue, una de la lista, cualquier otra
  calma: 7, calmaX: 2.5,         // recién cambió sola: los siguientes segundos pide más (que no vaya y venga)
  mano: 12,                      // la eligió quien dirige: no vuelve sola a la anterior en este rato
  soloAc: 0.93, esperaAc: 1.6,   // solo con acordes: únicamente a una de la lista
  conVoto: 0.7,                  // si además alguien del grupo avisó que cantan esa
  comun: 0.8, propio: 0.5, esperaComun: 9,   // un renglón que también está (casi igual) en la canción de ahora no prueba que cambiaron
  // ---- ¿hablan o cantan? Sonidos por segundo de voz: cantando 3 a 7; rezando o avisando algo, 9 a 17. Hablando no se cambia nunca;
  // si salen rápido o calzan poco con la letra de la nueva (calza: cuánto prueba cada sonido), se espera el triple
  habla: 8.6, rapido: 7.2, calza: 0.25,
  // ---- ¿dejaron de cantar? Entre canto y canto es más fácil que venga otra: tantos segundos sin voz, o la música que baja tantos decibeles
  sinVoz: 3.5, bajaDb: 14, bajaS: 1.2,
  // ---- dudar de la canción (cs: qué tan seguro está de que es la de la pantalla)
  duda: 0.35, esperaDuda: 1.2, vuelve: 0.6, cand: 0.06,
  // ---- cuánto señalar dentro de la canción: solo si acierta 3 de cada 4 veces o más; baja rápido, sube apenas está seguro
  n3: 0.75, n2: 0.75, nc: 0.6, baja: 0.7, sube: 0.25,
};
/* Qué tan seguro está, de 0 a 1, medido con 100 minutos de sus grabaciones en todo orden (tools/oido/estudio/calib.mjs): cuando
   dice 0,9 acierta 9 de cada 10. Pistas: cuánto de lo que cree está en ese lugar (p), cuánto calza la letra que se oye (f) y
   cuánto cree el otro seguidor en esta canción (c). Con la voz (V) y solo con acordes (A): [base, p, f, c] */
const PESOS = { V: { r: [-2.56, 0.63, 1.09, 0.32], p: [-2.8, 0.73, 0.49, 0.36], s: [0.08, 0, 1.66, 0.49] }, A: { r: [-1.19, 0.79, 1.05, 0.13], p: [-0.94, 0.82, 1.24, 0.24], s: [2.27, 0, 0.88, 0.48] } };
const lg = (p, e) => Math.log((p + e) / (1 + e - p)), seg = (w, p, f, c) => 1 / (1 + Math.exp(-(w[0] + w[1] * lg(p, 0.01) + w[2] * f + w[3] * c)));
const DOPT = { V: [1], entra: 0.4, lista: 3, viene: 30, pausa: [0, 0.02, 0.08], lost: 1e-5 }, SOPT = { lost: 1e-5, holdV: 0.35 };

export class Oyente {
  /** {library, setlist, medleys, shifts, durs, otras: ¿puede ir a una canción que no está en la lista?} */
  constructor({ library = [], setlist = [], medleys = {}, shifts = {}, durs = {}, otras = true, opts = {}, od = {} } = {}) {
    this.o = { ...OD, ...od }; this.library = library; this.medleys = medleys; this.shifts = { ...shifts }; this.durs = durs; this.otras = otras; this.opts = opts;
    this.S = new Seguidor({ library, shifts, durs, opts: { ...SOPT, ...opts }, vacio: true });
    this.lista = setlist.slice(); this.nuevoD();
    this.cur = null; this.t = 0; this.dk = null; this.tk = null; this.td = null; this.ult = { at: -99, de: null, mano: false }; this.niv = { n: 3, pide: null, sube: false }; this.votos = new Map(); this.sims = new Map(); this.hay = 0; this.hv = new Float32Array(75); this.kv = 0; this.vel = 0; this.velm = 0; this.calza = 0;
  }
  get moldes() { return this.S.moldes; }
  nuevoD() {
    const lib = this.otras ? this.library : this.library.filter((s) => this.lista.includes(s.id) || s.id === this.cur);
    this.D = new Seguidor({ library: lib, setlist: this.lista, medleys: this.medleys, shifts: this.shifts, durs: this.durs, opts: { ...DOPT, ...this.opts.D }, moldes: this.S.moldes, vacio: true }); this.D.vienen = this.sig || null; this.D.free(); this.dcur = null;
  }
  /** un cuadro de 40 ms, ya oído */
  oye(f) {
    this.t += 0.04;
    this.descanso(f); this.S.hearFrame(f); this.D.hearFrame(f);
    const h = f.hay >= 0 ? f.hay : 0, k = this.kv++ % 75; this.hay += (h - this.hay) * 0.04; this.hv[k] = h;
    // qué tan rápido salen los sonidos de la letra, en los últimos 3 s (por segundo de voz)
    if (k % 5 === 0) { const H = this.D.heard, t = this.D.t - 3; let n = 0, v = 0; for (let i = H.length - 1; i >= 0 && H[i][0] > t; i--) n++; for (let i = 0; i < 75; i++) v += this.hv[i]; this.vel = n / 3 / Math.max(0.25, v / 75); this.velm = Math.max(this.vel, this.velm * 0.985); this.calza = (this.D.fitc * HZ) / Math.max(1, n / 3); }
  }
  /** ¿están entre canto y canto? 2: paró la música o alguien habla; 1: siguen tocando pero nadie canta hace rato */
  descanso(f) {
    const o = this.o, d = this.des || (this.des = { fuerte: -60, bajo: 0, voz: 0 }), l = f.level != null ? f.level : -60;
    d.fuerte = Math.max(l, d.fuerte - 0.01); d.bajo = l < d.fuerte - o.bajaDb ? d.bajo + 0.04 : 0; d.voz = f.hay < 0 || this.hay > 0.45 ? 0 : d.voz + 0.04;
    this.D.suelta = d.bajo > o.bajaS || (f.hay >= 0 && this.vel > o.habla) ? 2 : d.voz > o.sinVoz ? 1 : 0;
  }
  /** quien dirige eligió la canción (a mano). pos: desde dónde (o null: del comienzo). inicio: recién empieza a escuchar (la que
      está puesta puede no ser la que van a cantar: no se defiende) */
  actual(id, tr = 0, pos = null, inicio = false) {
    const de = this.cur, e = pos && pos.oye ? this.cree().find((x) => x.id === id && x.p > 0.02) : null; this.shifts[id] = tr;
    if (!(e && this.S.adopta(e.x, tr)) && !this.S.setCurrent(id, tr, pos && pos.line != null ? pos : null)) return false;
    this.cur = id; this.ult = { at: this.t, de: de !== id ? de : this.ult.de, mano: !inicio }; this.dk = null; this.td = null; this.niv = { n: 3, pide: null };
    if (!this.otras && !this.D.lib.has(id)) this.nuevoD();
    // D también se entera: parte de ahí, aunque puede darse cuenta de que es otra
    this.D.shifts[id] = tr; this.D.free(); const d = this.D.songs.find((x) => x.id === id); if (d) { let m = 0; for (const x of this.D.songs) m += x.mass; this.D.seed(d, 12 * m, null, 0.35); this.D.norm(); } this.dcur = null;
    return true;
  }
  aqui(block, line, oi) { this.S.anchor(block, line, oi); this.niv = { n: 3, pide: null }; this.td = null; }
  /** ids: la lista de hoy, en orden. sig: las que pueden venir ahora (en la misa, los cantos del momento de ahora y del que sigue) */
  ponLista(ids, sig = null) { this.sig = sig && sig.length ? new Set(sig) : null; this.lista = ids.slice(); if (!this.otras) { if (ids.some((x) => !this.D.lib.has(x))) this.nuevoD(); } this.D.setlist = ids.slice(); this.D.vienen = this.sig; }
  libre() { this.S.free(); this.S.songs = []; this.cur = null; this.D.free(); this.dk = null; }
  /** de los demás celulares: cuántos dicen que es otra canción */
  votan(v) { this.votos = new Map(Object.entries(v || {})); }

  /** ¿ese renglón de la canción x también está, casi igual, en la canción y? (parecido de 0 a 1). Se compara de a pedacitos,
      porque cada canción corta los renglones en otro lugar («lo siento en las manos, lo siento en los pies») */
  parecido(x, q, y) {
    const k = x.id + ':' + q + '|' + y.id; let r = this.sims.get(k); if (r != null) return r;
    const I = x.c.inst[q], A = x.c.ph.subarray(I.a, I.rest); if (A.length < 4) { this.sims.set(k, 0.5); return 0.5; }
    const B = []; const vis = new Set(); for (const z of y.c.inst) { if (vis.has(z.line)) continue; vis.add(z.line); for (let i = z.a; i < z.rest; i++) B.push(y.c.ph[i]); }
    const n = Math.max(1, Math.round(A.length / 11)); let mal = 0;
    for (let h = 0; h < n; h++) {
      const a = Math.floor((h * A.length) / n), b = Math.floor(((h + 1) * A.length) / n); let p = new Float32Array(B.length + 1), c = new Float32Array(B.length + 1);
      for (let i = 1; i <= b - a; i++) { c[0] = i; for (let j = 1; j <= B.length; j++) c[j] = Math.min(p[j - 1] + (A[a + i - 1] === B[j - 1] ? 0 : 1), p[j] + 1, c[j - 1] + 1); [p, c] = [c, p]; }
      let m = b - a; for (let j = 0; j <= B.length; j++) if (p[j] < m) m = p[j]; mal += m;
    }
    r = 1 - mal / A.length; this.sims.set(k, r); return r;
  }
  /** lo que cree D: [{id, p, x: su mejor versión}], de mayor a menor (los otros tonos de la misma canción cuentan juntos) */
  cree() {
    const M = new Map(); for (const x of this.D.songs) { if (!(x.mass > 1e-6)) continue; const e = M.get(x.id); if (!e) M.set(x.id, { id: x.id, p: x.mass, x }); else { e.p += x.mass; if (x.mass > e.x.mass) e.x = x; } }
    return [...M.values()].sort((a, b) => b.p - a.p);
  }
  /** pasa a esa canción, en la parte por donde van */
  pasa(e) { const de = this.cur, tr = this.shifts[e.id] || 0; if (!this.S.adopta(e.x, tr)) return; this.cur = e.id; this.ult = { at: this.t, de, mano: false }; this.dk = null; this.td = null; this.dcur = null; this.niv = { n: 2, pide: null }; }

  /** qué se muestra ahora. Cs: acordes ya oídos cuya letra todavía se está entendiendo; letra: ¿está funcionando el oído de la voz? */
  ver(Cs = [], extra = this.S.o.ahead, letra = false) {
    const o = this.o, S = this.S, D = this.D, t = this.t, L = this.cree(), top = L[0], pc = this.cur ? (L.find((x) => x.id === this.cur) || { p: 0 }).p : 0;
    const entiende = letra && D.letra(), habla = letra && this.vel > o.habla; let paso = false;
    // ---- ¿otra canción?
    const otra = L.find((x) => x.id !== this.cur);
    if (otra && otra === top && !S.locked) {
      const sig = this.viene(otra.id), no = !sig && this.sig && this.sig.size >= 3, enLista = this.lista.includes(otra.id) || sig, b = D.best(otra.x);
      const com = this.cur && S.cur ? this.parecido(otra.x, b.q, S.cur) >= o.comun : false;
      const voto = this.votos.get(otra.id) > 0;                                  // alguien del grupo avisó que cantan esta: basta con menos
      if (habla || otra.p < Math.min(entiende ? (sig ? o.seguroSig : no ? o.seguroNo : o.seguro) : o.soloAc, voto ? o.conVoto : 1)) this.dk = null;
      else {
        if (!this.dk || this.dk.id !== otra.id) this.dk = { id: otra.id, at: t, ya: t, propio: 0 }; if (!com && b.p > 0.5) this.dk.propio += t - this.dk.ya; this.dk.ya = t;
        const va = t - this.dk.at, rato = t - this.ult.at; let pide = Infinity;
        if (entiende) pide = sig ? o.esperaSig : enLista ? o.esperaLista : o.esperaOtra;
        else if (enLista) pide = o.esperaAc;
        if (entiende && otra.p > o.clarisimo && this.calza > 0.8 && this.vel < o.rapido) pide = Math.min(pide, 0.16);     // clarísimo: ya
        if (entiende && (this.vel > o.rapido || this.velm > o.habla || this.calza < (sig ? o.calzaSig : no ? o.calzaNo : o.calza))) pide *= 3;       // quizás hablan (o hablaban hace un momento)
        if (!this.cur) pide = Math.min(pide, entiende ? 0.6 : 1.2);
        else if (this.ult.mano && rato < o.mano) pide = otra.id === this.ult.de ? Infinity : pide * 2; else if (!this.ult.mano && rato < o.calma && this.ult.de) pide *= o.calmaX;
        if (voto) pide *= 0.5;
        if (va >= pide && (!this.cur || this.dk.propio >= Math.min(pide, o.propio) || va >= o.esperaComun)) { this.pasa(otra); paso = true; }
      }
    } else this.dk = null;
    // ---- en otro tono que la hoja (cejilla)
    if (S.cur) {
      if (this.dcur !== S.cur.id) { this.dcur = S.cur.id; this.tk = null; D.tonos(this.dcur, S.cur.hoja != null ? S.cur.hoja : S.cur.tr); }
      let b = null; for (const x of D.songs) if (!b || x.mass > b.mass) b = x;
      if (!(b && b.id === S.cur.id && b.tr !== S.cur.tr && b.mass > 0.97)) this.tk = null; else if (!this.tk || this.tk.tr !== b.tr) this.tk = { tr: b.tr, at: t }; else if (t - this.tk.at > (entiende ? 3 : 6)) { S.afina(b.tr, b); this.tk = null; }
    }
    if (!S.cur) { const r = S.result('searching', null, 0, null); r.nivel = 0; r.cand = this.hay > 0.3 || !letra ? L.filter((x) => x.p > o.cand).slice(0, 3).map((x) => ({ id: x.id, p: +x.p.toFixed(2) })) : []; return r; }
    const r = S.view(Cs, extra); r.paso = paso; r.pc = pc;
    // ---- qué tan seguro está del renglón, de la parte y de la canción
    const W = PESOS[letra ? 'V' : 'A'], f = Math.max(-0.1, Math.min(0.5, S.fitc)), c = lg(pc, 0.001); this.reparte(r);
    r.vel = +this.vel.toFixed(1); r.habla = habla; r.cr = r.pos ? seg(W.r, r.pz, f, c) : 0; r.cp = seg(W.p, r.pb, f, c); r.cs = seg(W.s, 0.5, f, c);
    // ---- ¿duda de la canción? (lo que se oye no es de esta, y todavía no está seguro de cuál es)
    if (paso || r.cs > o.vuelve) this.td = null; else if (r.cs < o.duda && this.td == null) this.td = t;
    const duda = this.td != null && t - this.td >= o.esperaDuda && !habla && !(this.ult.mano && t - this.ult.at < 4) && r.status !== 'waiting';
    const no = this.ult.mano && t - this.ult.at < o.mano ? this.ult.de : null;
    r.cand = duda ? L.filter((x) => x.id !== this.cur && x.id !== no && x.p > o.cand).slice(0, 3).map((x) => ({ id: x.id, p: +x.p.toFixed(2) })) : [];
    const want = duda ? 0 : r.status === 'waiting' ? Math.min(2, this.niv.n || 1) : r.cs < o.nc ? 1 : r.cr >= o.n3 ? 3 : r.cp >= o.n2 ? 2 : 1, N = this.niv;
    if (want === N.n) N.pide = null;
    else { if (N.pide == null || (want > N.n) !== N.sube) { N.pide = t; N.sube = want > N.n; } if (t - N.pide >= (N.sube ? o.sube : o.baja)) { N.n = want; N.pide = null; } }
    r.nivel = N.n; r.parte = N.n === 2 && r.pbl != null ? r.pbl : r.pos ? r.pos.block : r.pbl;
    return r;
  }
  /** ¿es de las que pueden venir ahora? */
  viene(id) { return this.sig ? this.sig.has(id) : id === this.sigue(); }
  sigue() { const i = this.lista.indexOf(this.cur); return (i >= 0 && this.lista[i + 1]) || this.medleys[this.cur] || null; }

  /** cómo se reparte lo que cree S: por renglón (r.z), en el renglón que muestra y sus vecinos (r.pz) y en la parte más probable (r.pb) */
  reparte(r) {
    const s = this.S.cur, g = s.g, { inst, nat } = s.c; r.z = []; r.pz = r.pb = 0; r.pbl = null; if (!g || !(g.mass > 0)) return;
    const PL = new Map(), PB = new Map(), add = (M, k, p) => M.set(k, (M.get(k) || 0) + p);
    for (let q = 0; q < inst.length; q++) { const p = g.m[q] / g.mass; if (p > 1e-4) { add(PL, inst[q].line, p); add(PB, inst[q].block, p); } }
    r.z = [...PL].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, p]) => [l, +p.toFixed(2)]);
    for (const [b, p] of PB) if (p > r.pb) { r.pb = p; r.pbl = b; }
    if (r.pos) { const q = r.pos.q, V = new Set([r.pos.line, ...nat[q].map((j) => inst[j].line)]); if (q && inst[q - 1].oi === inst[q].oi) V.add(inst[q - 1].line); for (const l of V) r.pz += PL.get(l) || 0; r.pz = Math.min(1, r.pz); }
    r.pb = Math.min(1, r.pb);
  }
  ritmo() { return this.S.ritmo(); }
}
