/* Del sonido a lo que «ve» el oído de la voz: 80 bandas cada 10 ms (igual que Kaldi: ventana de 25 ms, centrada).
   Va en vivo: se le da el sonido a 16 kHz a pedazos y entrega los cuadros completos. Tiene que dar EXACTAMENTE lo mismo
   que tools/oido/rasgos.py (con eso se entrenó); lo comprueba test/oido/rasgos.mjs. */
const N = 512, WIN = 400, HOP = 160, NB = 80;
const cosT = new Float64Array(N / 2), sinT = new Float64Array(N / 2), rev = new Uint16Array(N), win = new Float64Array(WIN);
for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos((2 * Math.PI * i) / N); sinT[i] = -Math.sin((2 * Math.PI * i) / N); }
for (let i = 0; i < N; i++) { let r = 0, x = i; for (let b = 0; b < 9; b++) { r = (r << 1) | (x & 1); x >>= 1; } rev[i] = r; }
for (let i = 0; i < WIN; i++) win[i] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WIN - 1)), 0.85);
// bandas mel (20 a 7600 Hz)
const mel = (f) => 1127 * Math.log(1 + f / 700), L0 = mel(20), D = (mel(7600) - L0) / (NB + 1);
const bands = [];
for (let b = 0; b < NB; b++) {
  const a = L0 + b * D, c = a + D, e = c + D, w = []; let k0 = -1;
  for (let k = 0; k < N / 2; k++) { const x = mel((16000 / N) * k); if (x > a && x < e) { if (k0 < 0) k0 = k; w.push(x <= c ? (x - a) / D : (e - x) / D); } }
  bands.push({ k0, w: Float64Array.from(w) });
}
export class Rasgos {
  constructor() { this.buf = new Float32Array(16000 * 4); this.n = 0; this.off = 0; this.t = 0; this.re = new Float64Array(N); this.im = new Float64Array(N); this.f = new Float64Array(WIN); }
  /** agrega sonido (Float32 a 16 kHz) y devuelve los cuadros nuevos: [Float32Array(80)…] */
  push(x) {
    if (this.n + x.length > this.buf.length) {                                   // se guarda solo lo que todavía hace falta
      const keep = Math.max(0, this.t * HOP + 80 - 200 - this.off);
      if (this.n - keep + x.length > this.buf.length) { const b = new Float32Array((this.n - keep + x.length) * 2); b.set(this.buf.subarray(keep, this.n)); this.buf = b; } else this.buf.copyWithin(0, keep, this.n);
      this.n -= keep; this.off += keep;
    }
    this.buf.set(x, this.n); this.n += x.length;
    const out = [];
    while (this.t * HOP + 80 + 200 <= this.off + this.n) { out.push(this.frame(this.t * HOP + 80 - 200)); this.t++; }
    return out;
  }
  frame(a) {
    const { f, re, im, buf, off } = this;
    let m = 0;
    for (let i = 0; i < WIN; i++) { let j = a + i; if (j < 0) j = -j - 1; const v = buf[j - off]; f[i] = v; m += v; }
    m /= WIN;
    let prev = f[0] - m;
    re.fill(0); im.fill(0);
    for (let i = 0; i < WIN; i++) { const v = f[i] - m; re[rev[i]] = (v - 0.97 * prev) * win[i]; prev = v; }
    for (let len = 2; len <= N; len <<= 1) {
      const h = len >> 1, st = N / len;
      for (let i = 0; i < N; i += len) for (let k = 0; k < h; k++) {
        const c = cosT[k * st], s = sinT[k * st], p = i + k, q = p + h, br = re[q] * c - im[q] * s, bi = re[q] * s + im[q] * c;
        re[q] = re[p] - br; im[q] = im[p] - bi; re[p] += br; im[p] += bi;
      }
    }
    const o = new Float32Array(NB);
    for (let b = 0; b < NB; b++) { const { k0, w } = bands[b]; let e = 0; for (let i = 0; i < w.length; i++) { const k = k0 + i; e += w[i] * (re[k] * re[k] + im[k] * im[k]); } o[b] = Math.log(Math.max(e, 1.1920928955078125e-7)); }
    return o;
  }
}
/** cambia la frecuencia de muestreo (48 000 o 44 100 → 16 000) con un filtro de verdad, en vivo */
export class Remuestreo {
  constructor(sr, out = 16000) {
    this.r = sr / out; this.same = sr === out; const half = this.half = Math.ceil(16 * this.r), fc = 0.46 / this.r; this.S = 64;
    // filtro sinc con ventana, tabulado con 64 posiciones intermedias
    this.h = new Float32Array((2 * half + 1) * this.S + this.S + 1);
    for (let i = 0; i < this.h.length; i++) { const x = i / this.S - half, w = 0.5 + 0.5 * Math.cos((Math.PI * x) / (half + 1)); this.h[i] = Math.abs(x) > half + 1 ? 0 : (x === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * x) / (Math.PI * x)) * w; }
    this.buf = new Float32Array(half); this.pos = half;                         // pos: posición (en la entrada) de la próxima muestra de salida
  }
  push(x) {
    if (this.same) return x;
    const b = new Float32Array(this.buf.length + x.length); b.set(this.buf); b.set(x, this.buf.length);
    const { half, r, S, h } = this, out = []; let p = this.pos;
    while (p + half + 1 < b.length) {
      const i0 = Math.ceil(p - half), i1 = Math.floor(p + half); let s = 0;
      for (let i = i0; i <= i1; i++) { const z = (i - p + half) * S, k = z | 0, fr = z - k; s += b[i] * (h[k] + fr * (h[k + 1] - h[k])); }
      out.push(s); p += r;
    }
    const cut = Math.max(0, Math.floor(p - half) - 1); this.buf = b.slice(cut); this.pos = p - cut;
    return Float32Array.from(out);
  }
}
