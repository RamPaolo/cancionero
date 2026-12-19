/* De la letra a los sonidos (fonemas del castellano), para comparar lo que se canta con la letra escrita.
   Usa los mismos símbolos que el oído de la voz: diptongos juntos (ai, au, ei, eu, oi, ou, wa, we, wi, wo), «ʝ» para la
   i/y con vocal («Dios» → d ʝ o s), z/ce/ci → θ, b/v → b, rr → r, r suave → ɾ. Palabras en quechua o hebreo: como se leen. */
export const FON = ['<eps>', '<UNK>', 'a', 'ai', 'au', 'b', 'd', 'e', 'ei', 'eu', 'f', 'g', 'i', 'k', 'l', 'm', 'n', 'o', 'oi', 'ou', 'p', 'r', 's', 't', 't͡ʃ', 'u', 'wa', 'we', 'wi', 'wo', 'x', 'ɲ', 'ɾ', 'ʎ', 'ʝ', 'θ'];
const ID = Object.fromEntries(FON.map((p, i) => [p, i]));
export const fonId = (p) => ID[p];
/** en el Perú suenan igual: la z/ce/ci como s, y la ll (casi siempre) como y. Para comparar, cuentan como el mismo sonido */
export const IGUAL = Uint8Array.from(FON, (p, i) => (p === 'θ' ? ID.s : p === 'ʎ' ? ID['ʝ'] : i));
const VOW = new Set(['a', 'e', 'i', 'o', 'u']);
const STRONG = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

/** palabra → [{p: fonema, i: posición de la letra donde empieza}] */
export function wordPhones(word) {
  const w = String(word || '').toLowerCase().normalize('NFC').replace(/[àâä]/g, 'a').replace(/[èêë]/g, 'e').replace(/[ìîï]/g, 'i').replace(/[òôö]/g, 'o').replace(/[ùû]/g, 'u');
  // 1) letras → consonantes y vocales sueltas (v: vocal; s: con tilde en i/u, que rompe el diptongo)
  const out = [];
  const push = (p, i, x) => out.push({ p, i, ...x });
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = w[i + 1] || '', n2 = w[i + 2] || '';
    const isV = (x) => /[aeiouáéíóúü]/.test(x);
    if (STRONG[c] || VOW.has(c) || c === 'ü') { push(c === 'ü' ? 'u' : STRONG[c] || c, i, { v: 1, s: c === 'í' || c === 'ú' }); continue; }
    switch (c) {
      case 'b': case 'v': push('b', i); break;
      case 'c': if (n === 'h') { push('t͡ʃ', i); i++; } else if (/[eiéí]/.test(n)) push('θ', i); else push('k', i); break;
      case 'ç': case 'z': push('θ', i); break;
      case 'd': case 'f': case 'k': case 'm': case 'n': case 'p': case 't': push(c, i); break;
      case 'g':
        if (n === 'u' && /[eiéí]/.test(n2)) { push('g', i); i++; }
        else if (/[eiéí]/.test(n)) push('x', i); else push('g', i);
        break;
      case 'h': if (i > 0 && w[i - 1] === 's') break; break;           // muda (y «sh» ≈ s)
      case 'j': push('x', i); break;
      case 'l': if (n === 'l') { push('ʎ', i); i++; } else push('l', i); break;
      case 'ñ': push('ɲ', i); break;
      case 'q': push('k', i); if (n === 'u' && /[eiéí]/.test(n2)) i++; break;
      case 'r':
        if (n === 'r') { push('r', i); i++; } else if (i === 0 || /[nls]/.test(w[i - 1])) push('r', i); else push('ɾ', i);
        break;
      case 's': push('s', i); break;
      case 'w': push('u', i, { v: 1 }); break;
      case 'x': push('k', i); push('s', i); break;
      case 'y': if (isV(n)) push('ʝ', i); else push('i', i, { v: 1 }); break;
      default: break;
    }
  }
  // 2) diptongos
  const res = [];
  for (let k = 0; k < out.length; k++) {
    const a = out[k], b = out[k + 1], c = out[k + 2];
    if (a.v && b && b.v) {
      const weakA = (a.p === 'i' || a.p === 'u') && !a.s, weakB = (b.p === 'i' || b.p === 'u') && !b.s;
      if (a.p === 'u' && weakA && b.p !== 'u') {                         // «cuatro», «bueno», «muy»
        if (b.p === 'i' && !c) { res.push({ p: 'u', i: a.i }, { p: 'ʝ', i: b.i }); k++; continue; }
        res.push({ p: 'w' + b.p, i: a.i }); k++; continue;
      }
      if (a.p === 'i' && weakA && b.p !== 'i') { res.push({ p: 'ʝ', i: a.i }); continue; }   // «Dios», «gloria», «viuda»
      if (!weakA && weakB && !(c && c.v && !c.s && b.p === 'i' && false) && ID[a.p + b.p] != null) { res.push({ p: a.p + b.p, i: a.i }); k++; continue; }  // «hay», «rey», «causa»
    }
    const pr = res[res.length - 1];
    if (a.v && pr && pr.p === a.p && pr.i === a.i - 1) continue;          // «aa», «ee»: una sola
    res.push({ p: a.p, i: a.i });
  }
  return res.filter((x) => ID[x.p] != null);
}
/** texto de un renglón → fonemas con la palabra y la letra donde caen: [{p (número), w (palabra), i (posición en el texto)}] */
export function textPhones(text) {
  const t = String(text || '');
  const out = [];
  let wi = 0;
  const re = /[\p{L}\p{M}'’]+/gu;
  let m;
  while ((m = re.exec(t))) {
    const ph = wordPhones(m[0].replace(/['’]/g, ''));
    if (!ph.length) continue;
    ph.forEach((x) => out.push({ p: ID[x.p], w: wi, i: m.index + x.i }));
    wi++;
  }
  return out;
}
export const phonesStr = (ps) => ps.map((x) => FON[typeof x === 'number' ? x : x.p]).join(' ');
/* los sonidos escritos como se leen en castellano (para mostrar «lo que oye») */
const LEE = { 'ʝ': 'i', 'θ': 'c', 'ɾ': 'r', 'r': 'rr', 'ʎ': 'll', 'ɲ': 'ñ', 't͡ʃ': 'ch', x: 'j', k: 'c', wa: 'ua', we: 'ue', wi: 'ui', wo: 'uo' };
export const leido = (z) => LEE[FON[z]] || FON[z];
