/* Hoja de una canción: letra con los acordes encima de su sílaba (nunca se corren al cambiar de tono),
   solo letra para cantar, parte que suena resaltada, y niveles de memoria para practicar. */
import { Fragment } from 'preact';
import { useLayoutEffect, useRef, useEffect } from 'preact/hooks';
import { memo } from 'preact/compat';
import { transposeTok, spellForKey, chordOf, mod12, noteName } from '../lib/music.js';
import { lineText, deVuelta } from '../lib/song.js';

/** formateador de acordes según tono, notación e instrumento */
/** En el tono original los acordes se escriben tal como están en el cancionero (A#, no Bb); al cambiar de tono, como convenga */
export function chordFormatter({ shift = 0, notation = 'en', key, instrument, keepSpelling = true }) {
  const k = key ? { pc: mod12(key.pc + shift), minor: key.minor } : null;
  const spell = k ? spellForKey(k.pc, k.minor) : 'sharp';
  return (tok) => {
    if (tok == null) return '';
    const c = chordOf(tok);
    if (!c) return tok;
    if (instrument === 'bajo') {
      // el bajo toca la nota de abajo: la fundamental, o la que va después de la barra
      const pre = /^\(/.test(tok) ? '(' : '', post = /\)$/.test(tok) ? ')' : '';
      const pc = mod12((c.bass != null ? c.bass : c.root) + shift), n = keepSpelling && shift === 0 ? (c.bassName || c.rootName) : null;
      return pre + noteName(pc, n && n.length > 1 ? (n[1] === 'b' ? 'flat' : 'sharp') : spell, notation === 'deg' ? 'en' : notation) + post;
    }
    return transposeTok(tok, { shift, spell, notation, key, keep: keepSpelling && shift === 0 });
  };
}

// «(x2)» y lo que va entre paréntesis (el eco), con la coma o el punto que lo siguen (para que no se separen).
// «(x2)» va pegado a la última palabra (nunca baja solo al renglón de abajo, como en su cancionero en PDF).
const REP = /(\(\s*[xX]\s*\d+\s*\)|\(\s*¡?[^)]*!?\s*\))([.,;:!?»”"]*)/g;
function TextWithRepeats({ t }) {
  if (!t || !/\(/.test(t)) return t;
  const out = [];
  let last = 0, m;
  REP.lastIndex = 0;
  while ((m = REP.exec(t))) {
    const isRep = /^\(\s*[xX]/.test(m[1]);
    const before = t.slice(last, m.index);
    const node = <span class={isRep ? 'rep' : 'paren'}>{m[1]}{m[2] ? <span class="pp-punct">{m[2]}</span> : null}</span>;
    // «(x2)»: la última palabra (con su puntuación) + espacio + «(x2)» en un solo bloque que no se parte
    const w = isRep ? /(\S+)(\s*)$/.exec(before) : null;
    if (w) {
      if (w.index > 0) out.push(before.slice(0, w.index));
      out.push(<span class="nw">{w[1]}{w[2] ? '\u00a0' : ''}{node}</span>);
    } else {
      if (before) out.push(before);
      out.push(node);
    }
    last = REP.lastIndex;
  }
  if (last < t.length) out.push(t.slice(last));
  return out;
}

function voiceClass(text) {
  if (/^\s*mujeres\s*:/i.test(text)) return ' v-mujeres';
  if (/^\s*hombres\s*:/i.test(text)) return ' v-hombres';
  if (/^\s*todos\s*:/i.test(text)) return ' v-todos';
  return '';
}

/** los segmentos de un renglón, con los acordes que van en el mismo lugar juntos: [{ks: [índices], t: letra que sigue}] */
export function unidades(l) {
  if (l._uni) return l._uni;
  const out = []; let u = null;
  l.segs.forEach((s, k) => {
    if (u && u.ks.length && s.c != null && u.t === '' && s.g === l.segs[u.ks[u.ks.length - 1]].g) { u.ks.push(k); u.t = s.t; return; }
    u = { ks: s.c != null ? [k] : [], t: s.t, k }; out.push(u);
  });
  l._uni = out; return out;
}
/** los acordes de un lugar, como en su cancionero: «E (A)». Los del paréntesis (segunda vuelta o adorno) van más suaves, en
    violeta; si se sabe en qué vuelta van (vu), se apagan los que no tocan ahora */
function Acordes({ l, ks, fmt, chordMode, now, vu }) {
  const st = vu ? deVuelta(l, vu[0], vu[1]) : null, dots = chordMode === 'dots';
  if (dots) { const n = ks.filter((k) => chordOf(l.segs[k].c) && !l.segs[k].alt).length || 1; return <b class="ch dot" data-k={ks[0]}>{'•'.repeat(Math.min(3, n))}</b>; }
  return (
    <b class="ch" data-k={ks[0]}>
      {ks.map((k, j) => {
        const s = l.segs[k], ok = chordOf(s.c), x = st && ks.some((q) => l.segs[q].alt) ? st[k] : null;
        return <>{j > 0 && ' '}<span class={(s.alt ? 'c1' : 'c0') + (ok ? '' : ' ch-mark') + (now === k ? ' now' : '') + (x === 'otra' ? ' no' : x === 'si' && s.alt ? ' va' : '')} data-s={k}>{ok ? fmt(s.c) : s.c}</span></>;
      })}
    </b>
  );
}

/** la letra con palabras tapadas, para aprenderla: 1 = faltan algunas · 2 = solo la primera palabra · 3 = todo tapado */
function Tapada({ t, nivel }) {
  let k = 0; return <>{t.split(/(\s+)/).map((w, i) => { if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(w)) return w; const n = k++, tapa = nivel >= 3 || (nivel === 2 ? n > 0 : n % 3 === 1 || (n % 3 === 2 && w.length > 5)); return tapa ? <span class="tapada" key={i}>{w}</span> : w; })}</>;
}
const LyricLine = memo(function LyricLine({ l, fmt, showChords, chordMode, cur, done, curSeg, vu, tapa, onTap }) {
  const text = lineText(l);
  if (!showChords) {
    return (
      <div class={'ln ln-ly' + voiceClass(text) + (cur ? ' cur' : '') + (done ? ' done' : '')} data-i={l.i} onClick={onTap && (() => onTap(l.i))}>
        {tapa ? <Tapada t={text.replace(/\s+$/, '')} nivel={tapa} /> : <TextWithRepeats t={text.replace(/\s+$/, '') || ' '} />}
      </div>
    );
  }
  const U = unidades(l), has = U.some((u) => u.ks.length);
  // lo que va después de la última palabra (acordes sueltos y «(x2)») no se separa de ella
  const letter = (t) => /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¡¿]/.test(String(t || '').replace(/\(\s*[xX]\s*\d+\s*\)/g, ''));
  let lw = -1;
  U.forEach((u, k) => { if (letter(u.t)) lw = k; });
  const glue = lw >= 0 && lw < U.length - 1;
  const seg = (u) => (
    <span class={'sg' + (u.t ? '' : ' sg-empty')} key={u.k}>
      {u.ks.length > 0 && <Acordes l={l} ks={u.ks} fmt={fmt} chordMode={chordMode} now={cur ? curSeg : null} vu={cur ? vu : null} />}
      {u.t ? <TextWithRepeats t={u.t} /> : '\u200b'}
    </span>
  );
  return (
    <div class={'ln ln-ly ln-ch' + (has ? '' : ' noch') + voiceClass(text) + (cur ? ' cur' : '') + (done ? ' done' : '')} data-i={l.i} onClick={onTap && (() => onTap(l.i))}>
      {glue ? <>{U.slice(0, lw).map(seg)}<span class="nw">{U.slice(lw).map(seg)}</span></> : U.map(seg)}
    </div>
  );
});

function InstrLine({ l, fmt, chordMode }) {
  return (
    <div class="ln ln-in" data-i={l.i}>
      {l.segs.map((s, k) => (
        <span key={k}>
          {s.c != null && <b class="ch-in">{chordOf(s.c) ? (chordMode === 'dots' ? '•' : fmt(s.c)) : s.c}</b>}
          {s.t}
        </span>
      ))}
    </div>
  );
}

/** separa los acordes que se pisan (acorde más ancho que su sílaba): primero corre un poquito el acorde; si no
    alcanza, abre espacio en la letra (solo donde hace falta) */
export function fixCollisions(root) {
  if (!root) return;
  const lines = root.querySelectorAll('.ln-ch');
  for (const ln of lines) {
    const segs = ln.querySelectorAll('.sg');
    for (const sg of segs) { sg.style.paddingRight = ''; const b = sg.firstElementChild; if (b && b.tagName === 'B') b.style.transform = ''; }
    let prevRight = -1e9, prevTop = null, prevSeg = null;
    for (const sg of segs) {
      const ch = sg.firstElementChild && sg.firstElementChild.tagName === 'B' ? sg.firstElementChild : null;
      if (!ch) continue;
      let r = ch.getBoundingClientRect();
      if (prevSeg && prevTop != null && Math.abs(r.top - prevTop) < 6 && r.left < prevRight + 4) {
        const need = prevRight + 4 - r.left;
        const em = parseFloat(getComputedStyle(ch).fontSize) || 14;
        if (need <= em * 0.9) ch.style.transform = 'translateX(' + need + 'px)';
        else prevSeg.style.paddingRight = need + 'px';
        r = ch.getBoundingClientRect();
      }
      prevRight = r.right; prevTop = r.top; prevSeg = sg;
    }
  }
}

/** un renglón del cancionero = UN renglón en la pantalla (como él los armó para cantarlos cómodos): nunca se parten.
    La hoja baja su tamaño lo justo para que el renglón más largo no quede a menos del 80 % de los demás, y cada renglón
    que todavía no entra se achica solo. (La hoja de letras con el dibujo, Paper.jsx, tiene su propio acomodo.) */
export function fitRows(root, { ratio = 0.8, min = 0.5 } = {}) {
  if (!root || !root.clientWidth || root.closest('.paper')) return;
  const lines = [...root.querySelectorAll('.ln-ly')];
  if (!lines.length) return;
  root.style.setProperty('--fit', '1');
  for (const el of lines) { el.style.fontSize = ''; el.classList.remove('wrap-ok'); }
  root.classList.add('one-row');
  if (root.classList.contains('with-ch')) fixCollisions(root);
  const measure = () => {
    root.classList.add('meas');
    const out = lines.map((el) => {
      const r = el.getBoundingClientRect();
      let right = r.right;
      for (const b of el.querySelectorAll('.ch')) { const q = b.getBoundingClientRect(); if (q.width) right = Math.max(right, q.right); }
      return right - r.left;
    });
    root.classList.remove('meas');
    return out;
  };
  const avail = lines.map((el) => { const p = el.parentElement, cs = getComputedStyle(p); return p.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 1; });
  let need = measure();
  const worst = Math.min(...need.map((w, k) => avail[k] / Math.max(1, w)));     // < 1: no entra
  const fit = Math.min(1, worst / ratio);
  root.style.setProperty('--fit', fit.toFixed(3));
  const sc = lines.map(() => 1);
  for (let pass = 0; pass < 3; pass++) {
    if (pass) { if (root.classList.contains('with-ch')) fixCollisions(root); }
    need = measure();
    let changed = false;
    lines.forEach((el, k) => {
      if (need[k] <= avail[k]) return;
      const want = sc[k] * (avail[k] / need[k]) * 0.985;
      if (want * fit < min) { if (!el.classList.contains('wrap-ok')) { el.classList.add('wrap-ok'); el.style.fontSize = ''; } return; }   // exageradamente largo
      sc[k] = want; el.style.fontSize = 'calc(var(--ln-fs) * ' + want.toFixed(3) + ')'; changed = true;
    });
    if (!changed) break;
  }
  if (root.classList.contains('with-ch')) fixCollisions(root);
}

/**
 * props: model, mode ('chords'|'lyrics'), fmt, cur {block, line, seg}, onLineTap, chordMode ('all'|'near'|'dots'|'none'),
 *        showLabels, autoScroll, scale, compact, title (bool); fade={false}: en vivo no se destiñe lo «ya cantado» (pueden volver)
 */
export function SongSheet({ model, mode = 'chords', fmt, cur, onLineTap, chordMode = 'all', showLabels = true, autoScroll = false, scale = 1, class: cls, hideNotes, fade = true, tapa, abiertas }) {
  const ref = useRef(null);
  const showChords = mode === 'chords' && chordMode !== 'none';
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const own = !el.closest('.paper');                    // la hoja con el dibujo acomoda sus renglones (Paper.jsx)
    if (!showChords && !own) return;
    const run = () => { if (own) fitRows(el); else fixCollisions(el); };
    run();
    let raf = 0, w0 = el.clientWidth;
    const ro = new ResizeObserver(() => { if (own && el.clientWidth === w0) return; w0 = el.clientWidth; cancelAnimationFrame(raf); raf = requestAnimationFrame(run); });
    ro.observe(el);
    document.fonts && document.fonts.ready.then(run);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, [model, fmt, showChords, scale, chordMode]);
  useEffect(() => {
    if (!autoScroll || !cur || cur.line == null || !ref.current) return;
    const el = ref.current.querySelector('[data-i="' + cur.line + '"]');
    if (!el) return;
    const box = el.getBoundingClientRect();
    // dentro de la hoja (la letra se desliza en su marco) o en la página
    const sc = ref.current.closest('.pp-scroll');
    if (sc) {
      const r = sc.getBoundingClientRect(), h = r.height;
      const top = box.top - r.top;
      if (top < h * 0.12 || box.bottom - r.top > h * 0.7) sc.scrollTo({ top: Math.max(0, sc.scrollTop + top - h * 0.22), behavior: 'smooth' });
      return;
    }
    const vh = window.innerHeight;
    if (box.top < vh * 0.18 || box.bottom > vh * 0.62) {
      const y = window.scrollY + box.top - vh * 0.28;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  }, [cur && cur.line, cur && cur.block, autoScroll]);
  if (!model) return null;
  const { lines, blocks } = model;
  const curLine = cur ? cur.line : null;
  const curBlock = cur ? cur.block : null;
  let passed = true;
  return (
    <div ref={ref} class={'song-sheet mode-' + mode + (showChords ? ' with-ch' : '') + ' cm-' + chordMode + ' ' + (cls || '')} style={{ '--sheet-scale': scale }}>
      {!hideNotes && model.head.map((i) => <div class="ln ln-note head" key={'h' + i}>{lines[i].text}</div>)}
      {blocks.map((b) => {
        const isCur = curBlock === b.id;
        if (isCur) passed = false;
        const onlyInstr = b.lines.length && b.lines.every((i) => lines[i].type === 'instr');
        if (mode === 'lyrics' && onlyInstr && !b.notes.length) return null;
        const blockDone = fade && curBlock != null && passed && !isCur;
        return (
          <section class={'blk k-' + b.kind + (b.guia ? ' con-guia' : '') + (isCur ? ' blk-cur' : '') + (blockDone ? ' blk-done' : '')} data-b={b.id} key={b.id}>
            {showLabels && b.label && <div class={'blk-label' + (b.guia ? ' guia' : '')}><span>{b.name}</span></div>}
            {!hideNotes && b.pre.map((i) => <div class="ln ln-note pre" key={i}>{lines[i].text}</div>)}
            {b.lines.map((i) => {
              const l = lines[i];
              if (l.type === 'instr') return mode === 'lyrics' ? null : <InstrLine key={i} l={l} fmt={fmt} chordMode={chordMode} />;
              const isCurLine = curLine === i;
              const ren = <LyricLine key={i} l={l} fmt={fmt} showChords={showChords} chordMode={chordMode} cur={isCurLine}
                done={fade && isCur && curLine != null && i < curLine} curSeg={isCurLine ? cur.seg : null} vu={isCurLine && cur.v != null ? [cur.v, cur.n || 1] : null} tapa={tapa && !(abiertas && abiertas.has(i)) ? tapa : 0} onTap={onLineTap} />;
              return b.gaps.includes(i) ? <Fragment key={i}>{ren}<div class="ln-gap" /></Fragment> : ren;
            })}
            {showLabels && b.guia && <div class="blk-fin" aria-hidden="true" />}
            {!hideNotes && b.notes.map((i) => {
              const t = lines[i].text;
              const fin = /^FIN\b/i.test(t);
              return <div class={'ln ln-note' + (fin ? ' fin' : '') + (/^\(?\s*(DE NUEVO|X\d)/i.test(t) ? ' again' : '')} key={i}>{t}</div>;
            })}
          </section>
        );
      })}
    </div>
  );
}

/** texto plano para compartir (acordes encima o solo letra) */
export function songAsText(model, fmt, withChords) {
  const out = [];
  for (const b of model.blocks) {
    if (b.label) out.push('[' + b.name + ']');
    for (const i of b.lines) {
      const l = model.lines[i];
      if (l.type === 'instr') { if (withChords) out.push(l.segs.map((s) => (s.c != null ? fmt(s.c) + ' ' : '') + s.t).join('').replace(/\s+/g, ' ').trim()); continue; }
      if (!withChords) { out.push(lineText(l).trim()); continue; }
      let lyric = '', row = '';
      for (const s of l.segs) {
        if (s.c != null) {
          const ch = chordOf(s.c) ? fmt(s.c) : s.c;
          let col = lyric.length;
          if (row.length && col < row.length + 1) col = row.length + 1;
          row = row.padEnd(col, ' ') + ch;
        }
        lyric += s.t;
      }
      if (row.trim()) out.push(row.replace(/\s+$/, ''));
      out.push(lyric.replace(/\s+$/, ''));
    }
    for (const i of b.notes) out.push(model.lines[i].text);
    out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
