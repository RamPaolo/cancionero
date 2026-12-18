// Saca la lista de palabras que conoce el reconocedor de voz (está guardada dentro del modelo, en graph/Gr.fst) y la
// deja en .cache/oido/palabras.txt (una por renglón). La app la usa para cantar con piezas conocidas las palabras que el
// reconocedor no conoce («lléname» → «llena me», «alábale» → «alaba le»). Uso: node tools/oido/palabras.mjs
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TGZ = path.join(ROOT, '.cache/oido/modelo-es.tar.gz');
const OUT = path.join(ROOT, '.cache/oido/palabras.txt');
export function extraer() {
  const tar = zlib.gunzipSync(fs.readFileSync(TGZ));
  let p = 0, fst = null;
  while (p + 512 <= tar.length) {
    const name = tar.toString('utf8', p, p + 100).replace(/\0.*$/s, '');
    if (!name) break;
    const size = parseInt(tar.toString('ascii', p + 124, p + 136).replace(/\0.*$/s, '').trim() || '0', 8);
    if (/\/graph\/Gr\.fst$/.test(name)) { fst = tar.subarray(p + 512, p + 512 + size); break; }
    p += 512 + Math.ceil(size / 512) * 512;
  }
  if (!fst) throw new Error('no encontré graph/Gr.fst en el modelo');
  // encabezado de OpenFst: magia, tipo, tipo de arco, versión, banderas, propiedades, inicio, estados, arcos; luego la
  // tabla de símbolos de entrada (las palabras)
  let q = 4;
  const str = () => { const n = fst.readInt32LE(q); const s = fst.toString('utf8', q + 4, q + 4 + n); q += 4 + n; return s; };
  str(); str(); q += 8 + 32;
  if (fst.readInt32LE(q) !== 2125658996) throw new Error('formato de símbolos inesperado');
  q += 4; str(); q += 8;
  const size = Number(fst.readBigInt64LE(q)); q += 8;
  const words = [];
  for (let i = 0; i < size; i++) { const s = str(); q += 8; if (/^[\p{L}']+$/u.test(s)) words.push(s); }
  return words;
}
if (process.argv[1] && process.argv[1].endsWith('palabras.mjs')) {
  const w = extraer();
  fs.writeFileSync(OUT, w.join('\n') + '\n');
  console.log('palabras del reconocedor:', w.length, '→', path.relative(ROOT, OUT));
}
