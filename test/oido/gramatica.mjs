// Gramática para el reconocedor de voz (Vosk): todos los renglones de todas las canciones (en minúsculas, sin
// signos) y todas sus palabras sueltas; las palabras que el reconocedor no conoce van en piezas (tools/oido/palabras.txt).
// Uso: [JOIN=juntar.json] node test/oido/gramatica.mjs [extra.txt ...] > gramatica.json
import fs from 'fs';
import { buildModel, lineText } from '../../src/lib/song.js';
import { grammarParts } from '../../src/engine/lyrics.js';
const book = JSON.parse(fs.readFileSync(new URL('../../data/canciones.json', import.meta.url)));
const songs = book.songs.filter((s) => !s.draft);
const extra = process.argv.slice(2).map((f) => ({ id: 'x:' + f, src: fs.readFileSync(f, 'utf8') }));
const models = songs.concat(extra).map((s) => buildModel(s));
const VOC = new URL('../../tools/oido/palabras.txt', import.meta.url);
const vocab = process.env.NOVOCAB || !fs.existsSync(VOC) ? null : new Set(fs.readFileSync(VOC, 'utf8').split('\n').filter(Boolean));
const g = grammarParts(models, vocab);
if (process.env.JOIN) fs.writeFileSync(process.env.JOIN, JSON.stringify(g.join));
process.stdout.write(JSON.stringify(g.grammar));
