/* Una fila de notas para cantar o tocar en orden: la app las hace sonar, y después escucha y las va pintando de verde.
   Voz: vale en cualquier octava, y si te adelantas a la que sigue, sigue contigo. Bajo: cada nota tiene que sonar (en cualquier octava). */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Mastil, nota } from '../../ui/UnaNota.jsx';
import { Btn, IconBtn } from '../../ui/kit.jsx';
import { listenTono, mic } from '../../engine/audio.js';
import { onMidi } from '../../engine/midi.js';
import { audioCtx, guia, pluck } from '../../engine/synth.js';
import { mod12 } from '../../lib/music.js';

const CUERDA = ['Mi', 'La', 'Re', 'Sol'], TOL = 0.45;
const lejos = (m, meta) => { const d = m - meta; return ((((d + 6) % 12) + 12) % 12) - 6; };          // semitonos hasta la nota, en la octava más cercana

/** notas: [{m, d (seg), hold?, s?, f?}]; onFin({ok, total, cents, pareja, trabas}) al terminar la fila */
export function Secuencia({ notas, tipo, notation, zurdo, guiar = true, ver = true, onFin, texto }) {
  const [k, setK] = useState(0), [fase, setFase] = useState(guiar ? 'oye' : 'tu'), [fb, setFb] = useState(null), [oigo, setOigo] = useState(null), [vez, setVez] = useState(0), [pista, setPista] = useState(ver);
  const R = useRef(null); if (!R.current) R.current = { k: 0, fase: 'oye', sost: 0, sig: 0, res: [], pts: [], cs: [], trabas: 0, hasta: 0, desde: 0, ant: 0, suena: -1 };
  const cv = useRef(null), fin = useRef(onFin); fin.current = onFin;
  const pasa = (ok) => {
    const S = R.current, prom = S.cs.length ? S.cs.reduce((a, b) => a + Math.abs(b), 0) / S.cs.length : null; S.res.push(ok ? { c: prom, sd: S.cs.length > 4 ? Math.sqrt(S.cs.reduce((a, b) => a + b * b, 0) / S.cs.length - Math.pow(S.cs.reduce((a, b) => a + b, 0) / S.cs.length, 2)) : null } : null);
    S.k++; S.sost = 0; S.sig = 0; S.mal = 0; S.salio = !notas[S.k - 1]; S.cs = []; S.desde = performance.now(); setK(S.k); setPista(ver);
    if (S.k >= notas.length) { S.fase = 'fin'; setFase('fin'); const L = S.res.filter(Boolean), C = L.filter((x) => x.c != null); setTimeout(() => fin.current && fin.current({ ok: L.length, total: notas.length, trabas: S.trabas, cents: C.length ? C.reduce((a, x) => a + x.c, 0) / C.length : null, pareja: L[0] && L[0].sd }), 350); }
  };
  // la app da el ejemplo y después escucha
  useEffect(() => {
    const S = R.current, T = []; Object.assign(S, { k: 0, sost: 0, sig: 0, mal: 0, salio: true, res: [], pts: [], cs: [], desde: performance.now() }); setK(0); setFb(null); setPista(ver);
    if (!guiar && !vez) { S.fase = 'tu'; setFase('tu'); return; }
    S.fase = 'oye'; setFase('oye'); audioCtx(); let t = 250;
    notas.forEach((q, i) => { const d = Math.min(1.4, q.d || 0.4); T.push(setTimeout(() => { S.suena = i; if (tipo === 'bajo') pluck(q.m, 0, 1); else guia(q.m, d * 0.96, 0.9); }, t)); t += d * 1000; });
    T.push(setTimeout(() => { S.suena = -1; S.fase = 'tu'; S.hasta = performance.now() + 180; S.desde = performance.now(); setFase('tu'); }, t + (tipo === 'bajo' ? 350 : 60)));
    return () => T.forEach(clearTimeout);
  }, [notas, vez]);
  // el micrófono queda abierto todo el ejercicio (mientras suena la app, no se hace caso)
  useEffect(() => {
    let stop = null, vivo = true, usada = null, mala = null, ui = 0;
    const toca = (m, t) => {                                             // (bajo: por cable o por el micrófono)
      const S = R.current, q = notas[S.k]; if (S.fase !== 'tu' || !q) return;
      if (mod12(m) === mod12(q.m)) { setFb({ kind: 'ok', text: '¡Eso!' }); pasa(true); } else { S.trabas++; setPista(true); setFb({ kind: 'bad', text: 'Eso es ' + nota(m, notation) + '. Busca ' + nota(q.m, notation) + (q.s != null ? ': cuerda ' + CUERDA[q.s] + (q.f ? ', traste ' + q.f : ' al aire') : '') }); }
    };
    const off = tipo === 'bajo' ? onMidi((e) => { if (e.type === 'on') toca(e.note, performance.now()); }) : null;
    listenTono(({ r, n, t }) => {
      const S = R.current, dt = Math.min(80, t - S.ant); S.ant = t; if (!vivo || S.fase !== 'tu' || t < S.hasta) return; const q = notas[S.k]; if (!q) return;
      if (tipo === 'bajo') {
        if (t - ui > 60) { ui = t; setOigo(n ? { m: n.m, ok: mod12(n.m) === mod12(q.m) } : null); } if (!n || n.desde < S.hasta) return;
        if (mod12(n.m) === mod12(q.m)) { if (usada !== n.desde && n.desde > S.desde - 120) { usada = n.desde; toca(n.m, t); } } else if (n.dura > 230 && mala !== n.desde && usada !== n.desde) { mala = n.desde; toca(n.m, t); }
        return;
      }
      const d = r.f ? lejos(r.m, q.m) : null, hold = q.hold || Math.max(150, Math.min(420, (q.d || 0.4) * 480)), sg = notas[S.k + 1], ds = r.f && sg && sg.m !== q.m ? lejos(r.m, sg.m) : null;
      S.pts.push({ t, d, k: S.k, a: Math.min(1, S.sost / hold) }); if (S.pts.length > 900) S.pts.shift();
      if (d != null && Math.abs(d) <= TOL) { S.sost += dt; S.cs.push(d * 100); } else S.sost = Math.max(0, S.sost - dt * (q.hold ? 0.5 : 0.9));
      const an = notas[S.k - 1]; if (!S.salio && (!an || !r.f || Math.abs(lejos(r.m, an.m)) > TOL + 0.25)) S.salio = true;             // (Do-Re-Do: mientras siga en el primer Do, no es el segundo)
      S.sig = S.salio && ds != null && Math.abs(ds) <= TOL ? S.sig + dt : 0; S.mal = d != null && Math.abs(d) > TOL ? S.mal + dt : 0;
      if (S.sost >= hold) { if (!q.hold) setFb(null); pasa(true); return; }
      if (S.sig >= 170 && !q.hold) { const w = S.sig; pasa(S.sost > hold * 0.4); R.current.sost = w; return; }                    // ya va en la que sigue
      if (t - ui > 110) { ui = t; setFb(d == null || (Math.abs(d) > TOL && S.mal < 450) ? null : Math.abs(d) <= TOL ? { kind: 'ok', text: q.hold ? '¡Ahí! Sostén… ' + Math.max(0, Math.ceil((hold - S.sost) / 1000)) : '¡Ahí!' } : { kind: 'info', text: d < 0 ? 'Un poco más arriba ↑' : 'Un poco más abajo ↓' }); }
    }, { modo: tipo === 'bajo' ? 'bajo' : 'voz' }).then((s) => { stop = s; if (!vivo) s(); }).catch(() => setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }));
    return () => { vivo = false; off && off(); stop && stop(); };
  }, [notas, tipo, notation]);
  // el dibujo de la voz: cada nota es una barra a su altura, y tu voz pasa por encima
  useEffect(() => {
    const c = cv.current; if (!c) return; let raf = 0; const css = getComputedStyle(c), col = (n, d) => css.getPropertyValue(n).trim() || d, OK = col('--ok', '#1f8a4c'), MAL = col('--bad', '#c0392b'), AC = col('--chord', '#2458c5'), LIN = col('--line2', '#ccc'), INK = col('--muted', '#777');
    const ms = notas.map((q) => q.m); let lo = Math.min(...ms) - 2.5, hi = Math.max(...ms) + 2.5; if (hi - lo < 11) { const z = (11 - hi + lo) / 2; lo -= z; hi += z; } const du = notas.map((q) => Math.max(0.2, q.d || 0.4)), tot = du.reduce((a, b) => a + b, 0);
    const dib = () => {
      const S = R.current, dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
      const g = c.getContext('2d'), y = (m) => H - ((m - lo) / (hi - lo)) * H, an = Math.max(12, Math.min(26, (H / (hi - lo)) * 1.05)); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); let x = 6; const X = [];
      for (let i = 0; i < notas.length; i++) {
        const w = ((W - 12) * du[i]) / tot, m = notas[i].m, hecho = i < S.k, est = S.res[i]; X.push([x, w]); g.globalAlpha = S.fase === 'oye' && S.suena !== i ? 0.45 : i > S.k && S.fase === 'tu' ? 0.5 : 1; g.fillStyle = S.fase === 'oye' ? (S.suena === i ? AC : LIN) : hecho ? (est ? OK : LIN) : i === S.k && S.fase === 'tu' ? AC : LIN;
        g.beginPath(); g.roundRect ? g.roundRect(x + 1, y(m) - an / 2, Math.max(4, w - 2), an, 6) : g.rect(x + 1, y(m) - an / 2, Math.max(4, w - 2), an); g.fill(); g.globalAlpha = 1;
        if (w > 24) { g.fillStyle = (S.fase === 'oye' ? S.suena === i : hecho ? est : i === S.k) ? '#fff' : INK; g.font = '700 ' + Math.min(13, an * 0.7) + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nota(m, notation), x + w / 2, y(m) + 0.5); } x += w;
      }
      g.lineWidth = 3; g.lineCap = 'round'; let p = null; const now = performance.now();
      for (const q of S.pts) { if (q.d == null || !X[q.k]) { p = null; continue; } const [x0, w] = X[q.k], px = x0 + 3 + (w - 6) * q.a, py = y(notas[q.k].m + q.d); if (p && p.k === q.k && q.t - p.t < 90 && Math.abs(p.d - q.d) < 3) { g.strokeStyle = Math.abs(q.d) <= TOL ? '#ffd43b' : MAL; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(px, py); g.stroke(); } p = { ...q, x: px, y: py }; }
      if (p && now - p.t < 160) { g.fillStyle = Math.abs(p.d) <= TOL ? '#ffd43b' : MAL; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 7, 0, 7); g.fill(); g.stroke(); }
      raf = requestAnimationFrame(dib);
    };
    dib(); return () => cancelAnimationFrame(raf);
  }, [notas, notation]);
  const q = notas[k], sig = notas[k + 1];
  return (
    <div class="sec">
      {tipo === 'bajo' ? <>
        <div class="sec-fila">{notas.length > 1 ? notas.map((z, i) => <span class={i < k ? 'ok' : i === k && fase === 'tu' ? 'on' : ''} key={i}>{nota(z.m, notation)}</span>) : <b class="sec-gr">{nota(notas[0].m, notation)}</b>}</div>
        <Mastil notas={q && pista ? [q] : []} luego={pista && sig ? [sig] : []} oigo={fase === 'tu' ? oigo : null} notation={notation} zurdo={zurdo} alto={128} />
      </> : <canvas class="sec-voz" ref={cv} aria-label="Las notas y tu voz" />}
      <p class={'pr-feedback ' + (fb && fase === 'tu' ? fb.kind : 'info')} role="status">{fase === 'oye' ? 'Escucha…' : fase === 'fin' ? '¡Muy bien!' : fb ? fb.text : texto || (tipo === 'bajo' ? 'Ahora tócala tú' : 'Ahora tú')}</p>
      <div class="row gap center">
        <IconBtn icon="speaker" label="Oírla otra vez" onClick={() => { audioCtx(); setVez((v) => v + 1); }} />
        {!pista && tipo === 'bajo' && <Btn kind="ghost" size="sm" onClick={() => setPista(true)}>Muéstrame dónde</Btn>}
        <IconBtn icon="next" label="Saltar" onClick={() => { R.current.trabas++; if (R.current.fase === 'tu') pasa(false); }} />
      </div>
    </div>
  );
}
