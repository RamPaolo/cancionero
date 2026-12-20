// qué sonidos oyó el modelo, con el tiempo: node oye.mjs carpeta nombre [desde hasta]
import fs from 'fs'; import { FON, leido } from '/home/claude/codigo/src/engine/fonemas.js';
const [dir, n, a = 0, b = 1e9] = process.argv.slice(2); const B = fs.readFileSync(`${dir}/${n}.f32`), P = new Float32Array(B.buffer, B.byteOffset, B.length / 4), H = fs.readFileSync(`${dir}/${n}.voz.f32`), V = new Float32Array(H.buffer, H.byteOffset, H.length / 4);
let last = 0, lt = -9, line = '', t0 = null; const T = P.length / 36;
for (let t = 0; t < T; t++) { const s = t / 25; if (s < +a || s > +b) continue; let z = 0; for (let i = 1; i < 36; i++) if (P[t * 36 + i] > P[t * 36 + z]) z = i; if (z && z !== last) { if (s - lt > 0.5) { if (line) console.log(t0.toFixed(1).padStart(6), line); line = ''; t0 = s; } line += leido(z); lt = s; } last = z; }
if (line) console.log(t0.toFixed(1).padStart(6), line);
