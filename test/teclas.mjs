// qué teclas muestra la app en cada acorde de una canción (para fabricar el sonido de las pruebas):  node test/teclas.mjs s08 4
import fs from 'node:fs'; import { buildModel } from '../src/lib/song.js'; import { practiceSteps } from '../src/engine/steps.js'; import { closeVoicing } from '../src/lib/music.js';
const [id, n, pul] = process.argv.slice(2), s = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url))).songs.find((x) => x.id === id), st = practiceSteps(buildModel(s)); let p = null;
if (pul) console.log(JSON.stringify(st.slice(0, +n).map((x) => [x.beats, 28 + ((((closeVoicing(x.tok).left % 12) - 4) + 12) % 12)])));          // para «Ritmo»: [pulsos, nota del bajo]
else console.log(JSON.stringify(st.slice(0, +n).map((x) => { if (!p || p.t !== x.tok) p = { t: x.tok, v: closeVoicing(x.tok, p && p.v) }; return [p.v.left, ...p.v.right]; })));
