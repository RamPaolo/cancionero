/* Qué acorde suena (guitarra rasgueada, piano, la banda): del espectro del micrófono a «cuánto se parece a cada acorde».
   Pensado para el celular pegado a la guitarra: la guitarra rasgueada es un montón de armónicos y golpes, así que no se
   buscan teclas sueltas (como con el piano) sino el reparto de las 12 notas, con el volumen comprimido para que una
   cuerda más fuerte (la sexta al aire, por ejemplo) no tape a las demás. */
import { chordOf, chordPcs, mod12 } from '../lib/music.js';

/** de la FFT (dB, la del AnalyserNode de 8192) a las 12 notas: {c: 12, n: nivel en dB} */
export class Croma {
  constructor(sr, nfft) { this.sr = sr; this.nfft = nfft; this.hz = sr / nfft; this.tune = 0; this.map = null; this.h = new Float32Array(100); this.n = 0; this.build(); }
  build() {
    const k0 = Math.ceil(75 / this.hz), k1 = Math.floor(2000 / this.hz), n = k1 - k0 + 1;
    this.k0 = k0; this.pc = new Uint8Array(n); this.w = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const m = 69 + 12 * Math.log2(((i + k0) * this.hz) / 440) - this.tune / 100, r = Math.round(m);
      this.w[i] = Math.max(0, 1 - 2 * Math.abs(m - r)); this.pc[i] = ((r % 12) + 12) % 12;
    }
  }
  /** db: Float32Array del analizador. Devuelve las 12 notas (volumen comprimido) */
  frame(db) {
    const c = new Float32Array(12), n = this.pc.length, k0 = this.k0;
    let peak = -200;
    for (let i = 0; i < n; i++) {
      const d = db[k0 + i]; if (d > peak) peak = d;
      if (this.w[i] > 0 && d > -150) c[this.pc[i]] += Math.pow(10, d / 40) * this.w[i];
    }
    this.learnTune(db, peak);
    let s = 0; for (let p = 0; p < 12; p++) s += c[p] * c[p];
    s = Math.sqrt(s) || 1; for (let p = 0; p < 12; p++) c[p] /= s;
    return { c, peak };
  }
  /** la afinación del instrumento (centésimas respecto a La 440), con los picos del espectro */
  learnTune(db, peak) {
    if (peak < -75) return;
    const a = Math.ceil(140 / this.hz), b = Math.floor(1400 / this.hz);
    for (let k = a; k < b; k++) {
      const d = db[k];
      if (d < peak - 24 || d <= db[k - 1] || d < db[k + 1]) continue;
      const u = db[k - 1], v = db[k + 1], o = (0.5 * (u - v)) / (u - 2 * d + v || -1);
      const m = 69 + 12 * Math.log2(((k + o) * this.hz) / 440), q = Math.round((m - Math.round(m)) * 100);
      this.h[(q + 100) % 100] += Math.pow(10, (d - peak) / 40);
    }
    if (++this.n % 40) return;
    let x = 0, y = 0, s = 0;
    for (let i = 0; i < 100; i++) { const t = (2 * Math.PI * i) / 100; x += this.h[i] * Math.cos(t); y += this.h[i] * Math.sin(t); s += this.h[i]; this.h[i] *= 0.8; }
    const r = Math.hypot(x, y) / (s || 1), t = (Math.atan2(y, x) / (2 * Math.PI)) * 100;
    if (r > 0.35 && Math.abs(t - this.tune) > 4 && Math.abs(t) < 45) { this.tune = Math.round(t); this.build(); }
  }
}

/** los acordes que aparecen en las canciones, con su «molde» de 12 notas */
export class Moldes {
  constructor() {
    this.ix = new Map(); this.T = [];
    for (let r = 0; r < 12; r++) { this.add(r, [r, mod12(r + 4), mod12(r + 7)]); this.add(r, [r, mod12(r + 3), mod12(r + 7)]); }
    this.base = this.T.length;
  }
  add(root, pcs) {
    const k = root + ':' + pcs.slice().sort((a, b) => a - b).join(',');
    let i = this.ix.get(k);
    if (i == null) {
      i = this.T.length; this.ix.set(k, i);
      const v = new Float32Array(12); let s = 0;
      for (const p of pcs) { const d = mod12(p - root); v[p] = d === 0 ? 1 : d === 10 || d === 11 ? 0.55 : 0.9; }
      for (let p = 0; p < 12; p++) s += v[p] * v[p];
      s = Math.sqrt(s); for (let p = 0; p < 12; p++) v[p] /= s;
      this.T.push(v);
    }
    return i;
  }
  tok(tok, tr = 0) {
    const c = chordOf(tok);
    if (!c) return -1;
    return this.add(mod12(c.root + tr), chordPcs({ ...c, bass: null }).map((p) => mod12(p + tr)));
  }
  /** log-parecido de cada acorde respecto al que más se parece (0 = el mejor, negativo = peor) */
  score(c, out) {
    const n = this.T.length;
    if (!out || out.length < n) out = new Float32Array(n + 32);
    let mx = -1;
    for (let i = 0; i < n; i++) { const t = this.T[i]; let s = 0; for (let p = 0; p < 12; p++) s += t[p] * c[p]; out[i] = s; if (s > mx) mx = s; }
    for (let i = 0; i < n; i++) out[i] -= mx;
    out.best = mx;
    return out;
  }
}
