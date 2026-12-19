// textos (uno por línea: id \t texto) → fonemas (números)
import fs from 'fs'; import { textPhones } from '/home/claude/codigo/src/engine/fonemas.js';
const [,, a, b] = process.argv;
fs.writeFileSync(b, JSON.stringify(Object.fromEntries(fs.readFileSync(a, 'utf8').split('\n').filter(Boolean).map((l) => { const [id, t] = l.split('\t'); return [id, textPhones(t).map((x) => x.p)]; }))));
