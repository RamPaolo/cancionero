// Junta el motor (ONNX Runtime, sin hilos) y el modelo de la voz en piezas de ~2 MB para que se bajen sin sustos:
//   node tools/oido/empacar.mjs modelo.int8.onnx   → .cache/oido/<versión>/{indice.json, p00.bin…}  (la versión es VER de src/oido/descarga.js:
//   al cambiar el modelo, subirla ahí y dejar la anterior en ANTES, así el celular sigue con la vieja mientras baja la nueva)
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import crypto from 'crypto';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), VER = /export const VER = '(\w+)'/.exec(fs.readFileSync(path.join(ROOT, 'src/oido/descarga.js'), 'utf8'))[1], OUT = path.join(ROOT, '.cache/oido', VER), N = 2 * 1048576;
const files = [['motor.wasm', path.join(ROOT, 'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm')], ['voz.onnx', process.argv[2]]];
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const parts = [], archivos = []; let off = 0;
for (const [nombre, f] of files) { const z = zlib.gzipSync(fs.readFileSync(f), { level: 9 }); parts.push(z); archivos.push({ nombre, desde: off, largo: z.length, entero: fs.statSync(f).size }); off += z.length; }
const all = Buffer.concat(parts), piezas = [];
for (let i = 0, k = 0; i < all.length; i += N, k++) { const b = all.subarray(i, i + N), h = crypto.createHash('sha256').update(b).digest('hex').slice(0, 16), f = `p${String(k).padStart(2, '0')}-${h.slice(0, 6)}.bin`; fs.writeFileSync(path.join(OUT, f), b); piezas.push({ f, n: b.length, h }); }
fs.writeFileSync(path.join(OUT, 'indice.json'), JSON.stringify({ v: VER, total: all.length, archivos, piezas }));
console.log(piezas.length, 'piezas,', (all.length / 1048576).toFixed(1), 'MB;', archivos.map((a) => `${a.nombre} ${(a.largo / 1048576).toFixed(1)} MB`).join(', '));
