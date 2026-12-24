/* Piezas de notas («Notas que caen», como los tutoriales de piano): las notas bajan hasta el teclado.
   Esperar: se quedan quietas hasta que tocas las notas que van (teclado por cable, piano por el micrófono, o en la pantalla).
   A tiempo: bajan con el tempo; la app puede tocar la otra mano. Con números (Do = 1) si se prefiere. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Page, IconBtn, Seg, Btn, Sheet, Field, Stepper, Switch, Empty } from '../ui/kit.jsx';
import { PianoKeys } from '../ui/instruments.jsx';
import { pieceById, LEVELS } from '../state/library.js';
import { setting, setSetting, notify } from '../state/store.js';
import { listen, makeHearer, mic } from '../engine/audio.js';
import { midi, enableMidi, onMidi, pressed as midiPressed, noteOn, noteOff } from '../engine/midi.js';
import { pianoOn, pianoOff, audioCtx } from '../engine/synth.js';
import { isBlack, noteName, NUMS, mod12 } from '../lib/music.js';
import { keepAwake } from '../lib/util.js';

const LOOK = 4;            // pulsos que se ven arriba

export function NotasPractice({ id }) {
  const pc = pieceById(id);
  const sc = pc && pc.score;
  const [hand, setHand] = useState('ambas');
  const [mode, setMode] = useState('esperar');
  const [pct, setPct] = useState(70);
  const [playing, setPlaying] = useState(false);
  const [other, setOther] = useState(true);
  const [beat, setBeat] = useState(0);
  const [down, setDown] = useState([]);
  const [opts, setOpts] = useState(false);
  const [done, setDone] = useState(false);
  const [oye, setOye] = useState(false), [fb, setFb] = useState(null), [falta, setFalta] = useState([]);      // con el micrófono
  const labels = setting('notation') === 'num' ? 'num' : setting('notation') === 'es' ? 'es' : 'en';
  const notes = useMemo(() => (sc ? sc.notes.map((n, k) => ({ k, t: n[0], d: n[1], m: n[2], h: n[3] === 1 ? 1 : 0 })) : []), [sc]);
  const mine = (n) => hand === 'ambas' || (hand === 'derecha' ? n.h === 0 : n.h === 1);
  const range = useMemo(() => {
    let lo = 127, hi = 0; for (const n of notes) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
    lo = Math.max(21, lo - 2); hi = Math.min(108, hi + 2);
    while (isBlack(lo)) lo--; while (isBlack(hi)) hi++;
    if (hi - lo < 14) hi = lo + 14;
    return [lo, hi];
  }, [notes]);
  const bpm = (sc && sc.bpm) || 80;
  const end = sc ? sc.end || Math.max(...notes.map((n) => n.t + n.d)) : 0;
  const groups = useMemo(() => {            // momentos en que empiezan notas de mi mano (para «Esperar»)
    const s = new Set(); for (const n of notes) if (mine(n)) s.add(Math.round(n.t * 1000) / 1000);
    return [...s].sort((a, b) => a - b);
  }, [notes, hand]);
  const beatRef = useRef(0); beatRef.current = beat;
  useEffect(() => { keepAwake.want = true; keepAwake(true); enableMidi().catch(() => {}); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  // lo que hay que tocar ahora (Esperar): las notas de mi mano que empiezan en este momento
  const gi = groups.findIndex((g) => g >= beat - 0.001);
  const want = mode === 'esperar' && gi >= 0 && Math.abs(groups[gi] - beat) < 0.002 ? notes.filter((n) => mine(n) && Math.abs(n.t - groups[gi]) < 0.002).map((n) => n.m) : [];
  const oyeRef = useRef(false); oyeRef.current = oye;
  // teclas que suenan (cable + pantalla)
  useEffect(() => onMidi((e) => {
    if (e.type === 'on' && !oyeRef.current && (e.src === 'pantalla' || setting('appSound'))) pianoOn(e.note, e.src === 'pantalla' ? 85 : e.vel);
    if (e.type === 'off') pianoOff(e.note);
    setDown(midiPressed());
  }), []);
  // ¿tocó lo que va? → sigue
  useEffect(() => {
    if (mode !== 'esperar' || !want.length) return;
    const have = new Set(down);
    if (want.every((m) => have.has(m))) sigue();
  }, [down, want.join(','), mode]);
  function sigue() {
    const next = groups[gi + 1]; setFalta([]);
    if (next == null) { setDone(true); setPlaying(false); setFb(null); return; }
    if (other && hand !== 'ambas' && !oye) playOthers(beat, next);
    setBeat(next);
  }
  // el micrófono: un piano o teclado que suena cerca (mientras escucha, la app no suena: se oiría a sí misma)
  const H = useRef(null), Y = useRef({}); Y.current = { want, sigue, nom: (pc) => { const m = want.find((x) => mod12(x) === mod12(pc)); return labels === 'num' ? NUMS[mod12(pc)] : noteName(m != null ? m : pc, 'sharp', labels); } };
  const apunta = () => { const w = Y.current.want; if (H.current && w.length) { const p = [...new Set(w.map(mod12))]; H.current.target(p, p, Math.min(...w), performance.now(), w); } };
  useEffect(() => { if (oye) { apunta(); setFalta([]); } }, [oye, beat, want.join(',')]);
  useEffect(() => {
    if (!oye || mode !== 'esperar') return; let stop = null, vivo = true;
    (async () => {
      try {
        if (!H.current) H.current = await makeHearer(); apunta();
        stop = await listen(({ f }) => {
          const e = vivo && H.current.frame(f), y = Y.current; if (!e || !y.want.length) return; const L = (a) => (a || []).map(y.nom).join(' + ');
          if (e.type === 'ok') { setFb({ kind: 'ok', text: '¡Bien!' }); y.sigue(); }
          else if (e.type === 'partial') { setFalta(y.want.filter((m) => (e.miss || []).includes(mod12(m)))); setFb({ kind: 'info', text: 'Falta ' + L(e.miss) }); }
          else if (e.type === 'bad' && !(e.conf < 0.85)) setFb({ kind: 'bad', text: (e.pcs && e.pcs.length ? 'Oigo ' + L(e.pcs) + '. ' : '') + 'Toca ' + L([...new Set(y.want.map(mod12))]) });
        });
        if (!vivo) stop();
      } catch (e) { notify(mic.value.error || 'No se pudo usar el micrófono', { kind: 'bad' }); setOye(false); }
    })();
    return () => { vivo = false; stop && stop(); setFb(null); setFalta([]); };
  }, [oye, mode]);
  function playOthers(from, to) {
    audioCtx();
    for (const n of notes) if (!mine(n) && n.t >= from - 0.001 && n.t < to - 0.001) { const delay = (n.t - from) * 60 / bpm * 1000; setTimeout(() => { pianoOn(n.m, 70); setTimeout(() => pianoOff(n.m), Math.max(150, n.d * 60 / bpm * 1000)); }, delay); }
  }
  // A tiempo: el reloj corre con el tempo
  useEffect(() => {
    if (mode !== 'tiempo' || !playing) return;
    audioCtx();
    let raf = 0, last = performance.now(), b = beatRef.current;
    const sounded = new Set();
    const tick = (t) => {
      const dt = (t - last) / 1000; last = t;
      b += dt * bpm * (pct / 100) / 60;
      for (const n of notes) if (n.t <= b && n.t > b - 0.25 && !sounded.has(n.k) && (!mine(n) ? other : false)) { sounded.add(n.k); pianoOn(n.m, 70); setTimeout(() => pianoOff(n.m), Math.max(150, n.d * 60 / bpm / (pct / 100) * 1000)); }
      setBeat(b);
      if (b > end + 0.5) { setPlaying(false); setDone(true); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, playing, pct, hand, other]);
  // dibujo de las notas que caen
  const cv = useRef(null);
  useEffect(() => {
    const c = cv.current; if (!c) return;
    const dpr = window.devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const [lo, hi] = range; const whites = []; for (let m = lo; m <= hi; m++) if (!isBlack(m)) whites.push(m);
    const ww = W / whites.length;
    const xOf = (m) => { if (!isBlack(m)) return whites.indexOf(m) * ww; return whites.indexOf(m - 1) * ww + ww * 0.68; };
    const wOf = (m) => (isBlack(m) ? ww * 0.64 : ww - 2);
    const yOf = (b) => H - (b - beat) / LOOK * H;
    g.fillStyle = getComputedStyle(c).getPropertyValue('--line') || '#ddd';
    for (let i = 0; i < whites.length; i++) if (mod12(whites[i]) === 0) g.fillRect(i * ww, 0, 1, H);
    for (const n of notes) {
      if (n.t > beat + LOOK || n.t + n.d < beat - 0.05) continue;
      const y1 = yOf(n.t), y0 = yOf(n.t + n.d), x = xOf(n.m) + 1, w = wOf(n.m);
      const me = mine(n);
      g.fillStyle = !me ? 'rgba(140,140,150,.35)' : n.h === 0 ? '#2f6fd6' : '#1f9a5b';
      const r = Math.min(6, w / 3);
      g.beginPath(); g.roundRect ? g.roundRect(x, y0, w, Math.max(6, y1 - y0 - 2), r) : g.rect(x, y0, w, Math.max(6, y1 - y0 - 2)); g.fill();
      if (me && w > 14 && y1 - y0 > 16) {
        g.fillStyle = '#fff'; g.font = '700 ' + Math.min(13, w * 0.5) + 'px system-ui'; g.textAlign = 'center';
        g.fillText(labels === 'num' ? NUMS[mod12(n.m)] : noteName(n.m, 'sharp', labels), x + w / 2, y1 - 6);
      }
    }
  });
  if (!pc) return <Page env="practicar" title="Pieza" backTo="/practicar?t=piezas"><Empty title="No encontré esta pieza" /></Page>;
  const now = notes.filter((n) => mine(n) && n.t <= beat + 0.001 && n.t + n.d > beat);
  const R = (mode === 'esperar' ? want : now.map((n) => n.m)).filter((m) => notes.find((n) => n.m === m && n.h === 0));
  const L = (mode === 'esperar' ? want : now.map((n) => n.m)).filter((m) => !R.includes(m));
  const restart = () => { setBeat(groups[0] || 0); setDone(false); setPlaying(mode === 'tiempo'); };
  return (
    <Page env="practicar" class="notas" title={pc.title} sub={(LEVELS[pc.level] || 'Pieza') + (pc.author ? ' · ' + pc.author : '')} backTo="/practicar?t=piezas"
      actions={<IconBtn icon="sliders" label="Opciones" onClick={() => setOpts(true)} />}>
      {pc.tip && <p class="tip small"><span>{pc.tip}</span></p>}
      <div class="nt-bar">
        <Seg size="sm" value={hand} onChange={(v) => { setHand(v); setBeat(0); setDone(false); }} options={[{ v: 'ambas', label: 'Las dos' }, { v: 'derecha', label: 'Derecha' }, { v: 'izquierda', label: 'Izquierda' }]} label="Mano" />
        <Seg size="sm" value={mode} onChange={(v) => { setMode(v); setPlaying(false); if (v !== 'esperar') setOye(false); }} options={[{ v: 'esperar', label: 'Esperar' }, { v: 'tiempo', label: 'A tiempo' }]} label="Modo" />
      </div>
      <canvas class="nt-roll" ref={cv} />
      <PianoKeys lo={range[0]} hi={range[1]} right={R} left={L} pressed={down} falta={falta} labels={labels} onKey={(m) => { noteOn(m, 90); setTimeout(() => noteOff(m), 280); }} big />
      <div class="nt-ctl">
        <IconBtn icon="repeat" label="Desde el comienzo" onClick={restart} />
        {mode === 'tiempo' ? <Btn kind="primary" icon={playing ? 'pause' : 'play'} onClick={() => { if (done) restart(); else setPlaying(!playing); }}>{playing ? 'Pausa' : 'Tocar'}</Btn>
          : <span class={'nt-dice ' + (fb && !done ? fb.kind : '')} role="status">{done ? '¡Terminaste! 🎉' : fb ? fb.text : oye ? 'Te escucho: toca las notas que bajan' : midi.value.status === 'on' ? 'Toca las notas que bajan (o en la pantalla)' : 'Toca la pantalla, conecta el piano por cable o usa el micrófono'}</span>}
        {mode === 'esperar' && midi.value.status !== 'on' && <IconBtn icon={oye ? 'mic' : 'micOff'} label={oye ? 'Dejar de escuchar' : 'Escuchar mi piano con el micrófono'} active={oye} onClick={() => { audioCtx(); setOye(!oye); }} />}
        {mode === 'tiempo' && <Stepper small value={pct} min={30} max={120} step={10} onChange={setPct} format={(v) => v + ' %'} label="tempo" />}
      </div>
      <Sheet open={opts} onClose={() => setOpts(false)} title="Opciones">
        <Field label="Nombre de las notas">
          <Seg value={setting('notation') === 'num' ? 'num' : setting('notation') === 'es' ? 'es' : 'en'} onChange={(v) => setSetting('notation', v)} options={[{ v: 'num', label: '1 2 3 (Do = 1)' }, { v: 'es', label: 'Do Re Mi' }, { v: 'en', label: 'C D E' }]} label="Notas" />
        </Field>
        <Switch checked={other} onChange={setOther} label="Que la app toque la otra mano" hint="Cuando practicas una sola mano" />
        <Switch checked={setting('appSound')} onChange={(v) => setSetting('appSound', v)} label="Sonido de la app con el teclado por cable" />
      </Sheet>
    </Page>
  );
}
