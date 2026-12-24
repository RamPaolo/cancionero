/* Cambiar una canción renglón por renglón (lo usa el editor). Un renglón es su letra y sus LUGARES: en cada uno van uno o varios
   acordes, como en el cancionero de Paolo: «E (A)» = E la primera vuelta y A la segunda; «(A B7) (A)» = una salida para cada vuelta. */
import { isChordTok } from './music.js';
import { inicios } from './silabas.js';

/** renglón → {tipo, prefijo, text, lug: [{pos, tok}]} (tok: lo que va entre corchetes) */
export function partes(raw) {
  const tipo = raw[0] === '#' ? 'rotulo' : raw[0] === '>' ? 'nota' : raw[0] === '!' ? 'acordes' : raw.trim() ? 'letra' : 'blanco';
  if (tipo === 'rotulo' || tipo === 'nota') return { tipo: tipo === 'rotulo' && !raw.replace(/^#\s*/, '') ? 'cierre' : tipo, prefijo: raw[0] + ' ', text: raw.replace(/^[#>]\s?/, ''), lug: [] };
  const prefijo = tipo === 'acordes' ? '! ' : '', body = prefijo ? raw.replace(/^!\s?/, '') : raw, lug = [], re = /\[([^\]]*)\]/g; let text = '', last = 0, m;
  while ((m = re.exec(body))) {
    text += body.slice(last, m.index); last = re.lastIndex; const u = lug[lug.length - 1];
    if (u && u.pos === text.length && !prefijo) u.tok += ' ' + m[1].trim(); else lug.push({ pos: text.length, tok: m[1].trim() });
  }
  return { tipo, prefijo, text: text + body.slice(last), lug };
}
export function une(p) {
  if (p.tipo === 'cierre') return '#'; if (p.tipo === 'rotulo' || p.tipo === 'nota') return p.prefijo + p.text;
  let out = '', last = 0;
  for (const c of p.lug.filter((x) => x.tok).sort((a, b) => a.pos - b.pos)) { const q = Math.min(c.pos, p.text.length); out += p.text.slice(last, q) + '[' + c.tok + ']'; last = q; }
  return p.prefijo + out + p.text.slice(last);
}
/** «E (A) (B7)» → [['E'], ['A'], ['B7']]: lo de afuera, y cada paréntesis. Lo que no es acorde (x2…) queda donde estaba */
export function leeLugar(tok) {
  const G = [[]]; let ab = false;
  for (const t of String(tok || '').split(/[\s,]+/).filter(Boolean)) {
    const rep = /^\(?[xX]\d+\)?$/.test(t); if (!rep && t[0] === '(') { G.push([]); ab = true; }
    const x = rep ? t : t.replace(/^\(/, '').replace(/\)$/, ''); if (x) (ab && !rep ? G[G.length - 1] : G[0]).push(x);
    if (!rep && /\)$/.test(t)) ab = false;
  }
  return G.filter((g, k) => !k || g.length);
}
export const escribeLugar = (G) => G.map((g, k) => (g.length ? (k ? '(' + g.join(' ') + ')' : g.join(' ')) : '')).filter(Boolean).join(' ');
/** pone (o cambia, o quita con tok vacío) lo que va en un lugar */
export function ponEn(raw, pos, tok) {
  const p = partes(raw); p.lug = p.lug.filter((c) => c.pos !== pos); if (tok) p.lug.push({ pos, tok }); return une(p);
}
/** corre un lugar d letras; si llega a donde hay otro, se juntan. → [renglón, pos nueva] */
export function corre(raw, pos, d) {
  const p = partes(raw), c = p.lug.find((x) => x.pos === pos), q = Math.max(0, Math.min(p.text.length, pos + d)); if (!c || q === pos) return [raw, pos];
  const o = p.lug.find((x) => x !== c && x.pos === q); if (o) { o.tok = d < 0 ? o.tok + ' ' + c.tok : c.tok + ' ' + o.tok; p.lug = p.lug.filter((x) => x !== c); } else c.pos = q;
  return [une(p), q];
}
const pela = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** cambia la letra de un renglón sin perder los acordes: cada uno se queda con su sílaba (se busca dónde quedó cada letra) */
export function cambiaLetra(raw, nueva) {
  const p = partes(raw), b = String(nueva).replace(/\n/g, ' '), a = p.text; if (!p.lug.length || a === b) return une({ ...p, text: b });
  const A = [...a].map(pela), B = [...b].map(pela), n = A.length, m = B.length, C = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));      // lo más largo en común, letra por letra
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) C[i][j] = A[i] === B[j] ? C[i + 1][j + 1] + 1 : Math.max(C[i + 1][j], C[i][j + 1]);
  const va = new Array(n + 1).fill(-1); va[n] = m; for (let i = 0, j = 0; i < n && j < m;) { if (A[i] === B[j]) va[i++] = j++; else if (C[i + 1][j] >= C[i][j + 1]) i++; else j++; }
  for (let i = n - 1; i >= 0; i--) if (va[i] < 0) va[i] = i > 0 && va[i - 1] >= 0 ? va[i - 1] + 1 : va[i + 1];
  p.lug = p.lug.map((c) => ({ ...c, pos: c.pos === 0 && va[0] > m ? 0 : Math.max(0, Math.min(m, va[c.pos])) })); p.text = b;
  const J = []; for (const c of p.lug) { const o = J.find((x) => x.pos === c.pos); if (o) o.tok += ' ' + c.tok; else J.push(c); } p.lug = J;
  return une(p);
}
/** «Intro: Dm C (Bb)» ↔ «! Intro: [Dm] [C] ([Bb])»: los acordes sueltos se escriben sin corchetes */
export const sueltosDe = (raw) => raw.replace(/^!\s?/, '').replace(/\[([^\]]*)\]/g, '$1');
export function sueltosA(t) {
  const k = t.indexOf(':'), pre = k >= 0 ? t.slice(0, k + 1) : '', res = t.slice(pre.length);
  return '! ' + pre + res.replace(/[^\s()]+/g, (w) => (isChordTok(w) ? '[' + w + ']' : w));
}

/** los acordes de un renglón, llevados a otro con la misma melodía: sílaba por sílaba (contando desde el final los del final) */
export function copiaAcordes(de, a) {
  const D = partes(de), A = partes(a), sd = inicios(D.text), sa = inicios(A.text); if (!D.lug.length || !sa.length || A.tipo !== 'letra') return a;
  A.lug = [];
  for (const c of D.lug) {
    let k = -1; for (let i = 0; i < sd.length; i++) if (sd[i] <= c.pos) k = i;
    const fuera = c.pos > (sd.length ? sd[sd.length - 1] : 0) + 6 || /^\s*(\(\s*[xX]\s*\d+\s*\))?\s*$/.test(D.text.slice(c.pos)); let pos;
    if (fuera && c.pos > 0) { const m = /\s*(\(\s*[xX]\s*\d+\s*\))?\s*$/.exec(A.text); pos = m && m[1] ? A.text.indexOf('(', m.index) : A.text.length; }
    else { const r = sd.length - 1 - k, i = sd.length === sa.length ? k : k < sd.length / 2 ? Math.min(k, sa.length - 1) : Math.max(0, sa.length - 1 - r); pos = sa[Math.max(0, i)]; }
    const o = A.lug.find((x) => x.pos === pos); if (o) o.tok += ' ' + c.tok; else A.lug.push({ pos, tok: c.tok });
  }
  return une(A);
}
/** ¿se entiende todo lo que se escribió en un lugar? */
export const lugarValido = (tok) => { const G = leeLugar(tok); return G.flat().length > 0 && G.flat().every((x) => isChordTok(x) || /^[xX]\d+$/.test(x.replace(/[()]/g, ''))); };
