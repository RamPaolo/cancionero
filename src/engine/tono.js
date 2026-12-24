/* QUÉ NOTA SUENA (una a la vez): para el bajo, la voz y para afinar. Mide el período de la onda (método de McLeod, NSDF), así
   que reconoce el Mi grave del bajo aunque el micrófono del celular no deje pasar esa frecuencia: le bastan sus armónicos.
   Dos pasos: busca con la onda resumida (rápido) y afina con la onda completa (precisión de ~1 cent). */
const A4 = 440;
export const midiDe = (f) => 69 + 12 * Math.log2(f / A4), hzDe = (m) => A4 * Math.pow(2, (m - 69) / 12);
export const MODOS = {
  bajo: { lo: 29, hi: 420, corte: 900, k: 0.93, claro: 0.82, ms: 46 },        // de un Si grave (5 cuerdas) a un Sol agudo
  voz: { lo: 68, hi: 1100, corte: 2800, k: 0.9, claro: 0.84, ms: 30 },
  cuerda: { lo: 60, hi: 1300, corte: 2600, k: 0.92, claro: 0.86, ms: 48 },    // guitarra, ukelele, charango (afinar)
};
/** filtros simples (Butterworth de orden 2) para no confundir los agudos ni el ruido del viento con la nota */
function pasaBajos(sr, fc) { const w = Math.tan((Math.PI * fc) / sr), n = 1 / (1 + Math.SQRT2 * w + w * w), b0 = w * w * n; return [b0, 2 * b0, b0, 2 * (w * w - 1) * n, (1 - Math.SQRT2 * w + w * w) * n]; }
function filtra(x, [b0, b1, b2, a1, a2], veces = 1) { for (let v = 0; v < veces; v++) { let x1 = x[0], x2 = x[0], y1 = x[0], y2 = x[0]; for (let i = 0; i < x.length; i++) { const y = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y; } } return x; }

export class Tono {
  constructor(sr, modo = 'voz') {
    const M = this.M = typeof modo === 'string' ? MODOS[modo] : modo; this.sr = sr; this.D = Math.max(1, Math.floor(sr / Math.max(8000, M.corte * 6))); this.fs = sr / this.D;
    this.W = Math.round(this.fs * M.ms / 1000); this.T = Math.ceil(this.fs / M.lo) + 2; this.t0 = Math.max(2, Math.floor(this.fs / M.hi)); this.n = (this.W + this.T) * this.D;          // cuántas muestras necesita
    this.fil = pasaBajos(sr, M.corte); this.x = new Float32Array(this.n + 512); this.y = new Float32Array(this.W + this.T); this.nsdf = new Float32Array(this.T + 1); this.ruido = -70;
  }
  /** onda: al menos `n` muestras (se usan las últimas). → {f, m (nota MIDI con decimales), c (claridad 0-1), db} ; f = 0 si no hay una nota clara */
  mide(onda) {
    const N = Math.min(onda.length, this.x.length), x = this.x.subarray(0, N), off = onda.length - N; let s = 0, mu = 0;
    for (let i = 0; i < N; i++) mu += onda[off + i]; mu /= N; for (let i = 0; i < N; i++) { const v = onda[off + i] - mu; x[i] = v; s += v * v; }
    const db = 10 * Math.log10(s / N + 1e-12); this.ruido = db < this.ruido ? this.ruido * 0.7 + db * 0.3 : Math.min(db, this.ruido + 0.02);
    const r = { f: 0, m: 0, c: 0, db }; if (db < -72 || db < this.ruido + 5) return r;
    filtra(x, this.fil, 2);
    const { D, W, T, y, nsdf } = this, L = W + T, a = N - L * D; if (a < 0) return r; for (let i = 0; i < L; i++) y[i] = x[a + i * D];
    // cuánto se parece la onda a sí misma corrida t muestras (1 = igual)
    let e0 = 0, e1 = 0; for (let i = 0; i < W; i++) e0 += y[i] * y[i]; e1 = e0;
    for (let t = 1; t <= T; t++) { let c = 0; for (let i = 0; i < W; i++) c += y[i] * y[i + t]; if (t < L - W + 1) e1 += y[t + W - 1] * y[t + W - 1] - y[t - 1] * y[t - 1]; nsdf[t] = e0 + e1 > 1e-14 ? (2 * c) / (e0 + e1) : 0; }
    // los picos entre cruces por cero; el primero casi tan alto como el mejor es el período
    let t = 1; while (t < T && nsdf[t] > 0) t++; const P = []; let best = 0;
    while (t < T) { while (t < T && nsdf[t] <= 0) t++; let p = t; while (t < T && nsdf[t] > 0) { if (nsdf[t] > nsdf[p]) p = t; t++; } if (p >= this.t0 && p < T - 0 && nsdf[p] > 0.3) { P.push(p); if (nsdf[p] > best) best = nsdf[p]; } }
    if (!P.length) return r; const p = P.find((q) => nsdf[q] >= this.M.k * best);
    // afinar: con la onda completa, alrededor de ese período
    const W1 = W * D, c0 = p * D, R = D + 2, V = []; const at = N - (W1 + c0 + R + 1); if (at < 0) return r;
    for (let q = c0 - R; q <= c0 + R; q++) { let c = 0, e = 0; for (let i = at; i < at + W1; i += 2) { const u = x[i], v = x[i + q]; c += u * v; e += u * u + v * v; } V.push(e > 1e-14 ? (2 * c) / e : 0); }
    let k = 0; for (let i = 1; i < V.length; i++) if (V[i] > V[k]) k = i; let d = 0; if (k > 0 && k < V.length - 1) { const u = V[k - 1], v = V[k], w = V[k + 1], h = u - 2 * v + w; d = Math.abs(h) > 1e-9 ? (0.5 * (u - w)) / h : 0; }
    r.c = Math.min(1, V[k]); const f = this.sr / (c0 - R + k + d); if (r.c >= this.M.claro && f >= this.M.lo * 0.95 && f <= this.M.hi * 1.05) { r.f = f; r.m = midiDe(f); } return r;
  }
}

/** De mediciones sueltas a NOTAS: {m: tecla, cents, desde, dura, nueva: ¿recién empieza?}. Una nota empieza cuando se queda quieta un ratito,
    y también cuando se vuelve a tocar la misma (el volumen salta). */
export class Notas {
  constructor({ junta = 55, quieto = 0.45, salto = 5.5 } = {}) { this.o = { junta, quieto, salto }; this.h = []; this.n = null; this.db = []; }
  pon(r, t) {
    const { h, o } = this; h.push({ m: r.f ? r.m : null, t, db: r.db }); while (h.length && t - h[0].t > 400) h.shift();
    let ata = false; const ult = h.filter((q) => t - q.t <= 45), an = h.filter((q) => t - q.t > 60 && t - q.t <= 170); if (an.length && ult.length) ata = Math.max(...ult.map((q) => q.db)) - Math.min(...an.map((q) => q.db)) > o.salto && r.db > -60;
    const w = h.filter((q) => t - q.t <= o.junta), ok = w.length >= 3 && w.every((q) => q.m != null);
    if (!ok) { if (this.n && h.filter((q) => t - q.t <= 110).every((q) => q.m == null)) this.n = null; return this.n ? { ...this.n, nueva: false } : null; }
    const s = w.map((q) => q.m).sort((a, b) => a - b), med = s[s.length >> 1]; if (s[s.length - 1] - s[0] > o.quieto * 2) return this.n ? { ...this.n, nueva: false } : null;
    let nueva = false; const k = Math.round(med);
    if (!this.n || Math.abs(med - this.n.x) > 0.62) { this.n = { m: k, x: med, desde: w[0].t }; nueva = true; }
    else if (ata && t - this.n.desde > 160) { this.n = { m: k, x: med, desde: t }; nueva = true; }
    else { this.n.x += (med - this.n.x) * 0.2; if (t - this.n.desde < 200) this.n.m = Math.round(this.n.x); }
    this.n.cents = Math.round((med - this.n.m) * 100); this.n.dura = t - this.n.desde; return { ...this.n, nueva };
  }
  olvida() { this.h = []; this.n = null; }
}
