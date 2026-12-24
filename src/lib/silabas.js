/* Dónde empieza cada sílaba (español, y alcanza para el quechua): para poner los acordes en su lugar al tocar una letra */
const V = 'aeiouáéíóúüAEIOUÁÉÍÓÚÜ', FUERTE = 'aeoáéíóúAEOÁÉÍÓÚ', JUNTAS = /^(?:[pbcgfkt]r|dr|[pbcgfk]l|ch|ll|rr|sh|ph)$/i;
const esV = (c) => V.includes(c), letra = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/;
/** posiciones (dentro de la palabra) donde empieza cada sílaba: «importa» → [0, 2, 5] */
export function silabasDe(w) {
  const n = w.length, nuc = [];                               // núcleos: [desde, hasta)
  for (let i = 0; i < n;) {
    const c = w[i], qu = (c === 'u' || c === 'U') && i > 0 && /[qg]/i.test(w[i - 1]) && /[eiéí]/i.test(w[i + 1] || '');     // «que», «gui»: esa u no suena
    if (qu || !(esV(c) || (/y/i.test(c) && !esV(w[i + 1] || '') && (i === n - 1 || !letra.test(w[i + 1]))))) { i++; continue; }
    let j = i + 1; while (j < n && (esV(w[j]) || (/y/i.test(w[j]) && !(w[j + 1] && letra.test(w[j + 1])))) && !(FUERTE.includes(w[j - 1]) && FUERTE.includes(w[j]))) j++;       // dos fuertes, o una débil con tilde: aparte
    nuc.push([i, j]); i = j;
  }
  const out = [0];
  for (let k = 1; k < nuc.length; k++) {
    const a = nuc[k - 1][1], b = nuc[k][0]; let q = b;       // consonantes entre los dos núcleos
    const con = w.slice(a, b), u = /[qg]u$/i.test(con) ? 2 : 0, c = con.length - u;
    if (con.length === 0) q = b; else if (u) q = b - 2; else if (c === 1) q = a; else q = JUNTAS.test(con.slice(-2)) ? b - 2 : b - 1;
    if (q > out[out.length - 1]) out.push(q);
  }
  return out;
}
/** posiciones donde empieza cada sílaba en un renglón entero */
export function inicios(text) {
  const out = [], re = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g; let m;
  while ((m = re.exec(text))) for (const p of silabasDe(m[0])) out.push(m.index + p);
  return out;
}
