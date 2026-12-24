/* Ejercicios de una nota a la vez: para calentar la voz y para el bajo. Son patrones de notas; se acomodan al rango de quien canta
   (o al tono que se elija en el bajo). */
import { lineaBajo } from './linea.js';
import { INSTRUMENTS } from '../lib/voicings.js';
import { setting, setSetting } from '../state/store.js';

export const EJERCICIOS = [
  { id: 'rango', tipo: 'voz', t: 'Encuentra tu rango', d: 'Tu nota más grave y la más aguda. Lo demás se acomoda a tu voz.' },
  { id: 'larga', tipo: 'voz', t: 'Nota larga', d: 'Sostén la nota pareja: aire y afinación.', pat: [0], largo: 1.2, hold: 5000 },
  { id: 'cinco', tipo: 'voz', t: 'Cinco notas', d: 'Do Re Mi Fa Sol y de regreso, cada vez un poco más arriba.', pat: [0, 2, 4, 5, 7, 5, 4, 2, 0], largo: 0.36 },
  { id: 'arpegio', tipo: 'voz', t: 'Arpegio', d: 'Do Mi Sol Do: para los saltos.', pat: [0, 4, 7, 12, 7, 4, 0], largo: 0.42 },
  { id: 'saltos', tipo: 'voz', t: 'De tercera en tercera', d: 'Lo que más se usa para la segunda voz.', pat: [0, 4, 2, 5, 4, 7, 5, 2, 0], largo: 0.42 },
  { id: 'escala', tipo: 'voz', t: 'Escala completa', d: 'Ocho notas de subida y de bajada.', pat: [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], largo: 0.36 },
  { id: 'eco', tipo: 'voz', t: 'Repite lo que oyes', d: 'La app inventa una melodía corta y tú la repites. Cada vez más larga.', azar: true, largo: 0.45 },
  { id: 'b-notas', tipo: 'bajo', t: 'Encuentra la nota', d: 'La app pide una nota y la buscas en el mástil.' },
  { id: 'b-mayor', tipo: 'bajo', t: 'Escala mayor', d: 'Con un dedo por traste, de subida y de bajada.' },
  { id: 'b-158', tipo: 'bajo', t: 'Raíz, quinta y octava', d: 'La forma más usada, en los tres acordes de casi toda alabanza.' },
  { id: 'b-camino', tipo: 'bajo', t: 'Caminar de un acorde a otro', d: 'Notas de paso que llevan al acorde que sigue.' },
];
export const ejercicio = (id) => EJERCICIOS.find((e) => e.id === id) || null;

/* ---- la voz de quien canta ---- */
export const TIPOS_VOZ = [{ v: 'h', label: 'Hombre', lo: 45, hi: 64 }, { v: 'm', label: 'Mujer', lo: 55, hi: 74 }, { v: 'n', label: 'Niña o niño', lo: 57, hi: 76 }];
export const rango = () => ({ lo: setting('vozLo') || 45, hi: setting('vozHi') || 64 });
export function guardaRango(lo, hi) { setSetting('vozLo', lo); setSetting('vozHi', hi); setSetting('vozCentro', Math.round(lo + (hi - lo) * 0.55)); }
/** en qué nota empieza cada vuelta: de la más cómoda, subiendo de a medio tono hasta donde alcanza la voz */
export function vueltas(e) {
  const { lo, hi } = rango(), alto = Math.max(...(e.pat || [0])), a = e.id === 'larga' ? Math.round(lo + (hi - lo) * 0.3) : lo + 2, z = Math.max(a, hi - 1 - alto), paso = e.id === 'larga' ? 2 : 1, o = [];
  for (let b = a; b <= z && o.length < 12; b += paso) o.push(b); return o;
}
const MAYOR = [0, 2, 4, 5, 7, 9, 11, 12];
/** melodía corta al azar, en una escala mayor, casi siempre por notas vecinas (como se canta de verdad) */
export function inventa(n, base, rnd = Math.random) { const o = []; let g = [0, 2, 4][Math.floor(rnd() * 3)]; for (let i = 0; i < n; i++) { o.push(base + MAYOR[g]); let s; do { s = Math.round((rnd() - 0.5) * (rnd() < 0.25 ? 6 : 3)); } while (!s || g + s < 0 || g + s > 6); g += s; } o[n - 1] = base + [0, 4, 7][o[n - 1] - base >= 5 ? 2 : o[n - 1] - base >= 2 ? 1 : 0]; if (n > 1 && o[n - 1] === o[n - 2]) o[n - 1] = o[n - 2] === base ? base + 4 : base; return o; }

/* ---- el bajo: notas con su cuerda y su traste ---- */
const S = INSTRUMENTS.bajo.strings;
const q = (s, f) => { while (f < 0 && s > 0) { s--; f += 5; } return { m: S[s] + f, s, f, d: 0.42 }; };
const raizEn = (pc) => { const a = (pc - S[0] % 12 + 12) % 12, b = (pc - S[1] % 12 + 12) % 12; return a >= 1 && a <= 5 ? [0, a] : b <= 5 ? [1, b] : [0, a]; };
export const TONOS_BAJO = [[7, 'Sol'], [0, 'Do'], [2, 'Re'], [4, 'Mi'], [9, 'La'], [5, 'Fa']];
export function notasBajo(id, pc) {
  const [s, f] = raizEn(pc);
  if (id === 'b-mayor') { const U = [[0, 0], [0, 2], [1, -1], [1, 0], [1, 2], [2, -1], [2, 1], [2, 2]].map(([a, b]) => q(s + a, f + b)); return [...U, ...U.slice(0, -1).reverse()]; }
  if (id === 'b-158') return [0, 5, 7, 0].flatMap((iv, i) => { const [s1, f1] = i === 1 && s === 0 ? [1, f] : i === 2 && s === 0 ? [1, f + 2] : i && i < 3 ? (() => { const r = raizEn((pc + iv) % 12); return r; })() : [s, f]; return [q(s1, f1), q(s1 + 1, f1 + 2), q(s1 + 2, f1 + 2), q(s1 + 1, f1 + 2)]; }).concat(q(s, f));
  if (id === 'b-camino') return lineaBajo([['C', 4], ['F', 4], ['G', 4], ['C', 2]].map(([tok, beats]) => ({ tok, beats })), pc, 'camino').flatMap((L, i) => (i === 3 ? L.slice(0, 1) : L)).map((x) => ({ ...x, d: 0.42 }));
  return [];
}
/** una nota al azar en los primeros cinco trastes, distinta de la anterior */
export function notaAlAzar(antes, naturales = true, rnd = Math.random) { for (;;) { const s = Math.floor(rnd() * 4), f = Math.floor(rnd() * 6), m = S[s] + f; if ((!naturales || ![1, 3, 6, 8, 10].includes(m % 12)) && (!antes || m % 12 !== antes.m % 12)) return { m, s, f, d: 0.5 }; } }
