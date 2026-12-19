// Evalúa el seguidor nuevo con las grabaciones reales: node evalj.mjs <carpeta de fonemas> [json de opciones] nombres…
import fs from 'fs';
import { buildModel } from '/home/claude/codigo/src/lib/song.js';
import { Seguidor, HZ } from '/home/claude/codigo/src/engine/seguidor.js';
import { Croma } from '/home/claude/codigo/src/engine/acordes.js';
import { readWav } from '/home/claude/codigo/test/oido/frames.mjs';
const book = JSON.parse(fs.readFileSync('/home/claude/codigo/data/canciones.json'));
export const LIB = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
const TRUTH = JSON.parse(fs.readFileSync('/home/claude/ear/truth.json'));
// FFT real (8192, Blackman) → dB, como el AnalyserNode
const N = 8192, COS = new Float64Array(N / 2), SIN = new Float64Array(N / 2), WIN = new Float64Array(N), REV = new Uint32Array(N);
for (let i = 0; i < N / 2; i++) { COS[i] = Math.cos((2 * Math.PI * i) / N); SIN[i] = -Math.sin((2 * Math.PI * i) / N); }
for (let i = 0; i < N; i++) { WIN[i] = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / N) + 0.08 * Math.cos((4 * Math.PI * i) / N); let r = 0, x = i; for (let b = 0; b < 13; b++) { r = (r << 1) | (x & 1); x >>= 1; } REV[i] = r; }
const re = new Float64Array(N), im = new Float64Array(N);
export function specDb(x, end, db) {
  for (let i = 0; i < N; i++) { const j = end - N + i; re[REV[i]] = j >= 0 ? x[j] * WIN[i] : 0; im[i] = 0; }
  for (let len = 2; len <= N; len <<= 1) { const h = len >> 1, st = N / len; for (let i = 0; i < N; i += len) for (let k = 0; k < h; k++) { const c = COS[k * st], s = SIN[k * st], a = i + k, b = a + h, br = re[b] * c - im[b] * s, bi = re[b] * s + im[b] * c; re[b] = re[a] - br; im[b] = im[a] - bi; re[a] += br; im[a] += bi; } }
  for (let k = 0; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]) / N; db[k] = m > 0 ? 20 * Math.log10(m) : -200; }
  return db;
}
const cache = new Map();
/** croma cada 40 ms: cuadro t ↔ sonido centrado en t/25 s */
export function cromas(wav) {
  if (cache.has(wav)) return cache.get(wav);
  const f = wav.replace('.wav', '.croma.json');
  if (fs.existsSync(f)) { const r = JSON.parse(fs.readFileSync(f)); cache.set(wav, r); return r; }
  const { x, sr } = readWav(wav), C = new Croma(sr, N), db = new Float32Array(N / 2), out = [], T = Math.floor((x.length / sr) * HZ);
  for (let t = 0; t < T; t++) { const r = C.frame(specDb(x, Math.round((t / HZ) * sr) + N / 2, db)); out.push({ c: Array.from(r.c, (v) => +v.toFixed(4)), p: +r.peak.toFixed(1) }); }
  fs.writeFileSync(f, JSON.stringify(out)); cache.set(wav, out); return out;
}
export function phones(dir, name) {
  const f = `${dir}/${name}.f32`; if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f); return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
}
export function okLines(segs, t) {
  for (const g of segs) if (t >= g.s && t <= g.e) return [g.line];
  for (let i = 0; i + 1 < segs.length; i++) if (t > segs[i].e && t < segs[i + 1].s) return [segs[i].line, segs[i + 1].line];
  return null;
}
export function run(name, dir, opts = {}, { useP = true, useC = true, sid = null, verbose = false } = {}) {
  const T = TRUTH[name], id = sid || T.song, cr = cromas(`/home/claude/ear/${name}_48.wav`), P = useP ? phones(dir, name) : null;
  const S = new Seguidor({ library: LIB, opts }); S.setCurrent(id, 0);
  let n = 0, ok = 0, near = 0, ll = 0, moves = 0, back = 0, last = -1; const log = []; let sc = null; const p36 = new Float64Array(36);
  for (let t = 0; t < cr.length; t++) {
    let p = null; if (P && (t + 1) * 36 <= P.length) { for (let z = 0; z < 36; z++) p36[z] = P[t * 36 + z]; p = p36; }
    sc = useC ? S.moldes.score(cr[t].c, sc) : null;
    if (S.pre) S.pre(p);
    ll += S.step(p, sc, false); S.t += 1 / HZ;
    const s = S.cur, b = S.best(s), line = s.c.inst[b.q].line;
    if (b.q !== last) { if (last >= 0 && b.q !== last + 1) back++; moves++; last = b.q; if (verbose) log.push(`${(t / HZ).toFixed(1)}:L${line}${b.p < 0.6 ? '?' : ''}`); }
    const g = okLines(T.segs, t / HZ); if (!g) continue;
    n++; if (g.includes(line)) ok++; else if (g.some((x) => Math.abs(x - line) <= 1)) near++;
  }
  return { ok: ok / n, near: (ok + near) / n, ll: ll / cr.length, back, log };
}
if (process.argv[1].endsWith('evalj.mjs')) {
  const [dir, oj, ...names] = process.argv.slice(2), opts = JSON.parse(oj || '{}');
  const NM = names.length ? names : ['mp', 'vf1', 'vf2', 'nh', 'nhA', 'vaA'];
  for (const n of NM) {
    const f = (r) => `${(100 * r.ok).toFixed(0)}/${(100 * r.near).toFixed(0)} (saltos ${r.back})`;
    const A = run(n, dir, opts, { useP: false }), B = run(n, dir, opts, { useC: false }), C = run(n, dir, opts, { verbose: true });
    console.log(n.padEnd(4), 'acordes', f(A), '| voz', f(B), '| juntos', f(C)); if (process.env.VER) console.log('   ', C.log.join(' '));
  }
}
