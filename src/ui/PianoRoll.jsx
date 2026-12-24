/* «Notas que caen» (como los tutoriales de piano): los acordes que vienen bajan hasta el teclado.
   En «Esperar» se quedan quietos hasta que tocas bien; «Al ritmo» bajan con el tempo. */
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { PianoKeys } from './instruments.jsx';
import { closeVoicing, rootVoicing, chordOf, isBlack, mod12, noteName, NUMS } from '../lib/music.js';

const SH = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const tr = (tok, s) => { const c = chordOf(tok); if (!c) return tok; return SH[mod12(c.root + s)] + c.qual + (c.bass != null ? '/' + SH[mod12(c.bass + s)] : ''); };

export function PianoRoll({ steps, i, shift = 0, part = 'acordes', mode, playing, bpm = 80, pressed = [], wrong = [], falta = [], voces, notation = 'en', lo = 36, hi = 84 }) {
  const cv = useRef(null);
  const t0 = useRef({ i, at: performance.now() });
  // voces con enlace suave (la mano no salta)
  const voices = useMemo(() => {
    if (voces) return voces;
    const out = []; let prev = null;
    for (const s of steps) {
      const tok = tr(s.tok, shift);
      const v = part === 'facil' ? rootVoicing(tok) : closeVoicing(tok, prev);
      out.push(v); prev = v;
    }
    return out;
  }, [steps, shift, part, voces]);
  const starts = useMemo(() => { const o = []; let b = 0; for (const s of steps) { o.push(b); b += s.beats; } o.push(b); return o; }, [steps]);
  useEffect(() => { t0.current = { i, at: performance.now() }; }, [i]);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    let raf = 0;
    const whites = []; for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    const draw = () => {
      const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
      if (c.width !== W * dpr || c.height !== H * dpr) { c.width = W * dpr; c.height = H * dpr; }
      const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      const ww = W / whites.length, ppb = Math.max(26, H / 6);
      const xOf = (m) => isBlack(m) ? { x: (whites.indexOf(m - 1) + 1) * ww - ww * 0.32, w: ww * 0.64 } : { x: whites.indexOf(m) * ww, w: ww };
      // guías de las teclas Do
      g.strokeStyle = 'rgba(255,255,255,.06)';
      for (let k = 0; k < whites.length; k++) if (mod12(whites[k]) === 0) { g.beginPath(); g.moveTo(k * ww, 0); g.lineTo(k * ww, H); g.stroke(); }
      // avance dentro del acorde actual (solo «Al ritmo» sonando)
      let off = 0;
      if (mode === 'ritmo' && playing) off = Math.min(steps[i] ? steps[i].beats : 1, (performance.now() - t0.current.at) / 1000 * bpm / 60);
      const base = (starts[i] || 0) + off;
      for (let k = Math.max(0, i - 1); k < steps.length; k++) {
        const y1 = H - ((starts[k] - base) * ppb), y0 = H - ((starts[k + 1] - base) * ppb) + 3;
        if (y1 < 0) break;
        const v = voices[k]; if (!v) continue;
        const notes = [];
        if (part !== 'bajo') for (const m of v.right) notes.push([m, 'r']);
        if (part !== 'derecha' && part !== 'facil') notes.push([v.left, 'l']);
        for (const [m, h] of notes) {
          if (m < lo || m > hi) continue;
          const { x, w } = xOf(m);
          const top = Math.max(0, y0), bot = Math.min(H, y1);
          if (bot - top < 2) continue;
          const isCur = k === i;
          g.fillStyle = h === 'r' ? (isCur ? '#4f7dff' : '#3559c7') : (isCur ? '#ff9a3d' : '#d6741c');
          g.globalAlpha = k < i ? 0.25 : 1;
          const r = Math.min(6, w / 3);
          g.beginPath(); g.roundRect ? g.roundRect(x + 1.5, top, w - 3, bot - top, r) : g.rect(x + 1.5, top, w - 3, bot - top); g.fill();
          if (bot - top > 16 && w > 14) {
            g.fillStyle = '#fff'; g.font = '700 ' + Math.min(13, w * 0.5) + 'px Nunito, sans-serif'; g.textAlign = 'center';
            g.fillText(notation === 'num' ? NUMS[mod12(m)] : noteName(m, 'sharp', notation === 'es' ? 'es' : 'en'), x + w / 2, bot - 6);
          }
        }
        g.globalAlpha = 1;
        // nombre del acorde a la izquierda
        if (y0 > 0 && y0 < H - 4) { g.fillStyle = 'rgba(255,255,255,.75)'; g.font = '700 13px "Barlow Condensed", sans-serif'; g.textAlign = 'left'; g.fillText(tr(steps[k].tok, shift), 4, Math.max(14, Math.min(H - 4, (y0 + y1) / 2 + 4))); }
      }
      // línea de golpe
      g.fillStyle = 'rgba(255,214,107,.85)'; g.fillRect(0, H - 3, W, 3);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [voices, starts, i, mode, playing, bpm, part, lo, hi, notation]);
  const v = voices[i];
  return (
    <div class="roll-wrap">
      <div class="roll"><canvas ref={cv} /></div>
      <PianoKeys lo={lo} hi={hi} right={v && part !== 'bajo' ? v.right : []} left={v && part !== 'derecha' && part !== 'facil' ? [v.left] : []} pressed={pressed} wrong={wrong} falta={falta} labels={notation === 'num' ? 'num' : 'none'} />
    </div>
  );
}
