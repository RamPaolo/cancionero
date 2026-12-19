/* Hoja de letras para todos, con el dibujo de Paolo tal cual (banda roja, cinta con «Autor» y «Nota», enredadera de
   notas que sigue en la tira del marco derecho, «Sgte canción» con su letrero y Jesús con el cordero apoyado en el marco).

   v6 (pedido del 17 dic, noche): la hoja es UNA página larga que se desliza entera con el dedo (como los logros de
   Plantas vs. Zombies): arriba la banda, en medio la letra con solo el borde izquierdo y la tira de nubes a la derecha,
   y al final Jesús con el cordero y «Sgte canción». Si la canción es corta, entra en la pantalla con Jesús abajo.
   La letra usa también el hueco a la izquierda de la cabeza de Jesús (como en el dibujo: «Sanidad divina,») y rodea
   las notas de la tira sin taparlas (CSS shape-outside con el perfil del dibujo, ver paper-shapes.js).
   Letra Balsamiq Sans (la de su cancionero en PDF).
   v7 (pedido del 19 dic): un renglón del cancionero = UN renglón de la pantalla, siempre; nunca se parte. Por eso el
   tamaño de la canción sale de su renglón más largo (que queda como mínimo al ~80 % de los demás) y cada renglón que
   no entra se achica lo justo (como «no me importa el camino de la muerte» en su dibujo). Al lado de Jesús solo van
   renglones que entran ahí casi a su tamaño; si no, Jesús baja. Los dibujos no se tocan. */
import { useLayoutEffect, useRef, useState, useEffect } from 'preact/hooks';
import { SongSheet, fixCollisions } from './SongSheet.jsx';
import { credits, sections, massParts, setting } from '../state/store.js';
import { keyName, mod12 } from '../lib/music.js';
import { Icon } from './icons.jsx';
import { SHAPES } from './paper-shapes.js';

/** «Popurrí 1» → { name: 'Popurrí', num: '1' }; cantos de misa → 'Misa · Entrada' */
export function sectionTag(song) {
  if (!song) return null;
  if (song.mass && song.mass.length) {
    const p = massParts.value.find((x) => x.id === song.mass[0]);
    return { name: p ? 'Misa · ' + p.name : 'Misa' };
  }
  const sec = sections.value.find((x) => x.id === song.section);
  if (!sec) return song.mine ? { name: 'Canción nueva' } : null;
  const m = /^(.*?)\s+(\d+)$/.exec(sec.name);
  return m ? { name: m[1], num: m[2] } : { name: sec.name };
}
/** lo que va arriba a la derecha: solo el nombre del grupo («RCC Amén - Cusco»), nunca la dirección */
export function groupShort(c) {
  if (c.tag) return String(c.tag).trim();
  const sub = String(c.subtitle || '');
  const ab = /renovaci[oó]n carism[aá]tica cat[oó]lica/i.test(sub) ? 'RCC' : sub.split(/\s+/).map((w) => w[0]).join('').toUpperCase();
  return ab + ' - Cusco';
}
// tamaño del título según el largo (en % del ancho de la hoja): una línea hasta ~30 letras, si no dos
function titleFit(t) {
  const n = Math.max(8, t.length);
  return n <= 30 ? { size: Math.min(7.4, 152 / n), two: false } : { size: Math.min(5.7, 300 / n), two: true };
}
/** lo que cabe en la etiqueta «Autor»: sin «Ministerio:», y si es muy largo, la primera parte */
function shortAuthor(a) {
  let t = String(a || '').replace(/^\s*ministerio\s*:\s*/i, '').trim();
  if (t.length > 30 && / - /.test(t)) t = t.split(' - ')[0];
  if (t.length > 34) t = t.slice(0, 32).replace(/\s+\S*$/, '') + '…';
  return t;
}

/** achica la letra de un recuadro hasta que el texto entra (ancho y alto) */
function fitInBox(el, maxPx, minPx) {
  if (!el || !el.clientWidth) return;
  let lo = minPx, hi = maxPx;
  el.style.fontSize = hi + 'px';
  if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return;
  for (let k = 0; k < 9; k++) {
    const mid = (lo + hi) / 2;
    el.style.fontSize = mid + 'px';
    if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) lo = mid; else hi = mid;
  }
  el.style.fontSize = lo + 'px';
}

/* ---------- medidas de la hoja (unidades del dibujo: la hoja mide 1568 de ancho) ---------- */
export const PP = {
  LM: 70,          // margen izquierdo de la letra (el marco termina en ~58)
  RFIX: 150,       // margen derecho de siempre (la tira de nubes, en su parte normal, llega a ~136)
  GAPW: 16,        // aire entre la letra y las notas de la tira que sobresalen
  GAPJ: 26,        // aire entre la letra y Jesús
  TOP: 72,         // arriba de la letra (la cinta baja hasta ~55)
  FOOTW: 1200, FOOTH: 770,   // imagen de abajo (Jesús con el cordero)
  RATIO: 0.8,      // el renglón más largo de la canción queda, como mínimo, a este tamaño respecto a los demás
  NEXTJ: 0.86,     // al lado de Jesús solo van renglones que no haya que achicar más que esto
  MIN: 0.5,        // solo un renglón exageradamente largo (que ni a la mitad entra) se parte en dos
};
const SH = SHAPES;
if (typeof window !== 'undefined') window.__ppShapes = { SHAPES, PP };   // para las pruebas
/** cuánto sobresale (u, desde el borde derecho) el dibujo de la derecha a la altura y (u, desde arriba del cuerpo) */
function waveDist(y) {
  if (y < 0) y = 0;
  if (y < SH.enr.h) return SH.enr.d[Math.min(SH.enr.d.length - 1, Math.floor(y / SH.step))] || 0;
  const t = (y - SH.enr.h) % SH.tira.h;
  return SH.tira.d[Math.min(SH.tira.d.length - 1, Math.floor(t / SH.step))] || 0;
}
function waveMax(y0, y1) {
  let m = 0;
  for (let y = y0; y <= y1 + SH.step; y += SH.step) m = Math.max(m, waveDist(Math.min(y, y1)));
  return m;
}
/** dónde empieza Jesús (u, desde el borde izquierdo) a la altura y (u, desde arriba de la imagen de abajo) */
function jesusX(y) {
  if (y < 0) return 1568;
  const k = Math.floor(y / SH.step);
  return k < SH.jesus.x.length ? SH.jesus.x[k] : 0;
}
function jesusMin(y0, y1) {
  let m = 1568;
  for (let y = y0; y <= y1 + SH.step; y += SH.step) m = Math.min(m, jesusX(Math.min(y, y1)));
  return m;
}

/* partir un renglón en n pedazos parejos: se miden las palabras (con la letra de la hoja) y se busca el ancho más
   chico en el que entra en n renglones. «(x2)» y lo que va pegado cuentan como una sola palabra. */
let CTX = null;
function tokensOf(el) {
  const toks = []; let cur = '';
  const walk = (node, glued) => {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) {
        if (glued) { cur += ch.data; continue; }
        for (const part of ch.data.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { if (cur) toks.push(cur); cur = ''; } else cur += part;
        }
      } else if (ch.nodeType === 1) {
        if (ch.classList.contains('ch')) continue;              // los acordes van encima, no ocupan lugar en el renglón
        walk(ch, glued || ch.classList.contains('nw') || ch.classList.contains('rep'));
      }
    }
  };
  walk(el, false);
  if (cur) toks.push(cur);
  return toks.map((t) => t.replace(/\u200b/g, '')).filter(Boolean);
}
function balancedWidth(el, n, px, maxW, slack) {
  if (!CTX) CTX = document.createElement('canvas').getContext('2d');
  CTX.font = `400 ${px}px "Balsamiq Sans", Nunito, sans-serif`;
  const toks = tokensOf(el);
  if (toks.length < 2) return maxW;
  const ws = toks.map((t) => CTX.measureText(t).width * slack), sp = CTX.measureText(' ').width;
  const count = (W) => { let c = 1, x = 0; for (const w of ws) { const add = (x ? sp : 0) + w; if (x && x + add > W) { c++; x = w; } else x += add; } return c; };
  let lo = Math.max(...ws), hi = Math.max(lo, maxW);
  if (count(hi) > n) return maxW;
  for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (count(mid) <= n) hi = mid; else lo = mid; }
  return Math.min(maxW, hi + 2);
}

/** ancho natural (a 100 px) de cada renglón de la letra, sin cortes; con acordes, también cuánto sobresale el último
    acorde a la derecha del texto (en em), para dejarle lugar */
function naturalWidths(sheet, lines, chords) {
  const out = new Map(), over = new Map();
  if (chords) {
    // con acordes: se mide el propio renglón en una sola línea (los acordes ya acomodados)
    sheet.classList.add('pp-meas');
    for (const el of lines) {
      const fs = parseFloat(getComputedStyle(el).fontSize) || 16;
      const r = el.getBoundingClientRect();
      let right = r.right;
      for (const b of el.querySelectorAll('.ch')) { const q = b.getBoundingClientRect(); if (q.width) right = Math.max(right, q.right); }
      const oh = Math.max(0, right - r.right);
      out.set(el, ((r.width + (oh > 0.5 ? oh + 0.3 * fs : 0)) / fs) * 100);
      over.set(el, oh > 0.5 ? oh / fs + 0.3 : 0);
    }
    sheet.classList.remove('pp-meas');
    return { nat: out, over };
  }
  const meas = document.createElement('div');
  meas.className = 'pp-measure';
  for (const el of lines) { const d = document.createElement('div'); d.innerHTML = el.innerHTML; meas.appendChild(d); }
  sheet.appendChild(meas);
  [...meas.children].forEach((d, k) => out.set(lines[k], d.getBoundingClientRect().width));
  meas.remove();
  return { nat: out, over };
}

/**
 * Acomoda la letra en la hoja: tamaño base, renglones largos, dónde va Jesús y los «rodeos» (floats con forma).
 * paper: el <article>; fillH: alto que debe ocupar la hoja como mínimo (lo que queda de la pantalla)
 * Casos: A) la letra entra encima de Jesús en la pantalla → centrada; B) entra usando el hueco al lado de su cabeza
 * → Jesús al fondo de la pantalla; C) larga → la página se alarga; los últimos renglones que caben van al lado de
 * Jesús (se busca renglón por renglón, desde el final, para que nunca quede letra debajo de su cabeza).
 */
export function layoutPaper(paper, { chords, scale, fillH }) {
  const sheet = paper.querySelector('.pp-lyrics .song-sheet');
  const body = paper.querySelector('.pp-body'), lyr = paper.querySelector('.pp-lyrics');
  const fw = paper.querySelector('.pp-fl-w'), fj = paper.querySelector('.pp-fl-j'), foot = paper.querySelector('.pp-foot');
  if (!sheet || !body || !lyr || !fw || !fj || !foot || !paper.clientWidth) return null;
  const W = paper.clientWidth, u = W / 1568;
  const footH = (W * PP.FOOTH) / PP.FOOTW;
  const free = (SH.jesus.free - 12) * u;                 // alto libre (px) a la izquierda de la cabeza de Jesús
  const rows = [...sheet.querySelectorAll('.blk-label, .ln, .ln-note')];
  const lines = rows.filter((el) => el.classList.contains('ln-ly'));
  // 0) todo a cero
  for (const el of lines) { el.style.fontSize = ''; el.style.maxWidth = ''; el.style.marginLeft = ''; el.style.paddingRight = ''; }
  if (chords) fixCollisions(sheet);
  const setF = (el, h, poly, width) => { el.style.height = Math.max(0, h).toFixed(1) + 'px'; el.style.width = width; el.style.shapeOutside = poly || 'none'; };
  setF(fw, 0, null, '0px'); setF(fj, 0, null, '0px');
  paper.style.setProperty('--sp1', '0px'); paper.style.setProperty('--foot-mt', '0px');
  // 1) tamaño base de la canción (el mismo para todos sus renglones): lo más grande que deje entrar el renglón más
  //    largo sin achicarlo a menos del 80 %.
  const lmPx = PP.LM * u, xr = W - PP.RFIX * u;          // caja de la letra (px, desde la izquierda de la hoja)
  const Wc = xr - lmPx;
  const { nat, over } = naturalWidths(sheet, lines, chords);
  const ws = lines.map((el) => nat.get(el) || 0).filter((w) => w > 0).sort((x, y) => x - y);
  const O = (typeof window !== 'undefined' && window.__ppOpt) || {};
  let B = chords ? W * 0.052 : W * 0.066;
  // (el ancho útil real es un poco menor que la caja: el relleno de cada bloque y las notas de la tira que sobresalen)
  const Wu = Wc * (O.wu ?? 0.93);
  if (ws.length) B = (100 * Wu) / ((O.ratio ?? PP.RATIO) * ws[ws.length - 1]);
  const bmin = W * 0.036, bmax = chords ? W * 0.064 : W * 0.078;
  B = Math.max(bmin, Math.min(bmax, B));
  // con la letra agrandada (A+) los renglones cortos crecen, pero no tanto que los largos se vean chiquitos a su lado
  if ((scale || 1) > 1 && ws.length) B = Math.min(B, Math.max(B / scale, (100 * Wu) / (0.7 * ws[ws.length - 1]) / scale));
  paper.style.setProperty('--fit-px', B.toFixed(2) + 'px');
  const S = B * (scale || 1);                            // tamaño real (con el que eligió la persona)
  // el cuerpo empieza debajo de la banda (la cinta se monta encima de él)
  const bodyTopRel = body.getBoundingClientRect().top - paper.getBoundingClientRect().top;
  const bodyMinH = Math.max(0, fillH - bodyTopRel);
  const top0 = PP.TOP * u;
  const wExtra = (SH.enr.d.concat(SH.tira.d).reduce((x, y) => Math.max(x, y), 0) + PP.GAPW - PP.RFIX) * u;   // lo más que se mete la tira
  let sp1 = 0, Hs = 0, Hj = 0, footMt = 0;
  // forma del «rodeo» de la tira (float a la derecha, de alto Hs): x local = ancho - lo que se mete la tira a esa altura
  const wavePoly = (y0px, h) => {
    if (h <= 1 || wExtra <= 0) return null;
    const pts = [`${wExtra.toFixed(1)}px 0px`];
    for (let y = 0; ; y += 6) {
      const yy = Math.min(y, h);
      const ext = Math.max(0, (waveMax((y0px + yy) / u - 3, (y0px + yy) / u + 3) + PP.GAPW - PP.RFIX) * u);
      pts.push(`${Math.max(0, wExtra - ext).toFixed(1)}px ${yy.toFixed(1)}px`);
      if (yy >= h) break;
    }
    pts.push(`${wExtra.toFixed(1)}px ${h.toFixed(1)}px`);
    return `polygon(${pts.join(',')})`;
  };
  // forma de Jesús (float de todo el ancho de la caja, de alto Hj, empieza donde empieza su imagen)
  const jesusPoly = (y0px, h) => {
    if (h <= 1) return null;
    const pts = [`${Wc.toFixed(1)}px 0px`];
    for (let y = 0; ; y += 5) {
      const yy = Math.min(y, h);
      const xj = jesusMin(yy / u - 6, yy / u + 6) * u - PP.GAPJ * u;
      const xw = W - (waveMax((y0px + yy) / u - 3, (y0px + yy) / u + 3) + PP.GAPW) * u;
      pts.push(`${Math.max(0, Math.min(xr, xj, xw) - lmPx).toFixed(1)}px ${yy.toFixed(1)}px`);
      if (yy >= h) break;
    }
    pts.push(`${Wc.toFixed(1)}px ${h.toFixed(1)}px`);
    return `polygon(${pts.join(',')})`;
  };
  const sheetH = () => sheet.getBoundingClientRect().height;
  const apply = () => {
    paper.style.setProperty('--sp1', sp1.toFixed(1) + 'px');
    paper.style.setProperty('--foot-mt', footMt.toFixed(1) + 'px');
    setF(fw, Hs, wavePoly(top0 + sp1, Hs), wExtra.toFixed(1) + 'px');
    setF(fj, Hj, jesusPoly(top0 + sp1 + Hs, Hj), Hj > 0 ? Wc.toFixed(1) + 'px' : '0px');
  };
  // renglones largos: cada uno se achica lo justo para entrar en UN renglón. Se miden todos primero y luego se cambian
  // (una sola vuelta de medidas)
  const fitLines = () => {
    const pr = paper.getBoundingClientRect(), bodyTop = body.getBoundingClientRect().top;
    const jTop = top0 + sp1 + Hs;
    const out = [];
    for (const el of lines) {
      const w100 = nat.get(el);
      if (!w100) { out.push(null); continue; }
      const r = el.getBoundingClientRect();
      const cur = parseFloat(el.style.fontSize) || 1;
      // la caja del bloque donde va el renglón (sin su relleno)
      const par = el.parentElement, pb = par.getBoundingClientRect(), pcs = getComputedStyle(par);
      const left = pb.left + parseFloat(pcs.paddingLeft) - pr.left, right = pb.right - parseFloat(pcs.paddingRight) - pr.left;
      const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || S * cur * 1.3, pt = parseFloat(cs.paddingTop) || 0;
      const y0 = r.top - bodyTop, y1 = y0 + pt + lh;
      // el renglón ocupa su caja (sin el relleno del bloque); a la derecha lo limitan la tira y Jesús
      let x1 = Math.min(right, W - (waveMax(y0 / u, y1 / u) + PP.GAPW) * u);
      const need = (w100 * S) / 100;
      const availW = x1 - left - 3, sc0 = need > availW ? (availW / need) * 0.99 : 1;     // sin contar a Jesús
      if (Hj > 0 && y1 > jTop + 2) x1 = Math.min(x1, jesusMin((y0 - jTop) / u, (y1 + 3 - jTop) / u) * u - PP.GAPJ * u);
      const avail = x1 - left - 3;
      let sc = 1, mw = 0, nn = 1;
      if (need > avail) {
        if (need * PP.MIN <= avail) sc = (avail / need) * 0.985;
        else {
          // exageradamente largo: se parte en renglones parejos (el navegador no los empareja cuando hay dibujos al lado)
          const n1 = Math.ceil(need / (avail * 0.97)), n2 = Math.ceil((need * PP.MIN) / (avail * 0.97));
          const n = n1 >= 3 && n2 < n1 ? n2 : n1;
          if (n < n1) sc = PP.MIN;
          mw = balancedWidth(el, n, S * sc, avail, chords ? 1.07 : 1.03);
          nn = n;
        }
      }
      el.__sc = sc / sc0;                                  // cuánto se achica por tener a Jesús al lado
      out.push({ sc, mw, avail, need, n: nn, oh: over.get(el) || 0 });
    }
    lines.forEach((el, k) => {
      const o = out[k];
      if (!o) return;
      el.style.fontSize = o.sc < 0.999 ? o.sc.toFixed(3) + 'em' : '';
      el.style.maxWidth = o.mw ? o.mw.toFixed(1) + 'px' : '';
      el.style.marginLeft = o.mw ? Math.max(0, (o.avail - o.mw) / 2).toFixed(1) + 'px' : '';
      el.style.paddingRight = o.oh > 0.05 ? o.oh.toFixed(2) + 'em' : '';
      if (window.__ppOpt) el.dataset.r = (o.need / o.avail).toFixed(2);
    });
    if (chords) fixCollisions(sheet);
    // comprobación: si alguno igual quedó en dos (acordes anchos encima, o la forma del dibujo justo ahí), se achica de
    // a poquito hasta que entra en uno solo
    for (let pass = 0; pass < 14; pass++) {
      let changed = false;
      lines.forEach((el, k) => {
        const o = out[k];
        if (!o || o.mw || o.sc < PP.MIN) return;
        const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || 1, pt = parseFloat(cs.paddingTop) || 0;
        if (el.getBoundingClientRect().height - pt <= lh * 1.5) return;
        o.sc *= 0.965; el.__sc *= 0.965;
        el.style.fontSize = o.sc.toFixed(3) + 'em';
        changed = true;
      });
      if (!changed) break;
      if (chords) fixCollisions(sheet);
    }
    // los exageradamente largos, partidos: si quedaron en más pedazos de lo pensado, un poco más de ancho
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      lines.forEach((el, k) => {
        const o = out[k];
        if (!o || !o.mw || o.mw >= o.avail - 1) return;
        const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || 1, pt = parseFloat(cs.paddingTop) || 0;
        const nNow = Math.round((el.getBoundingClientRect().height - pt) / lh);
        if (nNow > o.n) {
          o.mw = Math.min(o.avail, o.mw * 1.1 + 4);
          el.style.maxWidth = o.mw.toFixed(1) + 'px';
          el.style.marginLeft = Math.max(0, (o.avail - o.mw) / 2).toFixed(1) + 'px';
          changed = true;
        }
      });
      if (!changed) break;
      if (chords) fixCollisions(sheet);
    }
  };
  // ¿algún renglón al lado de Jesús quedó partido o muy chico? (entonces mejor menos renglones ahí)
  const choppy = (fromTop) => {
    const st = sheet.getBoundingClientRect().top;
    for (const el of lines) {
      const r = el.getBoundingClientRect();
      if (r.bottom - st < fromTop + 2) continue;
      const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || r.height, pt = parseFloat(cs.paddingTop) || 0;
      if (r.height - pt > lh * 1.5 || el.__sc < PP.NEXTJ) return true;
    }
    return false;
  };
  const rowTop = (el) => el.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
  // 2) sin Jesús al lado: la tira rodea toda la letra
  Hs = sheetH(); apply(); fitLines(); Hs = sheetH(); apply(); fitLines(); Hs = sheetH(); apply();
  let L = sheetH();
  const above = bodyMinH - footH - top0;                  // alto para la letra encima de la imagen de abajo (en pantalla)
  if (L <= above - 6 * u) {                                // A) corta: centrada arriba, Jesús al fondo de la pantalla
    sp1 = Math.max(0, (above - L) * 0.36);
    Hs = L; Hj = 0; footMt = above - sp1 - L;
    apply();
    // al bajar la letra cambia lo que tiene al lado (la tira): se vuelve a acomodar
    for (let k = 0; k < 2; k++) { fitLines(); Hs = sheetH(); footMt = above - sp1 - Hs; apply(); }
    return { B, S, Hs, Hj, sp1, footMt, kind: 'A' };
  }
  // B) Jesús al fondo de la pantalla y la letra que sobra va al lado de su cabeza
  Hs = Math.max(0, above); Hj = free; footMt = -Hj; apply(); fitLines(); apply();
  L = sheetH();
  if (L <= Hs + Hj + 1 && L > Hs - 1 && !choppy(Hs)) return { B, S, Hs, Hj, sp1, footMt, kind: 'B' };
  // C) larga: se busca desde el final cuántos renglones caben al lado de Jesús
  let best = -1;
  for (let k = rows.length - 1; k >= 0; k--) {
    if (rows[k].offsetParent === null) continue;
    Hs = Math.max(0, rowTop(rows[k]) - 2); Hj = free; footMt = -Hj;
    apply(); fitLines(); apply();
    L = sheetH();
    if (L - Hs <= Hj + 1 && !choppy(Hs)) best = k; else break;
    if (rowTop(rows[k]) < 1) break;
  }
  // se comprueba desde cero (con la letra acomodada sin Jesús) que esos renglones entran a su lado enteros y casi a su
  // tamaño; si no, un renglón menos al lado, hasta que quede bien
  const plain = () => { Hj = 0; footMt = 0; Hs = sheetH(); apply(); fitLines(); Hs = sheetH(); apply(); };
  let okJ = false;
  for (let k = best; k >= 0 && k < rows.length; k++) {
    if (rows[k].offsetParent === null) continue;
    plain();
    Hs = Math.max(0, rowTop(rows[k]) - 2); Hj = free; footMt = -Hj;
    apply(); fitLines(); apply(); fitLines(); apply();
    L = sheetH();
    if (L - Hs <= Hj + 1 && !choppy(Hs)) { okJ = true; break; }
  }
  if (!okJ) { plain(); }              // ni el último renglón cabe bien al lado: Jesús va justo después de la letra
  return { B, S, Hs, Hj, sp1, footMt, kind: 'C' };
}

/** el alto que debe llenar la hoja (lo que queda de la pantalla debajo de la barra de arriba) */
function useFill(ref) {
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calc = () => {
      const parent = el.parentElement;
      const pw = parent ? parent.clientWidth : window.innerWidth;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const h = Math.round(Math.max(420, window.innerHeight - top));
      const w = Math.round(Math.min(560, pw));
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
    };
    calc();
    const ro = new ResizeObserver(calc);
    if (el.parentElement) ro.observe(el.parentElement);
    window.addEventListener('resize', calc);
    return () => { ro.disconnect(); window.removeEventListener('resize', calc); };
  }, []);
  return box;
}

/**
 * props: song, model, mode ('lyrics'|'chords'), fmt, cur, autoScroll, scale, shift (tono que suena), next {title, go},
 *        onLineTap, title, slot (controles debajo de la hoja), children (créditos: debajo de la hoja)
 */
export function Paper({ song, model, mode = 'lyrics', fmt, cur, autoScroll, scale = 1, shift = 0, next, onLineTap, title, slot, children }) {
  const c = credits.value;
  const tag = sectionTag(song);
  const t = title || '';
  const tf = titleFit(t);
  const key = model && model.hasChords && model.key ? keyName({ pc: mod12(model.key.pc + (shift || 0)), minor: model.key.minor }, setting('notation') === 'es' ? 'es' : 'en') : '—';
  const nextTitle = next ? next.title : c.name;
  const author = song.author ? niceName(shortAuthor(song.author)) : '';
  const ref = useRef(null);
  const box = useFill(ref);
  const grp = groupShort(c);
  const chords = mode === 'chords';
  const [ready, setReady] = useState(false);
  // tamaños que dependen de lo que mide cada cosa (letra, nombre del grupo, letrero)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !box) return;
    let alive = true;
    const run = () => {
      if (!alive || !el.isConnected) return;
      const u = el.clientWidth / 1568;
      fitInBox(el.querySelector('.pp-grp'), 60 * u, 40 * u);
      fitInBox(el.querySelector('.pp-sec-t'), 60 * u, 42 * u);
      fitInBox(el.querySelector('.pp-next'), 86 * u, 26 * u);
      fitInBox(el.querySelector('.pp-next-l'), 54 * u, 34 * u);
      fitInBox(el.querySelector('.pp-author'), 52 * u, 24 * u);
      const t0 = performance.now();
      const r = layoutPaper(el, { chords, scale, fillH: box.h });
      el.dataset.ms = (performance.now() - t0).toFixed(0);
      if (r) { el.dataset.fit = r.B.toFixed(1); el.dataset.kind = r.kind; setReady(true); }
    };
    run();
    // con las letras ya cargadas (si no, mide con otra letra)
    if (document.fonts) Promise.all(['400 20px "Balsamiq Sans"', '700 20px "Balsamiq Sans"', '600 20px Fredoka', '500 20px Fredoka', '700 20px "Barlow Condensed"'].map((f) => document.fonts.load(f).catch(() => null)))
      .then(() => document.fonts.ready).then(() => run());
    const t2 = setTimeout(run, 700);
    return () => { alive = false; clearTimeout(t2); };
  }, [box && box.w, box && box.h, model, mode, scale, t, nextTitle, grp, tag && tag.name, author, fmt]);
  return (
    <article ref={ref} class={'paper' + (chords ? ' paper-ch' : '') + (ready ? ' pp-ready' : '')}
      style={{ '--lyric-scale': scale, ...(box ? { width: box.w + 'px', minHeight: box.h + 'px' } : null) }}>
      <header class="pp-head">
        <div class="pp-top">
          <span class="pp-sec">{tag ? <span class="pp-sec-t">{tag.name}{tag.num ? <b class="pp-num">{tag.num}</b> : null}</span> : null}</span>
          <span class="pp-grp">{grp}</span>
        </div>
        <h1 class={'pp-title' + (tf.two ? ' two' : '')} style={{ fontSize: tf.size + 'cqw' }}>{t}</h1>
        <div class="pp-ribbon">
          <img src="imagenes/hoja/cinta.webp" alt="" width="1200" height="188" decoding="async" />
          <div class={'pp-author' + ((author || '').length > 17 ? ' long' : '')}><small>Autor:</small> <span>{author || '—'}</span></div>
          <div class="pp-key">Nota: {key}</div>
        </div>
      </header>
      <div class="pp-body">
        <div class="pp-right" aria-hidden="true">
          <img src="imagenes/hoja/enredadera.webp" alt="" width="229" height="1336" decoding="async" />
          <div class="pp-strip" />
        </div>
        <div class="pp-flow">
          <div class="pp-lyrics">
            <i class="pp-fl pp-fl-w" aria-hidden="true" />
            <i class="pp-fl pp-fl-j" aria-hidden="true" />
            <SongSheet model={model} mode={mode} fmt={fmt} cur={cur} autoScroll={autoScroll} scale={1} onLineTap={onLineTap} hideNotes={false} fade={false} />
          </div>
        </div>
        <footer class="pp-foot">
          <img src="imagenes/hoja/abajo.webp" alt="Jesús sonriendo con un corderito" width="1200" height="770" decoding="async" />
          <span class="pp-next-l">{next ? 'Sgte canción:' : 'Cancionero:'}</span>
          {next && next.go
            ? <button type="button" class="pp-next" onClick={next.go}><span>{nextTitle}</span></button>
            : <span class="pp-next"><span>{nextTitle}</span></span>}
        </footer>
      </div>
      <div class="pp-after">
        {slot && <div class="pp-slot">{slot}</div>}
        {song.author && shortAuthor(song.author) !== String(song.author).trim() && <p class="pp-fullauthor">Autor: {niceName(song.author)}</p>}
        {song.by && <p class="pp-fullauthor">Agregada por {song.by}</p>}
        {children}
      </div>
    </article>
  );
}
function niceName(s) {
  const t = String(s || '').trim();
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/(^|[\s\-/(])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase());
}

/** créditos debajo de la hoja: de dónde viene el cancionero y cómo unirse */
export function PaperCredits({ compact }) {
  const c = credits.value;
  const wa = c.contact && c.contact.whatsapp ? String(c.contact.whatsapp).replace(/[^\d]/g, '') : '';
  return (
    <aside class="pp-credits">
      <p><b>Cancionero «{c.name}»</b> · {c.tag || c.subtitle}{!compact && c.meeting ? ' · ' + c.meeting : ''}</p>
      {!compact && c.invite && <p class="pp-inv">{c.invite}</p>}
      {wa && <a class="pp-wa" href={'https://wa.me/' + wa} target="_blank" rel="noopener"><Icon name="phone" size={16} /> Escribir a {(c.contact && c.contact.name) || 'Paolo'}</a>}
      {!compact && <p class="pp-by">Hecho con cariño por {c.by || 'Paolo'}</p>}
    </aside>
  );
}
