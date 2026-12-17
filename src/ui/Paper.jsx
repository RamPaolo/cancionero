/* Hoja de letras para todos, con el dibujo de Paolo tal cual (banda roja, cinta con «Autor» y «Nota»,
   enredadera de notas, «Sgte canción» con su letrero y Jesús con el cordero apoyado en el marco).
   Los textos van con letra real (se adaptan a cada canción); los dibujos no se tocan. */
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
/** «RCC - Cusco» (lo que va arriba a la derecha) */
export function groupShort(c) {
  const sub = String(c.subtitle || '');
  const ab = /renovaci[oó]n carism[aá]tica cat[oó]lica/i.test(sub) ? 'RCC' : sub.split(/\s+/).map((w) => w[0]).join('').toUpperCase();
  const place = String(c.place || '').split(',')[0].trim();
  return [ab, place].filter(Boolean).join(' - ');
}
// tamaño del título según el largo (en % del ancho de la hoja): una línea hasta ~30 letras, si no dos
function titleFit(t) {
  const n = Math.max(8, t.length);
  return n <= 30 ? { size: Math.min(7.4, 152 / n), two: false } : { size: Math.min(5.7, 300 / n), two: true };
}
function marqueeFit(t) {
  const n = Math.max(6, t.length);
  const lines = n <= 13 ? 1 : n <= 26 ? 2 : 3;
  const per = Math.ceil(n / lines) + 1;
  return Math.min(lines === 1 ? 4.9 : 4.6, 27 / (per * 0.56));
}
function authorFit(t) { const n = Math.max(8, t.length); return n <= 16 ? Math.min(3.5, 24.5 / (n * 0.53)) : Math.min(3.1, 25 / ((Math.ceil(n / 2) + 1) * 0.52)); }
/** lo que cabe en la etiqueta «Autor»: sin «Ministerio:», y si es muy largo, la primera parte */
function shortAuthor(a) {
  let t = String(a || '').replace(/^\s*ministerio\s*:\s*/i, '').trim();
  if (t.length > 30 && / - /.test(t)) t = t.split(' - ')[0];
  if (t.length > 34) t = t.slice(0, 32).replace(/\s+\S*$/, '') + '…';
  return t;
}

/**
 * props: song, model, mode ('lyrics'|'chords'), fmt, cur, autoScroll, scale, shift (tono que suena), next {title, go},
 *        onLineTap, extra (lo que va debajo de la hoja)
 */
export function Paper({ song, model, mode = 'lyrics', fmt, cur, autoScroll, scale = 1, shift = 0, next, onLineTap, title, children }) {
  const c = credits.value;
  const tag = sectionTag(song);
  const t = title || '';
  const tf = titleFit(t);
  const key = model && model.hasChords && model.key ? keyName({ pc: mod12(model.key.pc + (shift || 0)), minor: model.key.minor }, setting('notation') === 'es' ? 'es' : 'en') : '—';
  const nextTitle = next ? next.title : c.name;
  const author = song.author ? niceName(shortAuthor(song.author)) : '';
  return (
    <article class={'paper' + (mode === 'chords' ? ' paper-ch' : '')} style={{ '--lyric-scale': scale }}>
      <header class="pp-head">
        <div class="pp-top">
          <span class="pp-sec">{tag ? tag.name : ''}{tag && tag.num ? <b class="pp-num">{tag.num}</b> : null}</span>
          <span class="pp-grp">{groupShort(c)}</span>
        </div>
        <h1 class={'pp-title' + (tf.two ? ' two' : '')} style={{ fontSize: tf.size + 'cqw' }}>{t}</h1>
        <div class="pp-ribbon">
          <img src="imagenes/hoja/cinta.webp" alt="" width="1200" height="146" decoding="async" />
          <div class="pp-author"><small>Autor:</small><span style={{ fontSize: authorFit(author || '—') + 'cqw' }}>{author || '—'}</span></div>
          <div class="pp-key">Nota: {key}</div>
        </div>
      </header>
      <div class="pp-body">
        <div class="pp-vine" aria-hidden="true"><img src="imagenes/hoja/enredadera.webp" alt="" width="229" height="1091" decoding="async" /></div>
        <div class="pp-lyrics">
          <SongSheet model={model} mode={mode} fmt={fmt} cur={cur} autoScroll={autoScroll} scale={scale} onLineTap={onLineTap} hideNotes={false} />
        </div>
        <footer class="pp-foot">
          <img src="imagenes/hoja/abajo.webp" alt="Jesús sonriendo con un corderito" width="1200" height="770" decoding="async" loading="lazy" />
          <span class="pp-next-l">{next ? 'Sgte canción:' : 'Cancionero:'}</span>
          {next && next.go
            ? <button type="button" class="pp-next" onClick={next.go} style={{ fontSize: marqueeFit(nextTitle) + 'cqw' }}>{nextTitle}</button>
            : <span class="pp-next" style={{ fontSize: marqueeFit(nextTitle) + 'cqw' }}>{nextTitle}</span>}
        </footer>
      </div>
      {song.author && shortAuthor(song.author) !== String(song.author).trim() && <p class="pp-fullauthor">Autor: {niceName(song.author)}</p>}
      {children}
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
      <p><b>Cancionero «{c.name}»</b> · {c.subtitle}{c.place ? ' · ' + c.place : ''}</p>
      {!compact && <p>{c.group}{c.meeting ? ' · ' + c.meeting : ''}</p>}
      {!compact && c.invite && <p class="pp-inv">{c.invite}</p>}
      {wa && <a class="pp-wa" href={'https://wa.me/' + wa} target="_blank" rel="noopener"><Icon name="phone" size={16} /> Escribir a {(c.contact && c.contact.name) || 'Paolo'}</a>}
      <p class="pp-by">Hecho con cariño por {c.by || 'Paolo'}</p>
    </aside>
  );
}
