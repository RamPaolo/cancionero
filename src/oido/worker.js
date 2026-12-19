/* El oído, en su propio hilo (así la pantalla nunca se traba y el oído nunca se queda sin escuchar por culpa de la
   pantalla): recibe el sonido del micrófono tal cual y entrega en qué canción y renglón van.
   - cada 40 ms: las 12 notas que suenan → parecido con cada acorde (acordes.js);
   - cada 320 ms (si está descargado): los sonidos de la letra y si hay alguien cantando (modelo propio, ONNX Runtime);
   - el seguidor (seguidor.js) junta todo. */
import * as ort from 'onnxruntime-web/wasm';
import { buildModel } from '../lib/song.js';
import { Seguidor, HZ, DT } from '../engine/seguidor.js';
import { Croma } from '../engine/acordes.js';
import { Rasgos, Remuestreo } from './rasgos.js';
import { leido } from '../engine/fonemas.js';

const NF = 8192, HALF = NF / 2;
let S = null, D = null, dk = null, tk = null, dcur = null, sess = null, feeds0 = null, st = null, busy = false;
let sr = 48000, croma = null, rem = null, ras = null;
let ring = new Float32Array(1 << 17), got = 0;               // sonido reciente (2,7 s)
let nC = 0, sc = [], lv = [];                                // acordes: cuadro siguiente, parecidos y volumen por cuadro
let fr = [], fr0 = 0, pF = [], nP = 0;                       // cuadros de 10 ms pendientes, y resultados de la voz por cuadro
let fed = 0, useP = false, wantP = false, sinceView = 0, slow = 0, msRun = 0;

/* ---------- FFT ---------- */
const COS = new Float64Array(HALF), SIN = new Float64Array(HALF), WIN = new Float32Array(NF), REV = new Uint16Array(NF), re = new Float64Array(NF), im = new Float64Array(NF), db = new Float32Array(HALF);
for (let i = 0; i < HALF; i++) { COS[i] = Math.cos((2 * Math.PI * i) / NF); SIN[i] = -Math.sin((2 * Math.PI * i) / NF); }
for (let i = 0; i < NF; i++) { WIN[i] = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / NF) + 0.08 * Math.cos((4 * Math.PI * i) / NF); let r = 0, x = i; for (let b = 0; b < 13; b++) { r = (r << 1) | (x & 1); x >>= 1; } REV[i] = r; }
function spectrum(end) {
  const M = ring.length - 1;
  for (let i = 0; i < NF; i++) { const j = end - NF + i; re[REV[i]] = j >= 0 ? ring[j & M] * WIN[i] : 0; im[i] = 0; }
  for (let len = 2; len <= NF; len <<= 1) {
    const h = len >> 1, s = NF / len;
    for (let i = 0; i < NF; i += len) for (let k = 0; k < h; k++) { const c = COS[k * s], z = SIN[k * s], a = i + k, b = a + h, br = re[b] * c - im[b] * z, bi = re[b] * z + im[b] * c; re[b] = re[a] - br; im[b] = im[a] - bi; re[a] += br; im[a] += bi; }
  }
  for (let k = 0; k < HALF; k++) { const m = Math.hypot(re[k], im[k]) / NF; db[k] = m > 0 ? 20 * Math.log10(m) : -200; }
  return db;
}

/* ---------- la voz ---------- */
async function loadModel(rt, enc) {
  ort.env.wasm.wasmBinary = rt; ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.logLevel = 'error';
  sess = await ort.InferenceSession.create(new Uint8Array(enc), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  feeds0 = {};
  for (const m of sess.inputMetadata) {
    if (m.name === 'x') continue;
    const d = m.shape.map((x) => (typeof x === 'number' ? x : 1)), n = d.reduce((a, b) => a * b, 1);
    feeds0[m.name] = m.type === 'int64' ? new ort.Tensor('int64', new BigInt64Array(n), d) : new ort.Tensor('float32', new Float32Array(n), d);
  }
  st = { ...feeds0 };
}
async function runVoice() {
  if (!sess || busy) return;
  busy = true;
  try {
    while (useP && fr.length >= 45) {
      if (fr.length > 45 + 220) {                           // el celular no alcanza: se salta un pedazo y sigue al día
        const k = Math.floor((fr.length - 45) / 32) * 32; fr.splice(0, k); for (let i = 0; i < (k / 32) * 8; i++) pF[nP++] = null; slow++; continue;
      }
      const t0 = performance.now(), x = new Float32Array(45 * 80);
      for (let i = 0; i < 45; i++) x.set(fr[i], i * 80);
      const r = await sess.run({ x: new ort.Tensor('float32', x, [1, 45, 80]), ...st });
      for (const k of Object.keys(st)) st[k] = r['n' + k.slice(1)];
      const p = r.p.data, W = r.p.dims[2];
      for (let j = 0; j < 8; j++) pF[nP++] = Float32Array.from(p.subarray(j * W, (j + 1) * W));
      fr.splice(0, 32);
      const ms = performance.now() - t0; msRun = msRun ? msRun * 0.9 + ms * 0.1 : ms;
      advance();
    }
  } catch (e) { postMessage({ t: 'error', error: 'voz: ' + ((e && e.message) || e) }); useP = false; sess = null; }
  busy = false;
}

/* ---------- juntar todo ---------- */
function advance() {
  if (!S) return;
  const lim = useP ? Math.min(nC, nP) : nC;
  for (; fed < lim; fed++) {
    const p = useP ? pF[fed] : null;
    const f = { P: p, C: sc[fed], hay: p && p.length > 36 ? p[36] : -1, level: lv[fed] };
    S.hearFrame(f); if (D) D.hearFrame(f);
    pF[fed] = undefined; if (fed > 40) { sc[fed - 40] = undefined; lv[fed - 40] = undefined; }
  }
}
function view() {
  if (!S) return;
  const now = Math.floor((got / sr) * HZ), Cs = [];
  for (let j = fed; j < nC; j++) Cs.push(sc[j]);
  const r = S.view(Cs, Math.max(0, now - nC) + S.o.ahead);
  // ¿estarán tocando otra que no está en la lista? Con la letra se sabe en unos 5 s (y si sigue segura, la app la pone
  // sola); solo con acordes hay muchas canciones parecidas: se pregunta nada más si la de ahora no calza
  if (D && S.cur) {
    const d = D.view([], 0); let b = null; for (const x of D.songs) if (!b || x.mass > b.mass) b = x;
    const letra = useP && D.letra(), other = d.song && b && b.id === d.song.id && b.mass > 0.97 && (!r.song || d.song.id !== r.song.id) && (letra || r.status !== 'following');
    if (!other) dk = null; else if (!dk || dk.id !== d.song.id) dk = { id: d.song.id, at: got / sr };
    else if (got / sr - dk.at > 2.5) r.otra = { id: dk.id, tr: d.song.tr, pos: d.pos, segura: letra && b.mass > 0.99 && got / sr - dk.at > 6 };
  }
  // ¿suena en otro tono que el de la hoja (cejilla, o la subieron)? Se compara con ese tono; en la pantalla no cambia nada
  if (D && S.cur) {
    if (dcur !== S.cur.id) { dcur = S.cur.id; tk = null; D.tonos(dcur, S.cur.hoja != null ? S.cur.hoja : S.cur.tr); }
    let b = null; for (const x of D.songs) if (!b || x.mass > b.mass) b = x;
    const t = got / sr, o = b && b.id === S.cur.id && b.tr !== S.cur.tr && b.mass > 0.97;
    if (!o) tk = null; else if (!tk || tk.tr !== b.tr) tk = { tr: b.tr, at: t }; else if (t - tk.at > (useP && D.letra() ? 3 : 6)) { S.afina(b.tr, b); tk = null; }
    if (S.cur.hoja != null && S.cur.hoja !== S.cur.tr) r.tono = S.cur.tr - S.cur.hoja;
  }
  r.level = lv.length ? lv[nC - 1] : -100; r.at = got / sr; r.voz = useP; r.ms = Math.round(msRun); r.slow = slow;
  if (useP) { const h = S.heard.slice(-26); let s = '', l = null; for (const [t, z] of h) { if (S.t - t > 5) continue; if (l != null && t - l > 0.45) s += ' '; s += leido(z); l = t; } r.oye = s; }
  postMessage({ t: 'st', r });
}
function feed(x) {
  const M = ring.length - 1;
  for (let i = 0; i < x.length; i++) ring[(got + i) & M] = x[i];
  got += x.length;
  // acordes: el cuadro t va centrado en t·40 ms
  for (;;) {
    const c = Math.round(nC * DT * sr) + HALF; if (c > got) break;
    const f = croma.frame(spectrum(c)); sc[nC] = S ? S.moldes.score(f.c).slice() : null; lv[nC] = f.peak; nC++;
  }
  if (wantP) { for (const f of ras.push(rem.push(x))) fr.push(f); if (useP) runVoice(); else if (fr.length > 400) { fr.splice(0, 160); fr0 += 160; } }
  advance();
  if (got - sinceView >= sr * 0.08) { sinceView = got; view(); }
}
function restart(rate) {
  sr = rate; croma = new Croma(sr, NF); rem = new Remuestreo(sr); ras = new Rasgos();
  ring.fill(0); got = nC = nP = fed = fr0 = sinceView = slow = 0; sc = []; lv = []; fr = []; pF = [];
  if (feeds0) st = { ...feeds0 };
  for (const x of [S, D]) if (x) { x.sil = 0; x.heard = []; x.hear = x.want = 0; x.det = x.o.det; }
}
/** el modelo terminó de prepararse con la canción ya empezada: la voz entra desde aquí */
function join() {
  const j0 = Math.ceil(fed / 8) * 8, k = Math.max(0, j0 * 4 - fr0);
  if (k > fr.length) { setTimeout(join, 50); return; }
  fr.splice(0, k); fr0 += k; st = { ...feeds0 }; for (let j = fed; j < j0; j++) pF[j] = null;
  nP = j0; useP = true; runVoice();
}
let inbox = null;
onmessage = async (e) => {
  const m = e.data;
  switch (m.t) {
    case 'canciones': {
      const lib = m.songs.map((s) => ({ id: s.id, model: buildModel(s) }));
      S = new Seguidor({ library: lib, setlist: m.setlist, medleys: m.medleys, shifts: m.shifts, durs: m.durs, opts: m.opts });
      // un segundo seguidor, más simple, con todas las canciones: se da cuenta si empiezan otra
      D = m.otras ? new Seguidor({ library: lib, setlist: [], medleys: m.medleys, shifts: m.shifts, durs: m.durs, opts: { ...(m.opts || {}), V: [1] } }) : null; dk = tk = dcur = null;
      break;
    }
    case 'modelo':
      try { const t = performance.now(); await loadModel(m.rt, m.enc); postMessage({ t: 'modelo', ok: true, ms: Math.round(performance.now() - t) }); if (wantP && !useP) join(); }
      catch (err) { sess = null; postMessage({ t: 'modelo', ok: false, error: String((err && err.message) || err) }); }
      break;
    case 'empieza':
      restart(m.sr); wantP = !!m.voz; useP = !!(m.voz && sess);
      if (inbox) inbox.onmessage = null;
      inbox = m.port; if (inbox) inbox.onmessage = (q) => feed(q.data);
      break;
    case 'para': useP = wantP = false; if (inbox) { inbox.onmessage = null; inbox.close(); inbox = null; } break;
    case 'pcm': feed(m.x); break;
    case 'actual': if (S) { S.setCurrent(m.id, m.tr || 0, m.pos); dcur = null; view(); } break;
    case 'aqui': if (S) { S.anchor(m.block, m.line, m.oi); view(); } break;
    case 'libre': if (S) { S.free(); view(); } break;
    case 'lista': if (S) S.setSetlist(m.ids); break;
    case 'fijar': if (S) S.lock(m.v); break;
    case 'ritmo': postMessage({ t: 'ritmo', r: S ? S.ritmo() : null }); break;
    default: break;
  }
};
