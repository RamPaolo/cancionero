// Lo que la app «oye» de un audio, cuadro a cuadro (cada 50 ms), igual que en el celular: el analizador del navegador
// (AnalyserNode: ventana Blackman de 8192 muestras, sin suavizado, en dB) → oído 4 (legacy-core) → observación de
// acordes para el seguidor (obsFromEar). Sirve para probar en Node lo mismo que corre en el navegador.
import fs from 'fs';
import Core from '../../src/engine/legacy-core.js';
import { obsFromEar } from '../../src/engine/tracker.js';
export function readWav(path) {
  const b = fs.readFileSync(path);
  let p = 12, sr = 48000, ch = 1, bits = 16, data = null;
  while (p < b.length - 8) {
    const id = b.toString('ascii', p, p + 4), sz = b.readUInt32LE(p + 4);
    if (id === 'fmt ') { ch = b.readUInt16LE(p + 10); sr = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); }
    if (id === 'data') { data = b.subarray(p + 8, p + 8 + sz); break; }
    p += 8 + sz + (sz & 1);
  }
  const n = data.length / (bits / 8) / ch, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = data.readInt16LE(i * 2 * ch) / 32768;
  return { x, sr };
}
function fftMag(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k], ai = im[i + k], br = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, bi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ar + br; im[i + k] = ai + bi; re[i + k + len / 2] = ar - br; im[i + k + len / 2] = ai - bi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
/** genera {t, f, lf, obs} cada 50 ms */
export function* earFrames(x, sr, { nfft = 8192, hop = 0.05 } = {}) {
  const lis = Core.listenCreate({ sr, nfft });
  const win = new Float64Array(nfft);
  for (let i = 0; i < nfft; i++) win[i] = 0.42 - 0.5 * Math.cos(2 * Math.PI * i / nfft) + 0.08 * Math.cos(4 * Math.PI * i / nfft);
  const bins = nfft / 2, hz = sr / nfft, map = [];
  for (let k = 1; k < bins; k++) {
    const f = k * hz; if (f < 100 || f > 2600) continue;
    const midi = 69 + 12 * Math.log2(f / 440), r = Math.round(midi), w = 1 - Math.min(1, Math.abs(midi - r) * 2);
    if (w > 0) map.push([k, ((r % 12) + 12) % 12, w]);
  }
  const re = new Float64Array(nfft), im = new Float64Array(nfft), db = new Float32Array(bins);
  const step = Math.round(hop * sr);
  for (let end = nfft; end <= x.length; end += step) {
    for (let i = 0; i < nfft; i++) { re[i] = x[end - nfft + i] * win[i]; im[i] = 0; }
    fftMag(re, im);
    for (let k = 0; k < bins; k++) { const m = Math.hypot(re[k], im[k]) / nfft; db[k] = m > 0 ? 20 * Math.log10(m) : -1000; }
    const raw = new Array(12).fill(0); let peak = -160;
    for (const [k, pc, w] of map) { const d = db[k]; if (!(d > -160)) continue; if (d > peak) peak = d; raw[pc] += Math.pow(10, d / 20) * w; }
    const t = end / sr;
    const f = { raw, peak, t: t * 1000, db, mag: null, clip: false };
    const lf = lis.frame(f);
    yield { t, f, lf, obs: obsFromEar(lf, raw) };
  }
}
if (process.argv[1] && process.argv[1].endsWith('frames.mjs')) {
  const { x, sr } = readWav(process.argv[2]);
  const t0 = Date.now(); let n = 0, tonal = 0;
  const out = [];
  for (const fr of earFrames(x, sr)) { n++; if (fr.obs.tonal && fr.obs.loud) tonal++; out.push({ t: +fr.t.toFixed(2), p: Array.from(fr.obs.pcs, (v) => +v.toFixed(2)), b: fr.obs.bass, bc: +fr.obs.bassConf.toFixed(2), l: fr.obs.loud ? 1 : 0, o: fr.obs.tonal ? 1 : 0 }); }
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(out));
  console.log('cuadros', n, 'con notas', tonal, 'en', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
