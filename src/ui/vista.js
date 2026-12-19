/* Qué pedazo de la canción queda a la vista mientras se canta. La pantalla se mueve lo MENOS posible:
   - si toda la letra entra en la pantalla, se acomoda una vez y no se mueve más (así, cante lo que cante, está a la vista);
   - si es larga: sabiendo el renglón, lo deja arriba con lo que sigue debajo; sabiendo solo la parte, muestra la parte entera;
     sabiendo solo la canción, se queda quieta, y si lo más probable no se ve, se corre a donde se vea más.
   Sirve igual para quien toca (Tocar) y para los que siguen (Follow); test/vista.test.mjs la prueba sin pantalla. */
export class Vista {
  constructor() { this.q = null; this.ult = -9; }
  /** t: segundos; m: {L: {renglón: [arriba, abajo]} (en la página), y, alto, arriba, abajo (lo que tapan las barras), max};
      e: {nivel, line, lines: renglones de la parte, z: [[renglón, probabilidad]…]}. Devuelve a dónde correr la página, o null */
  mira(t, m, e) {
    const K = Object.keys(m.L); if (!K.length) return null;
    const H = m.alto - m.arriba - m.abajo, y0 = m.y + m.arriba, y1 = m.y + m.alto - m.abajo, fin = (y) => Math.round(Math.max(0, Math.min(m.max, y)));
    let a0 = Infinity, b0 = -Infinity; for (const k of K) { const [a, b] = m.L[k]; if (a < a0) a0 = a; if (b > b0) b0 = b; }
    const va = (y, espera) => {                                            // hay que moverse a «y», si sigue haciendo falta un ratito
      y = fin(y); if (Math.abs(y - m.y) < 6) { this.q = null; return null; }
      if (!this.q || Math.abs(this.q.y - y) > H * 0.2) this.q = { y, at: t }; else this.q.y = y;
      if (t - this.q.at < espera || (espera && t - this.ult < 1)) return null;
      this.q = null; this.ult = t; return y;
    };
    if (b0 - a0 <= H - 4) {                                                // entra entera: todo a la vista
      if (a0 >= y0 - 2 && b0 <= y1 + 2) { this.q = null; return null; }
      return va(a0 < y0 ? a0 - m.arriba - 6 : b0 - m.alto + m.abajo + 6, 0);
    }
    if (!e) { this.q = null; return null; }
    const ve = ([a, b]) => a >= y0 - 2 && b <= y1 + 2;
    if (e.nivel >= 3 && m.L[e.line]) {
      const [a, b] = m.L[e.line], h = b - a;
      if (a >= y0 + H * 0.05 && (b + 2.6 * h <= y1 || b0 <= y1 + 2)) { this.q = null; return null; }
      return va(a - m.arriba - H * 0.2, 0);
    }
    const z = (e.z || []).filter(([l]) => m.L[l]);
    if (e.nivel === 2 && e.lines && e.lines.length) {
      const R = e.lines.map((l) => m.L[l]).filter(Boolean);
      if (R.length) { const a = Math.min(...R.map((r) => r[0])), b = Math.max(...R.map((r) => r[1])); if (ve([a, b])) { this.q = null; return null; } if (b - a <= H - 4) return va(a - m.arriba - Math.min(H * 0.08, H - (b - a)), 0.3); }
    }
    if (!e.nivel || !z.length) { this.q = null; return null; }             // duda de la canción: no se mueve
    const masa = (y) => { let s = 0; for (const [l, p] of z) { const [a, b] = m.L[l]; if (a >= y + m.arriba - 2 && b <= y + m.alto - m.abajo + 2) s += p; } return s; };
    const ya = masa(m.y); if (ya >= 0.5) { this.q = null; return null; }
    let my = null, mm = ya + 0.2; for (const [l] of z) for (const f of [0.08, 0.5]) { const y = fin(m.L[l][0] - m.arriba - H * f), s = masa(y); if (s > mm + 0.02) { mm = s; my = y; } }
    if (my == null) { this.q = null; return null; } return va(my, 0.9);
  }
}
/** mide la hoja que está en la pantalla */
export function medir(raiz, { arriba = 0, abajo = 0 } = {}) {
  const L = {}, y = window.scrollY; for (const el of raiz.querySelectorAll('.ln[data-i]')) { const r = el.getBoundingClientRect(); if (r.height && !L[el.dataset.i]) L[el.dataset.i] = [r.top + y, r.bottom + y]; }
  return { L, y, alto: window.innerHeight, arriba, abajo, max: document.documentElement.scrollHeight - window.innerHeight };
}
