/* «Acordes en el tiempo»: se escucha el video de YouTube, un audio del ensayo (archivo o grabado aquí) o solo el
   reloj, y se marca con un toque cuándo cambia cada acorde. Se corrige sin empezar de cero: mover un solo cambio
   (− / +), «Aquí» (donde va la línea) o «Marcar desde aquí». Sirve para «Al ritmo» en Practicar (con la grabación)
   y para que la pantalla baje sola en Tocar siguiendo el tiempo marcado. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, MenuItem, Empty, Field, useConfirm } from '../ui/kit.jsx';
import { chordFormatter } from '../ui/SongSheet.jsx';
import { songById, modelOf, displayTitle, saveSong, setting, notify } from '../state/store.js';
import { practiceSteps } from '../engine/steps.js';
import { lineText } from '../lib/song.js';
import { hash32 } from '../lib/util.js';
import { ytId, ytStart, youtubePlayer, audioPlayer, clockPlayer, saveAudio } from '../lib/media.js';

const MIN = 0.12;
export const timingSig = (steps) => hash32(steps.map((s) => s.tok).join(' '));
/** tiempos de cada acorde (marcados o estimados por sílabas) */
export function fillTimes(steps, T, sps = 0.36) {
  const out = new Array(steps.length + 1);
  let t = 0;
  for (let k = 0; k <= steps.length; k++) {
    if (T && T[k] != null) t = T[k];
    out[k] = t;
    if (k < steps.length) {
      const nextMarked = T && T.slice(k + 1).findIndex((x) => x != null);
      if (T && T[k + 1] != null) continue;
      t += Math.max(0.6, steps[k].syl * sps);
      if (nextMarked > 0 && T[k + 1 + nextMarked] < t) t = (out[k] + T[k + 1 + nextMarked]) / 2;
    }
  }
  return out;
}
const fmtT = (x) => { const s = Math.max(0, x); return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + ',' + Math.floor((s % 1) * 10); };

export function Tiempo({ id }) {
  const song = songById.value.get(id);
  const m = song ? modelOf(song) : null;
  const steps = useMemo(() => (m ? practiceSteps(m) : []), [m]);
  const saved = song && song.timing && song.timing.n === steps.length ? song.timing : null;
  const [T, setT] = useState(() => (saved ? saved.T.slice() : new Array(steps.length + 1).fill(null)));
  const [src, setSrc] = useState(() => (saved && saved.src) || (ytId((song && song.refs || [])[0]) ? { kind: 'yt', id: ytId(song.refs[0]), start: ytStart(song.refs[0]) } : { kind: 'clock' }));
  const [sel, setSel] = useState(0);
  const [marking, setMarking] = useState(false);
  const [now, setNow] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [err, setErr] = useState(null);
  const [srcOpen, setSrcOpen] = useState(false);
  const [ytUrl, setYtUrl] = useState('');
  const [rec, setRec] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [undo, setUndo] = useState([]);
  const [confirm, confirmUi] = useConfirm();
  const box = useRef(null), pl = useRef(null), strip = useRef(null);
  const fmt = useMemo(() => chordFormatter({ shift: 0, notation: setting('notation'), key: m && m.key }), [m]);
  const times = useMemo(() => fillTimes(steps, T), [steps, T]);
  const marked = T.slice(0, steps.length).filter((x) => x != null).length;

  // cargar lo que suena
  useEffect(() => {
    if (!song) return;
    let alive = true;
    setErr(null);
    if (pl.current) { pl.current.destroy(); pl.current = null; }
    const p = src.kind === 'yt' ? youtubePlayer(box.current, src.id, src.start || 0) : src.kind === 'audio' ? audioPlayer(box.current, src.key) : Promise.resolve(clockPlayer());
    p.then((x) => { if (alive) { pl.current = x; x.rate(rate); } else x.destroy(); }).catch((e) => { if (alive) { setErr(e.message || String(e)); pl.current = clockPlayer(); } });
    if (src.kind === 'clock' && box.current) box.current.innerHTML = '';
    return () => { alive = false; };
  }, [src.kind, src.id, src.key]);
  useEffect(() => () => { if (pl.current) pl.current.destroy(); }, []);
  // reloj de la pantalla
  useEffect(() => {
    let raf = 0;
    const loop = () => { const p = pl.current; if (p) { setNow(p.time()); setPlaying(p.playing()); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const curK = useMemo(() => { let k = 0; for (let i = 0; i < steps.length; i++) if (times[i] <= now + 0.02) k = i; return k; }, [now, times, steps]);
  const show = marking ? Math.max(0, sel - 1) : (playing ? curK : sel);
  // la tira sigue a la línea roja
  useEffect(() => {
    const el = strip.current && strip.current.querySelector('[data-k="' + (playing || marking ? curK : sel) + '"]');
    if (el && strip.current) { const r = el.offsetLeft - strip.current.clientWidth * 0.35; if (Math.abs(strip.current.scrollLeft - r) > 40) strip.current.scrollTo({ left: Math.max(0, r), behavior: 'smooth' }); }
  }, [curK, sel, playing, marking]);

  if (!song) return <Page env="crear" title="Acordes en el tiempo" backTo="/crear"><Empty title="No encontré esta canción" /></Page>;
  if (!steps.length) return <Page env="crear" title="Acordes en el tiempo" backTo={'/crear/cancion/' + id}><Empty icon="music" title="Esta canción no tiene acordes" text="Primero ponle los acordes en el editor." /></Page>;

  const push = () => setUndo((u) => [...u.slice(-60), T.slice()]);
  const change = (nt) => { setT(nt); setDirty(true); };
  const playPause = () => { const p = pl.current; if (!p) return; if (p.playing()) p.pause(); else p.play(); };
  const seek = (t) => { const p = pl.current; if (p) p.seek(Math.max(0, t)); setNow(Math.max(0, t)); };
  const select = (k, doSeek) => { setSel(k); if (doSeek) seek(times[k] - 1.2); };
  const clampAt = (arr, k, t) => {
    let lo = 0, hi = Infinity;
    for (let i = k - 1; i >= 0; i--) if (arr[i] != null) { lo = arr[i] + MIN; break; }
    for (let i = k + 1; i <= steps.length; i++) if (arr[i] != null) { hi = arr[i] - MIN; break; }
    return Math.max(lo, Math.min(hi, t));
  };
  const nudge = (d) => { push(); const nt = T.slice(); nt[sel] = clampAt(nt, sel, (nt[sel] != null ? nt[sel] : times[sel]) + d); change(nt); };
  const here = () => { push(); const nt = T.slice(); nt[sel] = clampAt(nt, sel, now); change(nt); };
  const startMark = () => {
    push();
    setMarking(true);
    const p = pl.current;
    if (p && !p.playing()) { seek(Math.max(0, times[sel] - 2)); p.play(); }
  };
  const tap = () => {
    if (!marking) return;
    const t = now;
    setT((old) => {
      const nt = old.slice();
      const prevOld = nt[sel];
      nt[sel] = Math.max(t, sel > 0 && nt[sel - 1] != null ? nt[sel - 1] + MIN : 0);
      // lo que ya estaba marcado después se corre junto (no se pierde)
      if (prevOld != null) { const d = nt[sel] - prevOld; for (let i = sel + 1; i <= steps.length; i++) if (nt[i] != null) nt[i] += d; }
      return nt;
    });
    setDirty(true);
    if (sel + 1 >= steps.length) { setSel(steps.length); finish(true); } else setSel(sel + 1);
    if (navigator.vibrate) navigator.vibrate(12);
  };
  const finish = (end) => {
    setMarking(false);
    if (end) setT((old) => { const nt = old.slice(); nt[steps.length] = Math.max(now, (nt[steps.length - 1] || 0) + 1); return nt; });
    if (pl.current) pl.current.pause();
  };
  useEffect(() => {
    const k = (e) => { if (marking && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); tap(); } else if (!marking && e.key === ' ') { e.preventDefault(); playPause(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const save = () => {
    const filled = fillTimes(steps, T);
    const timing = { T: filled.map((x) => Math.round(x * 100) / 100), marked: T.map((x) => x != null), src, n: steps.length, sig: timingSig(steps), at: Date.now() };
    saveSong({ ...song, timing });
    setDirty(false);
    notify('Guardado: los acordes en el tiempo de esta canción', { kind: 'ok' });
  };
  const leave = async () => { if (!dirty || (await confirm({ title: '¿Salir sin guardar?', text: 'Se pierden las marcas que hiciste ahora.', yes: 'Salir sin guardar', danger: true }))) history.length > 1 ? history.back() : go('/crear/cancion/' + id); };
  const pickFile = async (f) => { if (!f) return; const s2 = await saveAudio(id, f, f.name); setSrc(s2); setSrcOpen(false); setDirty(true); };
  const record = async () => {
    if (rec) { rec.stop(); return; }
    try {
      const ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const mr = new MediaRecorder(ms); const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => { ms.getTracks().forEach((t) => t.stop()); setRec(null); const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }); const s2 = await saveAudio(id, blob, 'ensayo grabado'); setSrc(s2); setSrcOpen(false); setDirty(true); notify('Grabación guardada en este equipo', { kind: 'ok' }); };
      mr.start(1000); setRec(mr);
    } catch (e) { notify('No se pudo usar el micrófono', { kind: 'bad' }); }
  };
  const st = steps[Math.min(show, steps.length - 1)];
  const nx = steps[Math.min(show + 1, steps.length - 1)];
  const lineOf = (s) => (s ? lineText(m.lines[s.line]).trim() : '');
  const pps = 34;   // píxeles por segundo en la tira
  const total = times[steps.length] || 1;
  return (
    <Page env="crear" class="tiempo" title="Acordes en el tiempo" sub={displayTitle(song) + ' · ' + marked + ' de ' + steps.length + ' marcados'} onBack={leave}
      actions={<Btn kind="primary" size="sm" icon="check" onClick={save} disabled={!dirty}>Guardar</Btn>}>
      <div class="tm-src">
        <span class="chip"><Icon name={src.kind === 'yt' ? 'youtube' : src.kind === 'audio' ? 'wave' : 'metronome'} size={15} />{src.kind === 'yt' ? 'Video de YouTube' : src.kind === 'audio' ? (src.name || 'Audio') : 'Solo el reloj'}</span>
        <Btn kind="ghost" size="sm" onClick={() => setSrcOpen(true)}>Cambiar</Btn>
      </div>
      <div class={'tm-media' + (src.kind === 'yt' ? ' is-yt' : src.kind === 'clock' ? ' is-clock' : '')} ref={box} />
      {err && <p class="tip"><Icon name="info" /><span>{err} Se marca con el reloj mientras tanto.</span></p>}
      <div class="tm-transport">
        <IconBtn icon="repeat" label="5 segundos atrás" onClick={() => seek(now - 5)} />
        <IconBtn icon={playing ? 'pause' : 'play'} label={playing ? 'Pausa' : 'Reproducir'} onClick={playPause} active={playing} />
        <span class="tm-time">{fmtT(now)}</span>
        <Seg size="sm" value={rate} onChange={(r) => { setRate(r); if (pl.current) pl.current.rate(r); }} options={[{ v: 0.5, label: '½' }, { v: 0.75, label: '¾' }, { v: 1, label: '1×' }]} label="Velocidad" />
      </div>
      <div class="tm-now">
        <div class="tm-ch"><small>{marking ? 'Ahora' : playing ? 'Suena' : 'Elegido'}</small><b>{st ? fmt(st.tok) : '—'}</b></div>
        <p class="tm-line">{lineOf(st)}</p>
        <div class="tm-ch next"><small>Después</small><b>{nx && nx !== st ? fmt(nx.tok) : '—'}</b></div>
      </div>
      <div class="tm-strip" ref={strip}>
        <div class="tm-track" style={{ width: (total * pps + 40) + 'px' }}>
          {steps.map((s, k) => (
            <button type="button" data-k={k} class={'tm-b' + (k === sel ? ' sel' : '') + (T[k] == null ? ' est' : '') + ((playing || marking) && k === curK ? ' on' : '')}
              style={{ left: times[k] * pps + 'px', width: Math.max(14, (times[k + 1] - times[k]) * pps - 2) + 'px' }} onClick={() => select(k, true)}>{fmt(s.tok)}</button>
          ))}
          <i class="tm-ph" style={{ left: now * pps + 'px' }} />
        </div>
      </div>
      {marking ? (
        <div class="tm-mark">
          <button type="button" class="tm-tap" onPointerDown={(e) => { e.preventDefault(); tap(); }}>
            <b>¡Cambia!</b><small>Toca justo cuando entra {steps[sel] ? fmt(steps[sel].tok) : 'el final'} · o la barra espaciadora</small>
          </button>
          <div class="row gap center mt-s"><Btn kind="ghost" size="sm" onClick={() => { if (undo.length) { setT(undo[undo.length - 1]); setUndo(undo.slice(0, -1)); } setSel(Math.max(0, sel - 1)); }}>Deshacer el último</Btn><Btn kind="soft" size="sm" onClick={() => finish(sel >= steps.length - 1)}>Terminar</Btn></div>
        </div>
      ) : (
        <>
          <div class="tm-edit">
            <IconBtn icon="back" label="Cambio anterior" onClick={() => select(Math.max(0, sel - 1), true)} disabled={sel <= 0} />
            <Btn kind="ghost" size="sm" onClick={() => nudge(-0.05)}>−0,05 s</Btn>
            <Btn kind="ghost" size="sm" onClick={() => nudge(0.05)}>+0,05 s</Btn>
            <Btn kind="soft" size="sm" onClick={here}>Aquí</Btn>
            <IconBtn icon="next" label="Cambio siguiente" onClick={() => select(Math.min(steps.length - 1, sel + 1), true)} disabled={sel >= steps.length - 1} />
          </div>
          <Btn kind="primary" block icon="target" class="mt-s" onClick={startMark}>{marked ? 'Marcar desde este acorde' : 'Empezar a marcar'}</Btn>
          <p class="muted small mt-s">{marked ? 'Para corregir uno solo: tócalo en la tira y usa «−», «+» o «Aquí» (donde va la línea roja). Lo demás no se mueve.' : 'Dale reproducir y toca «¡Cambia!» cada vez que entra un acorde nuevo. Si te equivocas, sigue: luego corriges ese solo.'}</p>
          {undo.length > 0 && <Btn kind="ghost" size="sm" class="mt-s" onClick={() => { setT(undo[undo.length - 1]); setUndo(undo.slice(0, -1)); }}>Deshacer</Btn>}
        </>
      )}
      <Sheet open={srcOpen} onClose={() => setSrcOpen(false)} title="¿Con qué vas a marcar?">
        {(song.refs || []).filter(ytId).map((u, k) => <MenuItem icon="youtube" title={'Video de YouTube' + (k ? ' ' + (k + 1) : '')} hint={u} onClick={() => { setSrc({ kind: 'yt', id: ytId(u), start: ytStart(u) }); setSrcOpen(false); setDirty(true); }} />)}
        <Field label="Otro video de YouTube"><div class="row gap"><input class="input" value={ytUrl} onInput={(e) => setYtUrl(e.currentTarget.value)} placeholder="Pega el enlace" /><Btn kind="soft" size="sm" disabled={!ytId(ytUrl)} onClick={() => { setSrc({ kind: 'yt', id: ytId(ytUrl), start: ytStart(ytUrl) }); setSrcOpen(false); setDirty(true); }}>Usar</Btn></div></Field>
        <label class="mi"><span class="mi-ic"><Icon name="upload" /></span><span class="mi-t"><b>Un audio de este equipo</b><small>Por ejemplo, la grabación del ensayo (queda solo aquí)</small></span><input type="file" accept="audio/*" hidden onChange={(e) => pickFile(e.currentTarget.files[0])} /></label>
        <MenuItem icon="mic" title={rec ? 'Terminar la grabación' : 'Grabar el ensayo ahora'} hint={rec ? 'Grabando…' : 'Con el micrófono del celular'} onClick={record} />
        <MenuItem icon="metronome" title="Solo el reloj" hint="Sin grabación: marcas mientras tocan en vivo" onClick={() => { setSrc({ kind: 'clock' }); setSrcOpen(false); setDirty(true); }} />
      </Sheet>
      {confirmUi}
    </Page>
  );
}
