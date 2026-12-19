/* Mantiene a la vista lo que se canta (ver vista.js). sel: la hoja; e: {nivel, line, lines, z}; activo: ¿puede mover la pantalla? */
import { useEffect, useRef } from 'preact/hooks';
import { Vista, medir } from './vista.js';
export function useVista(sel, e, activo, clave, barras) {
  const st = useRef(e); st.current = e; const mover = useRef(null);
  useEffect(() => {
    if (!activo) return;
    const V = new Vista(); let sube = 0;
    const ve = () => {
      const r = document.querySelector(sel); if (!r || document.hidden || Date.now() < sube) return;
      const b = barras(); if (b.quieto) return;                             // la está moviendo con el dedo
      const y = V.mira(performance.now() / 1000, medir(r, b), st.current);
      if (y != null) { sube = Date.now() + 450; window.scrollTo({ top: y, behavior: 'smooth' }); }      // mientras se desliza no se mide
    };
    mover.current = ve; ve(); const iv = setInterval(ve, 250);
    return () => { clearInterval(iv); mover.current = null; };
  }, [activo, clave]);
}
