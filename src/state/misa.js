/* La misa: sus momentos (Entrada, Perdón, Ofertorio…) y qué cantos van en cada uno. Lo que se elige se recuerda: la próxima vez,
   los cantos que más se usan en ese momento salen primero, aunque en el cancionero no estén marcados para él. */
import { signal, effect } from '@preact/signals';
import { load, save, songs, songById, massParts, favorites } from './store.js';
import { misaDeAhora } from '../lib/liturgy.js';

export const usoMisa = signal(load('misaUso', {}));             // momento → {canción: {n: veces, at}}
effect(() => save('misaUso', usoMisa.value));
export function anotaUso(part, id) {
  if (!part || !id) return; const u = usoMisa.value, m = u[part] || {}, x = m[id] || { n: 0 };
  usoMisa.value = { ...u, [part]: { ...m, [id]: { n: x.n + 1, at: Date.now() } } };
}
export const momento = (id) => massParts.value.find((x) => x.id === id) || null;
export const nombreMomento = (id) => { if (!id) return ''; const p = momento(id); return p ? p.name : id; };
/** cantos para un momento: los que más usó ahí, y los marcados en el cancionero */
export function cantosDe(part) {
  const u = usoMisa.value[part] || {}, L = songs.value.filter((s) => !s.draft && ((s.mass || []).includes(part) || u[s.id]));
  return L.map((s, k) => [s, u[s.id] ? u[s.id].n : 0, k]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map((x) => x[0]);
}
/** la misa de hoy, vacía: todos los momentos en orden. no: los que hoy no van (el Gloria en Adviento…), que igual se pueden tocar */
export function misaVacia() {
  const h = misaDeAhora();
  return { id: null, name: 'Misa' + (h.dia && h.dia !== 'Domingo' ? ' · ' + h.dia : ''), kind: 'misa', misa: h.kind, hint: h.hint,
    items: massParts.value.map((p) => ({ part: p.id, songId: null, ...((p.id === 'gloria' && !h.gloria) || (p.id === 'aleluya' && !h.aleluya) ? { no: true } : null) })) };
}
/** ¿está en quechua? (marcada así, o por sus palabras) */
const QU = /\b(tayta\w*|apu\w*|hanaq|kusi\w*|sumaq\w*|ancha|kanki|qespi\w*|khuya\w*|mama\w*yku|yupaycha\w*|dios(?:ni|pa|manta)\w*|\w+(?:chis|nchis|yku|kuna|niyki|nchik))\b/gi;
const cacheQ = new Map();
export function esQuechua(s) {
  if (s.lang) return s.lang === 'qu'; const k = s.id + ':' + (s.src || '').length; if (cacheQ.has(k)) return cacheQ.get(k);
  const t = (s.src || '').replace(/\[[^\]]*\]/g, '').replace(/^[#!>].*$/gm, ''), n = (t.match(/[a-záéíóúñ]{3,}/gi) || []).length, r = n > 0 && (t.match(QU) || []).length / n > 0.15;
  cacheQ.set(k, r); return r;
}
/** los filtros para elegir un canto: [{v, label, lista}] (solo los que tienen algo) */
export function filtros(part) {
  const A = songs.value.filter((s) => !s.draft), p = part && momento(part), L = [];
  if (part) { const c = cantosDe(part); if (c.length) L.push({ v: 'momento', label: p ? p.name : 'Este momento', lista: c }); }
  const misa = A.filter((s) => s.mass && s.mass.length); if (misa.length) L.push({ v: 'misa', label: 'De misa', lista: misa });
  L.push({ v: 'todas', label: 'Todas', lista: A });
  const q = A.filter(esQuechua); if (q.length) L.push({ v: 'quechua', label: 'Quechua', lista: q });
  const f = favorites.value.map((id) => songById.value.get(id)).filter(Boolean); if (f.length) L.push({ v: 'fav', label: 'Favoritas', lista: f });
  return L;
}
