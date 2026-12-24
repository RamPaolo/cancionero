/* Hoja de letras para todos, con el dibujo de Paolo tal cual (banda roja, cinta con «Autor» y «Nota», enredadera de
   notas que sigue en la tira del marco derecho, «Sgte canción» con su letrero y Jesús con el cordero apoyado en el marco).

   v6 (pedido del 17 dic, noche): la hoja es UNA página larga que se desliza entera con el dedo (como los logros de
   Plantas vs. Zombies): arriba la banda, en medio la letra con solo el borde izquierdo y la tira de nubes a la derecha,
   y al final Jesús con el cordero y «Sgte canción». Si la canción es corta, entra en la pantalla con Jesús abajo.
   La letra usa también el hueco a la izquierda de la cabeza de Jesús (como en el dibujo: «Sanidad divina,») y rodea
   las notas de la tira sin taparlas (CSS shape-outside con el perfil del dibujo, ver paper-shapes.js).
   Letra Balsamiq Sans (la de su cancionero en PDF).
   v7 (pedido del 19 dic): un renglón del cancionero = UN renglón de la pantalla, siempre; nunca se parte.
   v8 (pedido del 24 dic): toda la letra de una canción del MISMO tamaño y con el espacio de su cancionero (más suelta si es
   corta), rayitas de puntos suaves en los coros, y sin la barra celeste de la izquierda. Los demás dibujos no se tocan. */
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
  LM: 40,          // margen izquierdo de la letra (desde la v8 ya no va la barra celeste: ese espacio es para la letra)
  EJE: 732,        // el centro de la letra: todos los renglones se centran en el mismo eje
  GAPW: 18,        // aire entre la letra y las notas de la tira que sobresalen
  GAPJ: 28,        // aire entre la letra y Jesús
  TOP: 84,         // arriba de la letra (la cinta baja hasta ~55)
  FOOTW: 1200, FOOTH: 770,   // imagen de abajo (Jesús con el cordero)
  JUNTA: 0.95,     // un renglón apenas más largo se junta hasta 5 % (el espacio entre letras: no se nota) en vez de achicar todos
  LH: [1.34, 1.96], GAP: [0.62, 1.7], RAYA: [0.36, 0.8],      // renglón, espacio entre estrofas y aire de las rayitas: apretado … suelto (en em)
  LARGA: 0.34,     // cuando hay que deslizar: ni apretada ni suelta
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

/**
 * Acomoda la letra en la hoja (v8). La letra de una canción tiene UN SOLO TAMAÑO: el más grande con el que su renglón más
 * largo entra en un renglón (nunca se parten, como los armó él en su PDF); todos centrados en el mismo eje, y el que toparía con
 * una nota de la tira o con Jesús se corre a la izquierda lo justo. Lo que sobra de alto se reparte entre los renglones y las
 * estrofas, como en su cancionero: si la canción es corta, van sueltos; si es larga, más juntos; y si ni así entra en la
 * pantalla, se desliza. fillH: alto que debe ocupar la hoja como mínimo (lo que queda de la pantalla).
 * kind: A) entera encima de Jesús; B) entera, con los últimos renglones al lado de su cabeza; C) larga: se desliza.
 */
export function layoutPaper(paper, { chords, scale, fillH }) {
  const sheet = paper.querySelector('.pp-lyrics .song-sheet'), body = paper.querySelector('.pp-body'), foot = paper.querySelector('.pp-foot');
  if (!sheet || !body || !foot || !paper.clientWidth) return null;
  const W = paper.clientWidth, u = W / 1568, footH = (W * PP.FOOTH) / PP.FOOTW, free = (SH.jesus.free - 14) * u, top0 = PP.TOP * u, LM = PP.LM * u, EJE = PP.EJE * u;
  const els = [...sheet.querySelectorAll('.blk-label, .ln, .blk-fin')].filter((el) => el.offsetParent !== null);
  if (!els.length) return null;
  const set = (k, v) => paper.style.setProperty(k, v), mez = ([a, b], t) => a + (b - a) * t;
  for (const el of els) { el.style.marginLeft = ''; el.style.letterSpacing = ''; el.style.wordSpacing = ''; el.style.maxWidth = ''; el.classList.remove('parte'); }
  const espacio = (t) => { set('--pp-lh', mez(PP.LH, t).toFixed(3)); set('--pp-gap', mez(PP.GAP, t).toFixed(3) + 'em'); set('--pp-raya', mez(PP.RAYA, t).toFixed(3) + 'em'); };
  // ---- 1) cuánto mide cada renglón (a 20 px): el ancho crece parejo con el tamaño
  espacio(0); set('--fit-px', 20 / (scale || 1) + 'px'); set('--sp1', '0px'); set('--foot-mt', '0px');
  if (chords) fixCollisions(sheet);
  const R = els.map((el) => {
    const guia = el.classList.contains('guia') || el.classList.contains('blk-fin'), r = el.getBoundingClientRect(); let w = r.width;
    if (chords && el.classList.contains('ln-ch')) for (const b of el.querySelectorAll('.ch')) { const q = b.getBoundingClientRect(); if (q.width) w = Math.max(w, q.right - r.left + 2); }
    return { el, guia, w: w / 20, letra: el.classList.contains('ln-ly'), n: Math.max(1, el.textContent.trim().replace(/\s+/g, '').length) };
  });
  const bodyTop = () => body.getBoundingClientRect().top, bodyMinH = Math.max(0, fillH - (bodyTop() - paper.getBoundingClientRect().top)), Fpant = Math.max(0, bodyMinH - footH);
  /** dónde quedó cada renglón (px desde arriba del cuerpo): lo que ocupa la letra, sin el aire de arriba y abajo */
  const mide = (S) => {
    const t0 = bodyTop(); let ult = 0;
    for (const x of R) { const r = x.el.getBoundingClientRect(), h = r.height, ink = x.guia ? 4 : chords && x.letra ? h : Math.min(h, 1.12 * S); x.y0 = r.top - t0 + (h - ink) / 2; x.y1 = x.y0 + ink; x.fin = r.bottom - t0; if (!x.guia) ult = Math.max(ult, x.y1); }
    return ult;
  };
  /** hasta dónde puede llegar un renglón a la derecha, corrido dy y con Jesús empezando en F */
  const lim = (x, dy, F) => {
    const a = (x.y0 + dy) / u, b = (x.y1 + dy) / u; let m = 1568 - waveMax(a - 3, b + 3) - PP.GAPW;
    if (F != null && b * u > F) m = Math.min(m, jesusMin(a - F / u - 6, b - F / u + 6) - PP.GAPJ);
    return m * u;
  };
  /** el peor de todos: cuánto le falta (> 1: no entra) */
  const peor = (S, dy, F) => { let p = 0; for (const x of R) if (!x.guia) p = Math.max(p, (x.w * S) / (lim(x, dy, F) - LM)); return p; };
  // ---- 2) el tamaño: el mayor con el que entran todos (contando que uno apenas más largo se puede juntar un 5 %)
  const wm = Math.max(...R.filter((x) => !x.guia).map((x) => x.w)), bmax = (chords ? 0.064 : 0.078) * W, k = scale || 1;
  let B = Math.min(bmax, ((1568 - 150 - PP.LM) * u) / (wm * PP.JUNTA)), S = B * k;
  const pon = (t) => { espacio(t); set('--fit-px', B.toFixed(2) + 'px'); S = B * k; if (chords) fixCollisions(sheet); return mide(S); };
  /** acomoda con espacio t: {dy: cuánto baja la letra, F: dónde empieza Jesús} o null si no entra en la pantalla */
  const enPantalla = (t) => {
    const H = pon(t), libre = Fpant - H - 14 * u;
    if (libre >= 0) {                                                                     // A) toda encima de Jesús
      let mejor = null; const base = Math.min(libre * 0.44, 260 * u);
      for (const d of [0, 14, -14, 28, -28, 42, -42, 60]) { const dy = Math.max(0, Math.min(libre, base + d * u)), p = peor(S, dy, Fpant); if (!mejor || p < mejor.p - 0.004) mejor = { p, dy, F: Fpant, kind: 'A' }; if (p <= 1 / PP.JUNTA) break; }
      return mejor;
    }
    if (H > Fpant + free) return null;
    const p = peor(S, 0, Fpant); return { p, dy: 0, F: Fpant, kind: 'B' };                 // B) los últimos, al lado de su cabeza
  };
  let r = null, tt = 0; const tope = 1 / PP.JUNTA;
  for (let v = 0; v < 5; v++) {
    r = null;
    // el espacio más suelto con el que todavía entra entera
    for (const t of [1, 0.85, 0.7, 0.56, 0.44, 0.34, 0.25, 0.17, 0.08, 0]) { const q = enPantalla(t); if (q && (q.kind === 'A' || q.p <= tope)) { r = q; tt = t; break; } }
    if (!r) {                                                                               // C) larga: se desliza; Jesús, lo más arriba que se pueda
      tt = PP.LARGA; const H = pon(tt); let F = Math.max(Fpant, H - free);
      while (F < H + 10 * u && peor(S, 0, F) > tope) F += 5 * u;
      r = { p: peor(S, 0, F), dy: 0, F: Math.max(F, Fpant), kind: 'C' };
    }
    if (r.p <= tope * 1.002 || k > 1.001) break;
    B *= Math.max(0.94, (tope / r.p) * 0.997);                                              // topó con una nota de la tira: un poquito más chica (todas)
  }
  // ---- 3) a su lugar
  set('--sp1', r.dy.toFixed(1) + 'px');
  let junta = 0, partidos = 0;
  const pone = (x) => {
    const d = lim(x, r.dy, r.F), av = d - LM;
    if (x.guia) { const med = Math.max(60 * u, Math.min(EJE - LM, d - EJE)) * 0.9; x.el.style.maxWidth = (2 * med).toFixed(1) + 'px'; x.el.style.marginLeft = (EJE - med - LM).toFixed(1) + 'px'; return; }
    let w = x.w * S;
    if (w > av) {
      if (w * 0.925 <= av) { const q = (w - av + 0.6) / x.n; x.el.style.letterSpacing = (-q).toFixed(3) + 'px'; x.el.style.wordSpacing = q.toFixed(3) + 'px'; w = av; junta++; }
      else { x.el.classList.add('parte'); x.el.style.maxWidth = av.toFixed(1) + 'px'; w = Math.min(av, x.el.getBoundingClientRect().width); partidos++; }
    }
    x.el.style.marginLeft = Math.max(0, Math.min(EJE - w / 2, d - w) - LM).toFixed(1) + 'px';
  };
  if (r.p <= tope * 1.002) R.forEach(pone);
  else {
    // letra muy agrandada a mano: los largos se parten. Como eso corre a los de abajo, va uno por uno, de arriba a abajo (y Jesús, después de todo)
    r.F = 1e6;
    for (const x of R) {
      const t0 = bodyTop(), ve = () => { const q = x.el.getBoundingClientRect(); x.y0 = q.top - t0 - r.dy; x.y1 = q.bottom - t0 - r.dy; };
      ve(); pone(x); if (!x.el.classList.contains('parte')) continue;
      const este = { querySelectorAll: () => [x.el] };
      for (let k = 0; k < 6; k++) {
        if (chords) fixCollisions(este);
        ve(); let der = 0; for (const e of x.el.querySelectorAll('.sg, .ch')) der = Math.max(der, e.getBoundingClientRect().right); const w = x.el.getBoundingClientRect(), sobra = Math.max(0, der - w.right), d = lim(x, r.dy, r.F);
        x.el.style.marginLeft = Math.max(0, Math.min(EJE - w.width / 2, d - w.width - sobra) - LM).toFixed(1) + 'px';
        const mas = Math.max(w.width, der - w.left) - (d - LM); if (mas <= 0.6) break; x.el.style.maxWidth = (w.width - mas - 1).toFixed(1) + 'px';
      }
    }
  }
  // Jesús: donde se calculó; si algún renglón se partió (letra agrandada), después de la letra
  const alto = sheet.getBoundingClientRect().bottom - bodyTop(), F = r.F >= 1e6 ? Math.max(Fpant, alto + 10 * u) : r.F;
  set('--foot-mt', (F - alto).toFixed(1) + 'px');
  return { B, S, kind: r.kind, t: tt, junta, partidos };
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
      if (r) { el.dataset.fit = r.B.toFixed(1); el.dataset.kind = r.kind; el.dataset.t = r.t; el.dataset.junta = r.junta; el.dataset.partidos = r.partidos; setReady(true); }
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
