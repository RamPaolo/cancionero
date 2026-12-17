// Gramática para el reconocedor de voz (Vosk): todos los renglones de todas las canciones (en minúsculas, sin
// signos) y todas sus palabras sueltas. Uso: node test/oido/gramatica.mjs [extra.txt ...] > gramatica.json
import fs from 'fs';
import { buildModel, lineText } from '../../src/lib/song.js';
import { grammarFor } from '../../src/engine/lyrics.js';
const book = JSON.parse(fs.readFileSync(new URL('../../data/canciones.json', import.meta.url)));
const songs = book.songs.filter((s) => !s.draft);
const extra = process.argv.slice(2).map((f) => ({ id: 'x:' + f, src: fs.readFileSync(f, 'utf8') }));
const models = songs.concat(extra).map((s) => buildModel(s));
process.stdout.write(JSON.stringify(grammarFor(models)));
