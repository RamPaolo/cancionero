/* Ejercicios para la voz y para el bajo (los patrones están en engine/ejercicios.js). La app da el ejemplo, escucha, y sube solita. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Page, Btn, Seg, Empty, IconBtn } from '../../ui/kit.jsx';
import { Icon } from '../../ui/icons.jsx';
import { Secuencia } from './Secuencia.jsx';
import { nota } from '../../ui/UnaNota.jsx';
import { setting, setSetting, settings, updateProgress } from '../../state/store.js';
import { ejercicio, EJERCICIOS, vueltas, inventa, notasBajo, notaAlAzar, TONOS_BAJO, TIPOS_VOZ } from '../../engine/ejercicios.js';
import { listenTono, mic } from '../../engine/audio.js';
import { audioCtx } from '../../engine/synth.js';
import { midiName } from '../../lib/music.js';
import { keepAwake } from '../../lib/util.js';
import { go } from '../../ui/router.js';

const nt = () => (setting('notation') === 'num' ? 'num' : setting('notation') === 'en' || setting('notation') === 'deg' ? 'en' : 'es');

/** hasta dónde llega la voz de quien practica (lo mide aquí, o lo elige: hombre, mujer, niño) */
const rango = () => ({ lo: setting('vozLo') || 45, hi: setting('vozHi') || 64 });
function guardaRango(lo, hi) { setSetting('vozLo', lo); setSetting('vozHi', hi); setSetting('vozCentro', Math.round(lo + (hi - lo) * 0.55)); }

/** ¿Hasta dónde llega tu voz? Se canta la más grave y la más aguda que salgan cómodas */
function Rango({ onListo }) {
  const [paso, setPaso] = useState(0), [oye, setOye] = useState(null), [lleno, setLleno] = useState(0), [err, setErr] = useState(null), V = useRef([]);
  useEffect(() => {
    if (paso > 1) return; let stop = null, vivo = true, H = [], ui = 0;
    const desde = performance.now() + 500;
    listenTono(({ r, t }) => {
      if (!vivo) return; if (t - ui > 80) { ui = t; setOye(r.f ? Math.round(r.m) : null); } if (t < desde) return;
      H.push({ t, m: r.f ? r.m : null }); while (H.length && t - H[0].t > 800) H.shift(); const L = H.filter((q) => q.m != null).map((q) => q.m); const lleva = L.length ? Math.max(...L) - Math.min(...L) < 1.6 ? L.length / Math.max(30, H.length) : 0 : 0; setLleno(H.length > 25 ? lleva : 0);
      if (H.length > 30 && t - H[0].t > 700 && L.length > H.length * 0.88 && Math.max(...L) - Math.min(...L) < 1.6) { const m = Math.round(L.sort((a, b) => a - b)[L.length >> 1]); if (paso === 1 && m < V.current[0] + 5) { setErr('Esa está muy cerca de la grave: sube más.'); H = []; return; } vivo = false; setErr(null); V.current[paso] = m; setTimeout(() => setPaso(paso + 1), 350); }
    }, { modo: 'voz' }).then((s) => { stop = s; if (!vivo) s(); }).catch(() => setErr(mic.value.error || 'No se pudo usar el micrófono'));
    return () => { vivo = false; stop && stop(); };
  }, [paso]);
  useEffect(() => { if (paso === 2) { guardaRango(V.current[0], V.current[1]); updateProgress('ej-rango', 'voz', (p) => ({ ...p, plays: (p.plays || 0) + 1 })); } }, [paso]);
  if (paso === 2) return <div class="card score-card"><h2>Tu rango</h2><p class="big">{midiName(V.current[0], nt())} a {midiName(V.current[1], nt())}</p><p class="muted">{V.current[1] - V.current[0]} semitonos. Desde ahora los ejercicios y la voz de apoyo de las canciones se acomodan a tu voz.</p><div class="row gap center mt"><Btn kind="soft" icon="repeat" onClick={() => { V.current = []; setPaso(0); }}>Otra vez</Btn><Btn kind="primary" onClick={onListo}>Seguir con los ejercicios</Btn></div></div>;
  return (
    <div class="card score-card"><h2>{paso === 0 ? 'Canta tu nota más grave' : 'Ahora la más aguda'}</h2><p class="muted">{paso === 0 ? 'Con una «a», cómoda, sin forzar. Sostenla un segundo.' : 'Sin gritar ni forzar la garganta. Sostenla un segundo.'}</p>
      <p class="big">{oye != null ? midiName(oye, nt()) : '…'}</p><div class="bar"><i style={{ width: Math.round(lleno * 100) + '%' }} /></div>{err && <p class="tip"><Icon name="info" /><span>{err}</span></p>}</div>
  );
}

export function EjercicioPage({ id }) {
  const e = ejercicio(id); const [va, setVa] = useState(false), [v, setV] = useState(0), [hist, setHist] = useState([]), [tono, setTono] = useState(7), [bien, setBien] = useState(0);
  useEffect(() => { keepAwake.want = true; keepAwake(true); window.scrollTo(0, 0); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  useEffect(() => { setVa(false); setV(0); setHist([]); setBien(0); }, [id]);
  const B = useMemo(() => (e && e.tipo === 'voz' && e.pat ? vueltas(e, rango()) : []), [id, settings.value.vozLo, settings.value.vozHi]), azar = useRef(null);
  const notas = useMemo(() => {
    if (!e || !va) return null; if (e.pat) return e.pat.map((iv) => ({ m: B[v] + iv, d: e.largo, hold: e.hold }));
    if (e.azar) { const { lo, hi } = rango(); return inventa(Math.min(8, 3 + Math.floor(bien / 2)), Math.round(lo + (hi - lo) * 0.35)).map((m) => ({ m, d: e.largo })); }
    if (id === 'b-notas') return [(azar.current = notaAlAzar(azar.current, bien < 10))];
    return notasBajo(id, tono);
  }, [id, va, v, tono, B]);
  if (!e) return <Page env="practicar" title="Ejercicio" backTo="/practicar?t=piezas"><Empty title="No encontré ese ejercicio" /></Page>;
  const total = e.pat ? B.length : id === 'b-notas' ? 20 : null, acabo = va && total != null && v >= total;
  const fin = (r) => {
    const buena = r.ok === r.total && !r.trabas; setHist((h) => [...h, { ...r, buena }]); if (buena || (e.azar && r.ok >= r.total - 1)) setBien((b) => b + 1); else if (e.azar) setBien((b) => Math.max(0, b - 1));
    updateProgress('ej-' + id, e.tipo, (p) => ({ ...p, plays: (p.plays || 0) + 1, ok: (p.ok || 0) + r.ok, miss: (p.miss || 0) + (r.total - r.ok) + r.trabas }));
    setTimeout(() => setV((x) => x + 1), id === 'b-notas' ? 250 : 900);
  };
  const ok = hist.reduce((a, x) => a + x.ok, 0), tot = hist.reduce((a, x) => a + x.total, 0), C = hist.filter((x) => x.cents != null), cents = C.length ? C.reduce((a, x) => a + x.cents, 0) / C.length : null, P = hist.filter((x) => x.pareja != null), pareja = P.length ? P.reduce((a, x) => a + x.pareja, 0) / P.length : null, ult = hist[hist.length - 1];
  const otros = EJERCICIOS.filter((x) => x.tipo === e.tipo), sig = otros[otros.indexOf(e) + 1];
  return (
    <Page env="practicar" title={e.t} sub={e.tipo === 'voz' ? 'Ejercicio para la voz' : 'Ejercicio para el bajo'} backTo="/practicar?t=piezas" actions={<IconBtn icon="target" label="Afinador" onClick={() => go('/practicar/afinador')} />}>
      <p class="muted mb">{e.d}</p>
      {!va ? <div class="card score-card">
        {e.tipo === 'voz' && id !== 'rango' && <><p class="muted small">Tu voz va de <b>{midiName(rango().lo, nt())}</b> a <b>{midiName(rango().hi, nt())}</b>{setting('vozLo') ? '' : ' (todavía no la medimos)'}.</p>
          {!setting('vozLo') && <Seg value={null} onChange={(x) => { const T = TIPOS_VOZ.find((y) => y.v === x); guardaRango(T.lo, T.hi); }} size="sm" options={TIPOS_VOZ.map((x) => ({ v: x.v, label: x.label }))} label="Tipo de voz" />}
          <p class="mt-s"><button type="button" class="linkish" onClick={() => go('/practicar/ejercicio/rango')}>Medir mi rango con el micrófono</button></p></>}
        {e.tipo === 'bajo' && id !== 'b-notas' && <Seg value={tono} onChange={setTono} size="sm" options={TONOS_BAJO.map(([pc]) => ({ v: pc, label: nota(pc, nt()) }))} label="Tono" class="mb" />}
        <Btn kind="primary" icon="play" onClick={() => { audioCtx(); setHist([]); setBien(0); setV(0); setVa(true); }}>Empezar</Btn>
        <p class="muted small mt-s">{e.tipo === 'voz' ? 'Un lugar tranquilo ayuda. Con audífonos, mejor.' : 'Pon el celular cerca del parlante del bajo.'}</p>
      </div>
        : id === 'rango' ? <Rango onListo={() => go('/practicar/ejercicio/cinco')} />
          : acabo ? <div class="card score-card"><h2>¡Terminaste!</h2><p class="big">{Math.round((100 * ok) / Math.max(1, tot))}%</p><p class="muted">{ok} de {tot} notas{cents != null ? ' · afinación: a ' + Math.round(cents) + ' centésimas en promedio' : ''}{e.hold && pareja != null ? ' · pareja: ' + (pareja < 14 ? 'muy bien' : pareja < 25 ? 'bien, puede quedar más quieta' : 'se mueve bastante: apóyala con más aire') : ''}</p>
            <div class="row gap center wrap mt"><Btn kind="soft" icon="repeat" onClick={() => { setHist([]); setBien(0); setV(0); }}>Otra vez</Btn>{sig && <Btn kind="primary" onClick={() => go('/practicar/ejercicio/' + sig.id)}>{sig.t}</Btn>}</div></div>
            : <>
              <Secuencia key={v + ':' + tono} notas={notas} tipo={e.tipo} notation={nt()} zurdo={setting('leftHanded')} guiar={id !== 'b-notas'} ver={id !== 'b-notas'} onFin={fin} texto={id === 'b-notas' ? 'Tócala en cualquier lugar del mástil' : null} />
              <p class="sec-pie muted small">{total != null ? 'Vuelta ' + Math.min(total, v + 1) + ' de ' + total : 'Van ' + hist.length}{ult ? ' · la anterior: ' + ult.ok + ' de ' + ult.total + (ult.cents != null ? ', a ' + Math.round(ult.cents) + ' centésimas' : '') : ''}</p>
              <div class="row gap center mt-s"><Btn kind="ghost" size="sm" icon="stop" onClick={() => { setVa(false); setV(0); }}>Terminar</Btn></div>
            </>}
    </Page>
  );
}
