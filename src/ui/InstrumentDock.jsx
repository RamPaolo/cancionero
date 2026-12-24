/* Panel del instrumento: el acorde que toca ahora (grande) con su dibujo para tu instrumento y el que sigue */
import { useMemo, useRef } from 'preact/hooks';
import { FretDiagram, BassDiagram, PianoKeys } from './instruments.jsx';
import { closeVoicing, rootVoicing, chordOf, mod12, noteName, transposeTok, qualWords } from '../lib/music.js';
import { setting } from '../state/store.js';

/** el acorde tal como suena después de cambiar el tono (para dibujarlo en el instrumento) */
export function soundingTok(tok, shift) {
  const c = chordOf(tok);
  if (!c || !shift) return tok;
  const n = (pc) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][mod12(pc + shift)];
  return n(c.root) + c.qual + (c.bass != null ? '/' + n(c.bass) : '');
}
/** acorde que se toca (forma) cuando hay cejilla: lo que suena menos la cejilla */
export const shapeTok = (tok, capo) => (capo ? transposeTok(tok, { shift: -capo, spell: 'sharp', notation: 'en' }) : tok);

export function InstrumentVisual({ tok, instrument, notation = 'en', capo = 0, pressed = [], wrong = [], falta = [], part = 'acordes', size = 1, big, prevRef, voz }) {
  if (!tok || !chordOf(tok)) return <div class="pr-visual muted">—</div>;
  const left = setting('leftHanded');
  if (instrument === 'guitarra' || instrument === 'ukelele' || instrument === 'charango') {
    const st = instrument === 'guitarra' ? shapeTok(tok, capo) : tok;
    return <div class="pr-visual"><FretDiagram tok={st} label={transposeTok(st, { shift: 0, spell: 'sharp', notation: notation === 'deg' ? 'en' : notation, keep: true })} instrument={instrument} left={left && instrument === 'guitarra'} size={size} /></div>;
  }
  if (instrument === 'bajo') return <div class="pr-visual"><BassDiagram tok={tok} label={transposeTok(tok, { shift: 0, spell: 'sharp', notation: notation === 'deg' ? 'en' : notation, keep: true })} notation={notation} size={size} /></div>;
  if (instrument === 'voz') {
    const c = chordOf(tok);
    return <div class="pr-visual voz-note"><span class="muted small">Nota de apoyo</span><b>{noteName(c.root, 'sharp', notation === 'num' ? 'num' : notation === 'es' ? 'es' : 'en')}</b></div>;
  }
  return <PianoVisual tok={tok} notation={notation} pressed={pressed} wrong={wrong} part={part} big={big} prevRef={prevRef} voz={voz} falta={falta} />;
}
function PianoVisual({ tok, notation, pressed, wrong, part, big, prevRef, voz, falta }) {
  const easy = part === 'facil' || setting('pianoEasy');
  const v = useMemo(() => {
    if (voz) return voz; const prev = prevRef && prevRef.current;
    const r = easy ? rootVoicing(tok) : closeVoicing(tok, prev && prev.tok !== tok ? prev.v : null);
    if (prevRef) prevRef.current = { tok, v: r };
    return r;
  }, [tok, easy, voz]);
  if (!v) return null;
  const right = part === 'bajo' ? [] : v.right;
  const leftN = part === 'derecha' || part === 'facil' ? [] : [v.left];
  const labels = notation === 'num' ? 'num' : notation === 'es' ? 'es' : setting('pianoLabels') || 'en';
  // solo las octavas que hacen falta (así las teclas se ven grandes en el celular)
  const all = [...right, ...leftN];
  let lo = Math.min(...all) - 1, hi = Math.max(...all) + 1;
  lo -= ((lo % 12) + 12) % 12;                       // hasta el Do de abajo
  hi += (12 - (((hi % 12) + 12) % 12)) % 12;         // hasta el Do de arriba
  if (hi - lo < 24) hi = lo + 24;
  return (
    <div class="pr-visual pr-piano">
      <PianoKeys lo={lo} hi={hi} right={right} left={leftN} pressed={pressed} wrong={wrong} falta={falta} labels={labels} fingers={v.fingers} big={big} />
    </div>
  );
}

export function ChordBig({ tok: raw, label, small, fmt, capo }) {
  const tok = raw ? String(raw).replace(/^\(+|\)+$/g, '') : raw;      // «(A» y «E)» son partes entre paréntesis: el acorde es A / E
  if (!tok) return <div class={'pr-chord' + (small ? ' next' : '')}><b>—</b>{label && <small>{label}</small>}</div>;
  const c = chordOf(tok);
  return (
    <div class={'pr-chord' + (small ? ' next' : '')}>
      <small>{label}</small>
      <b>{fmt ? fmt(capo ? shapeTok(tok, capo) : tok) : tok}</b>
      {!small && c && <small class="q">{qualWords(c.qual)}</small>}
    </div>
  );
}
