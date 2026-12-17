/* Hoja de letras para todos, con el dibujo de Paolo tal cual (banda roja, cinta con «Autor» y «Nota», enredadera de
   notas que sigue en la tira del marco derecho, «Sgte canción» con su letrero y Jesús con el cordero apoyado en el marco).
   La hoja ocupa la pantalla (como una tarjeta): arriba la banda, abajo Jesús y la siguiente canción, siempre a la vista;
   si la letra es larga, se desliza dentro del marco. La letra toma el tamaño más grande que entra a lo ancho (y, si
   falta poco para que entre entera, se achica un poquito para no tener que deslizar). Los dibujos no se tocan. */
import { useLayoutEffect, useRef, useState, useEffect } from 'preact/hooks';
import { SongSheet } from './SongSheet.jsx';
import { credits, sections, massParts, setting } from '../state/store.js';
import { keyName, mod12 } from '../lib/music.js';
import { Icon } from './icons.jsx';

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

const FIT = { min: 17, max: 30, maxCh: 25 };
/** tamaño de la letra: lo más grande que entra a lo ancho (sin contar los renglones más largos) */
function fitLyrics(paper, chords) {
  const lyr = paper.querySelector('.pp-lyrics'), sc = paper.querySelector('.pp-scroll');
  if (!lyr || !sc || !lyr.clientWidth) return;
  const lines = [...lyr.querySelectorAll('.ln-ly')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (!lines.length) return;
  const sheet = lyr.querySelector('.song-sheet');
  const meas = document.createElement('div');
  meas.className = 'pp-measure';
  for (const t of lines) { const d = document.createElement('div'); d.textContent = t; meas.appendChild(d); }
  (sheet || lyr).appendChild(meas);
  const w = [...meas.children].map((d) => d.getBoundingClientRect().width).sort((a, b) => a - b);
  meas.remove();
  const pick = w[Math.min(w.length - 1, Math.floor(w.length * 0.86))] || 1;
  const avail = lyr.clientWidth * 0.96;
  let px = Math.max(FIT.min, Math.min(chords ? FIT.maxCh : FIT.max, (100 * avail) / pick));
  paper.style.setProperty('--fit-px', px.toFixed(2) + 'px');
  // si falta poco para que entre entera, se achica un poco (hasta 20 %) para no tener que deslizar; si igual no
  // entraría, se queda del tamaño de antes (y se desliza)
  const flow = sc.firstElementChild, cs = flow ? getComputedStyle(flow) : null;
  const pad = cs ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 0;
  const room = () => sc.clientHeight - pad;
  if (lyr.offsetHeight + 6 > room() && lyr.offsetHeight + 6 <= room() / 0.8) {
    const base = px;
    let ok = false;
    for (let k = 0; k < 4; k++) {
      const need = lyr.offsetHeight + 6;
      if (need <= room()) { ok = true; break; }
      const nx = Math.max(15.5, px * Math.max(0.8, (room() / need) * 0.985));
      if (nx >= px - 0.1 || nx < base * 0.8) break;
      px = nx;
      paper.style.setProperty('--fit-px', px.toFixed(2) + 'px');
    }
    if (!ok && lyr.offsetHeight + 6 > room()) paper.style.setProperty('--fit-px', base.toFixed(2) + 'px');
  }
}

/** la hoja ocupa lo que queda de la pantalla; en pantallas anchas y bajas se angosta para no deformarse */
function useSheetBox(ref) {
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const calc = () => {
      const parent = el.parentElement;
      const pw = parent ? parent.clientWidth : window.innerWidth;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const avail = Math.max(380, window.innerHeight - top);
      let w = Math.min(560, pw);
      if (avail / w < 1.6) w = Math.max(Math.min(pw, 300), avail / 1.6);
      const h = Math.round(Math.max(avail, w * 1.45));
      w = Math.round(w);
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
 *        onLineTap, title, slot (controles en el hueco al lado de Jesús), children (créditos: al final de la letra)
 */
export function Paper({ song, model, mode = 'lyrics', fmt, cur, autoScroll, scale = 1, shift = 0, next, onLineTap, title, slot, children }) {
  const c = credits.value;
  const tag = sectionTag(song);
  const t = title || '';
  const tf = titleFit(t);
  const key = model && model.hasChords && model.key ? keyName({ pc: mod12(model.key.pc + (shift || 0)), minor: model.key.minor }, setting('notation') === 'es' ? 'es' : 'en') : '—';
  const nextTitle = next ? next.title : c.name;
  const author = song.author ? niceName(shortAuthor(song.author)) : '';
  const ref = useRef(null), scRef = useRef(null);
  const box = useSheetBox(ref);
  const [fade, setFade] = useState('');
  const grp = groupShort(c);
  // tamaños que dependen de lo que mide cada cosa (letra, nombre del grupo, letrero)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !box) return;
    const run = () => {
      const u = el.clientWidth / 1568;
      fitLyrics(el, mode === 'chords');
      fitInBox(el.querySelector('.pp-grp'), 60 * u, 40 * u);
      fitInBox(el.querySelector('.pp-sec-t'), 60 * u, 42 * u);
      const mq = el.querySelector('.pp-next');
      fitInBox(mq, 86 * u, 26 * u);
      fitInBox(el.querySelector('.pp-next-l'), 54 * u, 34 * u);
      fitInBox(el.querySelector('.pp-author'), 52 * u, 24 * u);
      updFade();
    };
    run();
    let alive = true;
    // con las letras ya cargadas (si no, mide con otra letra)
    if (document.fonts) Promise.all(['600 20px Nunito', '600 20px Fredoka', '500 20px Fredoka'].map((f) => document.fonts.load(f).catch(() => null)))
      .then(() => document.fonts.ready).then(() => { if (alive) run(); });
    const t2 = setTimeout(() => { if (alive) run(); }, 700);
    return () => { alive = false; clearTimeout(t2); };
  }, [box && box.w, box && box.h, model, mode, scale, t, nextTitle, grp, tag && tag.name, author]);
  // canción nueva: la letra vuelve arriba
  useEffect(() => { if (scRef.current) scRef.current.scrollTop = 0; updFade(); }, [song && song.id]);
  const updFade = () => {
    const s = scRef.current;
    if (!s) return;
    const f = (s.scrollTop > 4 ? ' f-top' : '') + (s.scrollTop + s.clientHeight < s.scrollHeight - 4 ? ' f-bot' : '');
    setFade((x) => (x === f ? x : f));
  };
  return (
    <article ref={ref} class={'paper' + (mode === 'chords' ? ' paper-ch' : '')}
      style={{ '--lyric-scale': scale, ...(box ? { width: box.w + 'px', height: box.h + 'px' } : null) }}>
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
        <div class={'pp-scroll' + fade} ref={scRef} onScroll={updFade}>
          <div class="pp-flow">
            <span class="pp-sp1" />
            <div class="pp-lyrics">
              <SongSheet model={model} mode={mode} fmt={fmt} cur={cur} autoScroll={autoScroll} scale={scale} onLineTap={onLineTap} hideNotes={false} />
            </div>
            <span class="pp-sp2" />
            {song.author && shortAuthor(song.author) !== String(song.author).trim() && <p class="pp-fullauthor">Autor: {niceName(song.author)}</p>}
            {song.by && <p class="pp-fullauthor">Agregada por {song.by}</p>}
            {children}
          </div>
        </div>
        <footer class="pp-foot">
          <img src="imagenes/hoja/abajo.webp" alt="Jesús sonriendo con un corderito" width="1200" height="770" decoding="async" />
          {slot && <div class="pp-slot">{slot}</div>}
          <span class="pp-next-l">{next ? 'Sgte canción:' : 'Cancionero:'}</span>
          {next && next.go
            ? <button type="button" class="pp-next" onClick={next.go}><span>{nextTitle}</span></button>
            : <span class="pp-next"><span>{nextTitle}</span></span>}
        </footer>
      </div>
    </article>
  );
}
function niceName(s) {
  const t = String(s || '').trim();
  if (t !== t.toUpperCase()) return t;
  return t.toLowerCase().replace(/(^|[\s\-/(])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase());
}

/** créditos al final de la letra: de dónde viene el cancionero y cómo unirse */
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
