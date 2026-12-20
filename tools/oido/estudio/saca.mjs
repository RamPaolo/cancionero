// Los sonidos que oye el modelo PUBLICADO (voz.onnx, el mismo del celular), por cuadro de 40 ms, con el mismo camino que
// el hilo del oído: 48 kHz → 16 kHz → 80 bandas → trozos de 320 ms. Uso: node saca.mjs carpeta nombre… (lee nombre_48.wav)
import * as ort from 'onnxruntime-web/wasm';
import fs from 'fs';
import { readWav } from '/home/claude/codigo/test/oido/frames.mjs';
import { Rasgos, Remuestreo } from '/home/claude/codigo/src/oido/rasgos.js';
const [out, ...names] = process.argv.slice(2), MOD = process.env.MOD || '/home/claude/ear/voz.onnx', DIR = process.env.DIR || '/home/claude/ear';
fs.mkdirSync(out, { recursive: true });
ort.env.wasm.wasmBinary = fs.readFileSync('/home/claude/ear/motor.wasm'); ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
const sess = await ort.InferenceSession.create(new Uint8Array(fs.readFileSync(MOD)), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
const feeds0 = {};
for (const m of sess.inputMetadata) { if (m.name === 'x') continue; const d = m.shape.map((x) => (typeof x === 'number' ? x : 1)), n = d.reduce((a, b) => a * b, 1); feeds0[m.name] = m.type === 'int64' ? new ort.Tensor('int64', new BigInt64Array(n), d) : new ort.Tensor('float32', new Float32Array(n), d); }
for (const name of names) {
  const t0 = Date.now(), { x, sr } = readWav(`${DIR}/${name}_48.wav`), rem = new Remuestreo(sr), ras = new Rasgos(), fr = [];
  const tail = new Float32Array(sr * 0.6), all = new Float32Array(x.length + tail.length); all.set(x);
  let st = { ...feeds0 }; const P = [], V = [];
  for (let a = 0; a < all.length; a += 1920) {
    for (const f of ras.push(rem.push(all.slice(a, a + 1920)))) fr.push(f);
    while (fr.length >= 45) {
      const b = new Float32Array(45 * 80); for (let i = 0; i < 45; i++) b.set(fr[i], i * 80);
      const r = await sess.run({ x: new ort.Tensor('float32', b, [1, 45, 80]), ...st });
      for (const k of Object.keys(st)) st[k] = r['n' + k.slice(1)];
      const p = r.p.data, W = r.p.dims[2];
      for (let j = 0; j < 8; j++) { P.push(Float32Array.from(p.subarray(j * W, j * W + 36))); V.push(W > 36 ? p[j * W + 36] : -1); }
      fr.splice(0, 32);
    }
  }
  const O = new Float32Array(P.length * 36); P.forEach((p, i) => O.set(p, i * 36));
  const nm = name.replace(/\//g, '_');
  fs.writeFileSync(`${out}/${nm}.f32`, Buffer.from(O.buffer)); fs.writeFileSync(`${out}/${nm}.voz.f32`, Buffer.from(Float32Array.from(V).buffer));
  console.log(name, P.length, 'cuadros', (x.length / sr).toFixed(1), 's de sonido en', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
