/* Metrónomo que no se atrasa. Los golpes se programan un poquito antes en el reloj del SONIDO; con el reloj de la pantalla, cada vez que el
   celular está ocupado el pulso llega tarde y el atraso se va sumando (una canción a 80 terminaba yendo a 76).
   alPulso(n, falta, t): pulso número n (desde 0), cuántos segundos faltan para que suene, y a qué hora (performance.now) va a sonar. */
import { audioCtx } from './synth.js';

export function metronomo(bpm, alPulso) {
  const a = audioCtx(), spb = 60 / bpm, luegos = new Set(); if (!a) return { para() {}, en() {} };
  let t0 = a.currentTime + 0.15, n = 0, vivo = true;
  const mira = () => {
    if (!vivo) return; const ya = a.currentTime;
    if (t0 + n * spb < ya - 0.4) t0 = ya + 0.05 - n * spb;                     // el celular se durmió un rato: sigue desde aquí, no suelta de golpe los que faltaron
    while (vivo && t0 + n * spb < ya + 0.18) { const f = Math.max(0, t0 + n * spb - ya); alPulso(n, f, performance.now() + f * 1000); n++; }
  };
  const iv = setInterval(mira, 35), en = (f, falta) => { const x = setTimeout(() => { luegos.delete(x); if (vivo) f(); }, Math.max(0, falta * 1000)); luegos.add(x); };
  setTimeout(mira, 0);
  return { en, para() { vivo = false; clearInterval(iv); luegos.forEach(clearTimeout); } };
}
