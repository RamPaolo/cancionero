// junta las piezas publicadas del oído (oido/vN) → voz.onnx y motor.wasm, para medir con lo mismo que corre en el celular:  node une.mjs carpeta_vN salida.onnx
import fs from 'fs'; import zlib from 'zlib'; const [d, out] = process.argv.slice(2), ix = JSON.parse(fs.readFileSync(d + '/indice.json')), all = Buffer.concat(ix.piezas.map((p) => fs.readFileSync(d + '/' + p.f)));
for (const f of ix.archivos) { const b = zlib.gunzipSync(all.subarray(f.desde, f.desde + f.largo)); fs.writeFileSync(f.nombre === 'voz.onnx' ? out : f.nombre, b); console.log(f.nombre, b.length); }
