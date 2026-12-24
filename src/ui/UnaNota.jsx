/* Lo que se ve al practicar tocando o cantando una nota a la vez: el mástil del bajo (dónde va cada nota y cuál estás tocando) y la
   traza de la voz (qué tan cerca estás de la nota, en vivo). */
import { useEffect, useRef } from 'preact/hooks';
import { mod12, noteName } from '../lib/music.js';
import { INSTRUMENTS } from '../lib/voicings.js';

export const nota = (m, notation = 'es') => noteName(mod12(m), 'sharp', notation === 'num' ? 'num' : notation === 'en' ? 'en' : 'es');

/** notas: las de ahora, en orden [{m, s, f, g}]; hechas: cuántas ya tocó; luego: las del acorde que sigue; oigo: {m, ok} lo que suena */
export function Mastil({ notas = [], hechas = 0, luego = [], oigo, notation, zurdo, alto = 118 }) {
  const S = INSTRUMENTS.bajo.strings, todas = [...notas, ...luego.slice(0, 1)], fs = todas.map((q) => q.f).filter((f) => f > 0), lo = Math.max(1, Math.min(...fs, 99) === 99 ? 1 : Math.min(...fs) - 1), hi = Math.max(lo + 4, ...fs.map((f) => f + 1)), n = hi - lo + 1;
  const W = 340, H = alto, x0 = 34, x1 = W - 8, y0 = 16, y1 = H - 18, fw = (x1 - x0) / n, X = (f) => (zurdo ? W - 1 : 0) + (zurdo ? -1 : 1) * (f === 0 ? x0 - 11 : x0 + (f - lo + 0.5) * fw), Y = (s) => y1 - ((y1 - y0) * s) / 3, xl = (k) => (zurdo ? W - (x0 + k * fw) : x0 + k * fw);
  // dónde suena lo que oye: en el mismo lugar si es una de las que van; si no, el más cercano a la mano
  const donde = oigo ? notas.find((q) => q.m === oigo.m) || (() => { let b = null; for (let s = 0; s < 4; s++) { const f = oigo.m - S[s]; if (f === 0 || (f >= lo && f <= hi)) if (!b || (notas[0] && Math.abs(s - notas[0].s) < Math.abs(b.s - notas[0].s))) b = { s, f }; } return b; })() : null;
  const punto = (q, k, cls, r = 12) => (
    <g class={cls} key={cls + k}>{q.f === 0 ? <circle cx={X(0)} cy={Y(q.s)} r={r * 0.82} /> : <circle cx={X(q.f)} cy={Y(q.s)} r={r} />}
      <text x={X(q.f)} y={Y(q.s) + 4} text-anchor="middle">{nota(q.m, notation)}</text></g>
  );
  return (
    <svg class="mastil" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Mástil del bajo">
      {Array.from({ length: n + 1 }, (_, k) => <line key={'f' + k} x1={xl(k)} x2={xl(k)} y1={y0 - 5} y2={y1 + 5} class={k === 0 && lo === 1 ? 'ceja' : 'tra'} />)}
      {[3, 5, 7, 9, 12, 15].filter((f) => f >= lo && f <= hi).map((f) => <circle key={'m' + f} cx={X(f)} cy={(y0 + y1) / 2} r="4" class="marca" />)}
      {S.map((m, s) => <g key={'s' + s}><line x1={zurdo ? W - x0 : x0} x2={zurdo ? W - x1 : x1} y1={Y(s)} y2={Y(s)} class="cuer" style={{ strokeWidth: 3.4 - s * 0.6 }} /></g>)}
      {S.map((m, s) => !notas.concat(luego.slice(0, 1)).some((q) => q.s === s && q.f === 0) && <text key={'n' + s} x={zurdo ? W - 3 : 3} y={Y(s) + 4} class="nom" text-anchor={zurdo ? 'end' : 'start'}>{nota(m, notation === 'num' ? 'num' : notation)}</text>)}
      {Array.from({ length: n }, (_, k) => <text key={'t' + k} x={X(lo + k)} y={H - 3} class="num" text-anchor="middle">{lo + k}</text>)}
      {luego.slice(0, 1).filter((q) => !notas.some((z) => z.s === q.s && z.f === q.f)).map((q, k) => punto(q, k, 'luego', 9))}
      {notas.map((q, k) => punto(q, k, k < hechas ? 'hecha' : k === hechas ? 'ahora' : 'falta'))}
      {donde && <circle cx={X(donde.f)} cy={Y(donde.s)} r="15.5" class={'oigo' + (oigo.ok ? ' ok' : ' mal')} />}
    </svg>
  );
}

/** La voz contra la nota que va. traza: ref con [{t, d}] (d: distancia en semitonos; null = no canta); lleno: 0 a 1, cuánto falta sostener */
export function VozTraza({ traza, lleno, m, notation, tol = 0.45 }) {
  const cv = useRef(null), L = useRef(lleno); L.current = lleno;
  useEffect(() => {
    const c = cv.current; let raf = 0; const css = getComputedStyle(c), col = (k, d) => css.getPropertyValue(k).trim() || d, OK = col('--ok', '#1f8a4c'), MAL = col('--bad', '#c0392b'), LIN = col('--line2', '#ccc'), MU = col('--muted', '#777');
    const dib = () => {
      const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const g = c.getContext('2d'), now = performance.now(), R = 3.2, y = (d) => H / 2 - (Math.max(-R, Math.min(R, d)) / R) * (H / 2 - 5), x = (t) => W - 26 - ((now - t) / 3500) * (W - 26); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      g.fillStyle = OK; g.globalAlpha = 0.16; g.fillRect(0, y(tol), W, y(-tol) - y(tol)); g.globalAlpha = 1; g.strokeStyle = LIN; g.lineWidth = 1; for (const d of [-2, -1, 1, 2]) { g.globalAlpha = 0.5; g.beginPath(); g.moveTo(0, y(d)); g.lineTo(W, y(d)); g.stroke(); } g.globalAlpha = 1;
      g.strokeStyle = OK; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, y(0)); g.lineTo(W, y(0)); g.stroke();
      const T = traza.current || []; g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round'; let p = null;
      for (const q of T) { if (now - q.t > 3600) continue; if (q.d == null || (p && (q.t - p.t > 90 || Math.abs(q.d - p.d) > 3))) { p = q.d == null ? null : q; continue; } if (p) { g.strokeStyle = Math.abs(q.d) <= tol ? OK : MAL; g.beginPath(); g.moveTo(x(p.t), y(p.d)); g.lineTo(x(q.t), y(q.d)); g.stroke(); } p = q; }
      const u = T[T.length - 1]; if (u && u.d != null && now - u.t < 160) { const bien = Math.abs(u.d) <= tol; g.fillStyle = bien ? OK : MAL; g.beginPath(); g.arc(W - 26, y(u.d), 7, 0, 7); g.fill(); if (!bien) { g.fillStyle = MU; g.font = '700 15px system-ui'; g.textAlign = 'center'; g.fillText(u.d < 0 ? '↑' : '↓', W - 9, y(u.d) + 5); } }
      if (L.current > 0) { g.strokeStyle = OK; g.lineWidth = 4; g.beginPath(); g.arc(W - 26, y(0), 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, L.current)); g.stroke(); }
      raf = requestAnimationFrame(dib);
    };
    dib(); return () => cancelAnimationFrame(raf);
  }, [tol]);
  return <div class="voz-tz"><b>{m != null ? nota(m, notation) : '—'}</b><canvas ref={cv} aria-label="Tu voz y la nota" /></div>;
}
