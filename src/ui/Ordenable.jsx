/* Lista que se ordena arrastrando del asa (≡) con el dedo, el mouse o las flechas del teclado.
   items: lo que hay; fila(item, k, asa): cómo se dibuja cada uno (asa: el botón para arrastrar); onMove(de, a) */
import { useRef, useState, useEffect } from 'preact/hooks';
import { Icon } from './icons.jsx';

const corre = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e).overflowY; if ((s === 'auto' || s === 'scroll') && e.scrollHeight > e.clientHeight) return e; } return document.scrollingElement; };
export const mueve = (L, de, a) => { const x = L.slice(), [y] = x.splice(de, 1); x.splice(Math.max(0, Math.min(x.length, a)), 0, y); return x; };

export function Ordenable({ items, fila, onMove, clave, class: cls }) {
  const caja = useRef(null), D = useRef(null), [d, setD] = useState(null);
  useEffect(() => () => { if (D.current) cancelAnimationFrame(D.current.raf); }, []);
  const baja = (e, k) => {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    const R = [...caja.current.children].map((x) => x.getBoundingClientRect()), sc = corre(caja.current);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* nada */ }
    D.current = { k, y0: e.clientY, y: e.clientY, s0: sc.scrollTop, sc, R, a: k };
    if (navigator.vibrate) navigator.vibrate(12);
    const paso = () => {
      const o = D.current; if (!o) return;
      // cerca del borde, la lista corre sola
      const v = o.sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : o.sc.getBoundingClientRect();
      if (o.y < v.top + 70) o.sc.scrollTop -= 7; else if (o.y > v.bottom - 70) o.sc.scrollTop += 7;
      const dy = o.y - o.y0 + (o.sc.scrollTop - o.s0), c = o.R[o.k].top + o.R[o.k].height / 2 + dy;
      let a = 0; o.R.forEach((r, j) => { if (j !== o.k && r.top + r.height / 2 < c) a++; });
      o.a = a; setD({ k: o.k, a, dy, h: o.R[o.k].height }); o.raf = requestAnimationFrame(paso);
    };
    paso();
  };
  const mover = (e) => { if (D.current) { e.preventDefault(); D.current.y = e.clientY; } };
  const suelta = (ok) => { const o = D.current; if (!o) return; cancelAnimationFrame(o.raf); D.current = null; setD(null); if (ok && o.a !== o.k) onMove(o.k, o.a); };
  const tecla = (e, k) => { const s = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!s || k + s < 0 || k + s >= items.length) return; e.preventDefault(); onMove(k, k + s); };
  return (
    <div class={'ordena' + (d ? ' moviendo' : '') + (cls ? ' ' + cls : '')} ref={caja}>
      {items.map((it, k) => {
        const y = !d ? 0 : k === d.k ? d.dy : k > d.k && k <= d.a ? -d.h : k < d.k && k >= d.a ? d.h : 0;
        const asa = (
          <button type="button" class="asa" aria-label="Mover (arrastra, o usa las flechas)" title="Arrastra para mover" onPointerDown={(e) => baja(e, k)} onPointerMove={mover}
            onPointerUp={() => suelta(true)} onPointerCancel={() => suelta(false)} onKeyDown={(e) => tecla(e, k)} onClick={(e) => e.stopPropagation()}><Icon name="mover" size={20} /></button>
        );
        return <div class={'orow' + (d && d.k === k ? ' va' : '')} key={clave ? clave(it, k) : k} style={y ? { transform: `translateY(${y}px)` } : undefined}>{fila(it, k, asa)}</div>;
      })}
    </div>
  );
}
