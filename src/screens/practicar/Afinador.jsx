/* Afinador: oye una cuerda (o la voz) y dice qué nota es y cuánto le falta. En automático reconoce sola qué cuerda estás tocando. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Page, Btn, Seg, Stepper } from '../../ui/kit.jsx';
import { Icon } from '../../ui/icons.jsx';
import { nota } from '../../ui/UnaNota.jsx';
import { setting, setSetting } from '../../state/store.js';
import { listenTono, mic } from '../../engine/audio.js';
import { audioCtx, guia, pluck } from '../../engine/synth.js';
import { keepAwake } from '../../lib/util.js';

const I = {
  guitarra: { label: 'Guitarra', modo: 'cuerda', c: [40, 45, 50, 55, 59, 64] },
  bajo: { label: 'Bajo', modo: 'bajo', c: [28, 33, 38, 43] },
  charango: { label: 'Charango', modo: 'cuerda', c: [67, 72, 64, 69, 76] },
  ukelele: { label: 'Ukelele', modo: 'cuerda', c: [67, 60, 64, 69] },
  voz: { label: 'Voz y otros', modo: 'voz', c: null },
};
const nt = () => (setting('notation') === 'num' ? 'num' : setting('notation') === 'en' || setting('notation') === 'deg' ? 'en' : 'es');

export function Afinador() {
  const ini = setting('instrument'); const [cual, setCual] = useState(I[ini] ? ini : 'guitarra'), [va, setVa] = useState(false), [fija, setFija] = useState(null), [v, setV] = useState(null), [err, setErr] = useState(null), T = I[cual], la = setting('la4') || 440;
  const pin = useRef(null); pin.current = fija;
  useEffect(() => { keepAwake.want = true; keepAwake(true); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  useEffect(() => {
    if (!va) return; let stop = null, vivo = true, H = [], ui = 0, calla = 0, bien = 0; const corre = 12 * Math.log2(la / 440);
    Afinador.calla = (ms) => { calla = performance.now() + ms; H = []; };
    listenTono(({ r, t }) => {
      if (!vivo || t < calla) return; if (r.f && r.c > 0.9) H.push({ t, m: r.m - corre }); while (H.length && t - H[0].t > 420) H.shift(); if (t - ui < 70) return; ui = t;
      if (H.length < 7) { if (!H.length) { bien = 0; setV((x) => (x && !x.viejo ? { ...x, viejo: true } : x)); } return; }
      const L = H.map((q) => q.m).sort((a, b) => a - b), m = L[L.length >> 1]; if (L[Math.floor(L.length * 0.85)] - L[Math.floor(L.length * 0.15)] > 1) return;       // todavía se está acomodando
      const S = T.c; let meta; if (!S) meta = Math.round(m); else if (pin.current != null) meta = S[pin.current]; else { meta = S.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a)); if (Math.abs(meta - m) > 2.6) { const o = S.find((q) => Math.abs(Math.abs(q - m) - 12) < 1); meta = o != null ? o : meta; } }
      const d = m - meta, c = Math.round(d * 100); bien = Math.abs(c) <= 4 ? bien + 1 : 0; setV({ meta, c, d, m, i: S ? S.indexOf(meta) : -1, ok: bien >= 4, viejo: false });
    }, { modo: T.modo }).then((s) => { stop = s; if (!vivo) s(); }).catch(() => { setErr(mic.value.error || 'No se pudo usar el micrófono'); setVa(false); });
    return () => { vivo = false; stop && stop(); };
  }, [va, cual, la]);
  const c = v ? Math.max(-50, Math.min(50, v.c)) : 0, toca = (i) => { audioCtx(); setFija(fija === i ? null : i); setV(null); if (fija !== i) { if (Afinador.calla) Afinador.calla(1500); if (cual === 'bajo') pluck(T.c[i], 0, 1); else guia(T.c[i], 1.2, 0.8); } };
  const dice = !v ? (va ? 'Toca una cuerda' : '') : v.ok ? '¡Afinada!' : Math.abs(v.c) <= 4 ? 'Ahí…' : (T.c ? (v.c < 0 ? 'Está baja: aprieta' : 'Está alta: afloja') : v.c < 0 ? 'Está un poco baja ↑' : 'Está un poco alta ↓') + (Math.abs(v.c) > 60 ? ' bastante' : ' un poquito');
  return (
    <Page env="practicar" title="Afinador" sub="Con el micrófono del celular" backTo="/practicar">
      <Seg value={cual} onChange={(x) => { setCual(x); setFija(null); setV(null); }} size="sm" class="mb" options={Object.keys(I).map((k) => ({ v: k, label: I[k].label }))} label="Qué afinas" />
      <div class={'card afina' + (v && v.ok ? ' bien' : '') + (v && v.viejo ? ' viejo' : '')}>
        <div class="af-n"><b>{v ? nota(v.meta, nt()) : '—'}</b><small>{v ? (v.c > 0 ? '+' : v.c < 0 ? '−' : '') + Math.abs(v.c) : ''}</small></div>
        <div class="af-b" role="img" aria-label={v ? v.c + ' centésimas' : 'Sin sonido'}><i class="z" />{[-50, -25, 25, 50].map((x) => <i class="r" style={{ left: 50 + x + '%' }} />)}{v && <u style={{ left: 50 + c + '%' }} />}</div>
        <p class={'pr-feedback ' + (v && v.ok ? 'ok' : 'info')} role="status">{err || dice || 'Toca «Escuchar» y luego una cuerda.'}</p>
        {!va && <Btn kind="primary" icon="mic" onClick={() => { audioCtx(); setErr(null); setVa(true); }}>Escuchar</Btn>}
      </div>
      {T.c && <>
        <div class="af-c">{T.c.map((m, i) => <button type="button" class={(fija === i ? 'on ' : '') + (v && !v.viejo && v.i === i ? (v.ok ? 'bien' : 'va') : '')} onClick={() => toca(i)} aria-pressed={fija === i}><b>{nota(m, nt())}</b><small>{T.c.length - i}ª</small></button>)}</div>
        <p class="muted small af-nota">{fija == null ? 'Sola reconoce la cuerda. Toca una para oír su nota y afinar esa.' : 'Afinando esa cuerda. Tócala otra vez para volver al automático.'}</p>
      </>}
      <div class="row gap center mt"><span class="muted small">La =</span><Stepper small value={la} min={430} max={450} step={1} onChange={(x) => setSetting('la4', x)} format={(x) => x + ' Hz'} label="La de referencia" /></div>
      <p class="muted small af-nota"><Icon name="info" size={13} /> 440 es lo normal. Cámbialo solo si el órgano o el piano de la capilla está más alto o más bajo.</p>
    </Page>
  );
}
