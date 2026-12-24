/* Diagramas: acorde en el diapasón (guitarra, ukelele, charango), bajo y teclado de piano */
import { frettedShape, bassPositions, INSTRUMENTS } from '../lib/voicings.js';
import { closeVoicing, mod12, isBlack, noteName, NUMS, chordOf } from '../lib/music.js';

export function FretDiagram({ tok, label, instrument = 'guitarra', left, size = 1, muted }) {
  const sh = frettedShape(tok, instrument);
  const inst = INSTRUMENTS[instrument];
  if (!sh || !inst) return <div class="dgm dgm-none"><b>{label}</b><small>—</small></div>;
  const n = inst.strings.length, rows = 4;
  const W = 18 * (n - 1) + 28, H = 22 * rows + 34;
  const sx = (i) => 14 + (left ? (n - 1 - i) : i) * 18;
  const fy = (f) => 22 + (f - sh.base + 0.5) * 22;
  return (
    <figure class={'dgm' + (muted ? ' muted' : '')} style={{ '--dgm': size }}>
      <figcaption>{label}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width={W * size} height={H * size} aria-label={'Acorde ' + label}>
        {sh.base === 1 ? <rect x={sx(left ? n - 1 : 0) - 1} y="20" width={18 * (n - 1) + 2} height="3.5" rx="1" class="nut" /> : <text x={left ? W - 2 : 2} y={fy(sh.base) + 4} class="fretno" text-anchor={left ? 'end' : 'start'}>{sh.base}</text>}
        {Array.from({ length: rows + 1 }, (_, r) => <line x1={sx(0)} x2={sx(n - 1)} y1={22 + r * 22} y2={22 + r * 22} class="fret" />)}
        {inst.strings.map((_, i) => <line x1={sx(i)} x2={sx(i)} y1="22" y2={22 + rows * 22} class="str" />)}
        {sh.barre && <rect x={Math.min(sx(sh.barre.from), sx(sh.barre.to)) - 6} y={fy(sh.barre.fret) - 7} width={Math.abs(sx(sh.barre.to) - sx(sh.barre.from)) + 12} height="14" rx="7" class="barre" />}
        {sh.frets.map((f, i) => (f < 0
          ? <text x={sx(i)} y="15" class="mute" text-anchor="middle">×</text>
          : f === 0 ? <circle cx={sx(i)} cy="11" r="4.2" class="open" />
            : (sh.barre && f === sh.barre.fret && i >= sh.barre.from) ? null : <circle cx={sx(i)} cy={fy(f)} r="6.6" class="dot" />))}
      </svg>
    </figure>
  );
}

export function BassDiagram({ tok, label, notation = 'en', size = 1 }) {
  const p = bassPositions(tok);
  if (!p) return null;
  const inst = INSTRUMENTS.bajo, n = 4, maxF = Math.max(5, p.root.fret + 3);
  const minF = Math.max(0, Math.min(p.root.fret, p.fifth.fret) - 1);
  const rows = Math.min(6, maxF - minF + 1);
  const W = 26 * rows + 30, H = 18 * (n - 1) + 30;
  const fx = (f) => 22 + (f - minF) * 26 - 13;
  const sy = (s) => 10 + (n - 1 - s) * 18;
  const dots = [['root', p.root], ['fifth', p.fifth], ['octave', p.octave]].filter(([, d]) => d && d.string < 4 && ((d.fret === 0 && minF === 0) || (d.fret >= minF + 1 && d.fret <= minF + rows)));
  return (
    <figure class="dgm dgm-bass" style={{ '--dgm': size }}>
      <figcaption>{label} <small>· {noteName(p.pc, 'sharp', notation === 'num' ? 'num' : notation === 'es' ? 'es' : 'en')}</small></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} width={W * size} height={H * size} aria-label={'Bajo ' + label}>
        {Array.from({ length: n }, (_, s) => <line x1="22" x2={22 + rows * 26} y1={sy(s)} y2={sy(s)} class="str" style={{ strokeWidth: 1 + s * 0.4 }} />)}
        {Array.from({ length: rows + 1 }, (_, r) => <line x1={22 + r * 26} x2={22 + r * 26} y1={sy(3)} y2={sy(0)} class={r === 0 && minF === 0 ? 'nut-v' : 'fret'} />)}
        {inst.names.map((nm, s) => <text x="2" y={sy(s) + 4} class="sname">{nm[0]}</text>)}
        {Array.from({ length: rows }, (_, r) => <text x={22 + r * 26 + 13} y={H - 2} class="fretno" text-anchor="middle">{minF + r + 1}</text>)}
        {dots.map(([k, d]) => (d.fret === 0
          ? <circle cx="16" cy={sy(d.string)} r="5" class={'bd-' + k} />
          : <g><circle cx={fx(d.fret)} cy={sy(d.string)} r="7.5" class={'bd-' + k} />
            {k === 'root' && <text x={fx(d.fret)} y={sy(d.string) + 3.5} class="bd-t" text-anchor="middle">1</text>}
            {k === 'fifth' && <text x={fx(d.fret)} y={sy(d.string) + 3.5} class="bd-t" text-anchor="middle">5</text>}</g>))}
      </svg>
    </figure>
  );
}

/** Teclado: lo (MIDI) a hi; marca notas de la mano derecha, el bajo y las que se están tocando */
export function PianoKeys({ lo = 48, hi = 84, right = [], left = [], pressed = [], wrong = [], falta = [], labels = 'none', fingers, notation = 'en', compact, onKey, big }) {
  const whites = [];
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
  const ww = 100 / whites.length;
  const posOf = (m) => whites.indexOf(m);
  const R = new Set(right), L = new Set(left), PR = new Set(pressed), WR = new Set(wrong), FA = new Set(falta);
  const lab = (m) => {
    if (labels === 'none') return null;
    if (labels === 'num') return NUMS[mod12(m)];
    if (labels === 'fingers' && fingers) { const k = right.indexOf(m); return k >= 0 ? String(fingers[k]) : (L.has(m) ? '5' : null); }
    return noteName(m, 'sharp', labels === 'es' ? 'es' : 'en');
  };
  const cls = (m) => (WR.has(m) ? ' wrong' : '') + (FA.has(m) ? ' falta' : '') + (PR.has(m) && !FA.has(m) ? ' down' : '') + (R.has(m) ? ' r' : '') + (L.has(m) ? ' l' : '');
  return (
    <div class={'piano' + (compact ? ' compact' : '') + (big ? ' big' : '')} role="img" aria-label="Teclado">
      {whites.map((m, i) => {
        const t = (R.has(m) || L.has(m) || labels === 'all-num' || labels === 'all') ? lab(m) : null;
        return (
          <div class={'wk' + cls(m) + (mod12(m) === 0 ? ' c' : '')} style={{ left: i * ww + '%', width: ww + '%' }} onPointerDown={onKey && (() => onKey(m))} key={m}>
            {t && <span>{t}</span>}
            {mod12(m) === 0 && labels !== 'none' && !t && <i>{labels === 'num' ? '1' : noteName(m, 'sharp', labels === 'es' ? 'es' : 'en') + (Math.floor(m / 12) - 1)}</i>}
          </div>
        );
      })}
      {Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).filter(isBlack).map((m) => {
        const i = posOf(m - 1);
        const t = (R.has(m) || L.has(m)) ? lab(m) : null;
        return (
          <div class={'bk' + cls(m)} style={{ left: (i + 1) * ww - ww * 0.32 + '%', width: ww * 0.64 + '%' }} onPointerDown={onKey && (() => onKey(m))} key={m}>
            {t && <span>{t}</span>}
          </div>
        );
      })}
    </div>
  );
}

/** Acorde de piano listo para mostrar (voz cercana al anterior) */
export function pianoChord(tok, prev) {
  const v = closeVoicing(tok, prev);
  return v;
}
export function chordName(tok) { return chordOf(tok) ? tok : null; }
