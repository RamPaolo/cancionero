/* Practicar: aprender cada canción con tu instrumento hasta saberla de memoria.
   Modos: Ver (a tu ritmo), Esperar (la canción espera a que toques bien), Seguir (te sigue mientras tocas)
   y Al ritmo (con metrónomo y, si quieres, los acordes sonando). */
import { useEffect, useMemo, useRef, useState, useCallback } from 'preact/hooks';
import { youtubePlayer, audioPlayer } from '../lib/media.js';
import { chordExercises, pieces, exerciseById, importPiece, removePiece, LEVELS as PLEVELS } from '../state/library.js';
import { profiles, who, whoId, chooseWho, saveProfile, deleteProfile, progressFor } from '../state/store.js';
import { route } from '../ui/router.js';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, MenuItem, Chip, Empty, Switch, Stepper, Field } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import { InstrumentVisual, ChordBig, shapeTok, soundingTok } from '../ui/InstrumentDock.jsx';
import { PianoKeys } from '../ui/instruments.jsx';
import { songs, songById, modelOf, displayTitle, numTitle, setting, setSetting, settings, progressOf, updateProgress, favorites, prefOf, setPref, notify, credits } from '../state/store.js';
import { InstrumentPicker, NotationPicker, KeyControl, INSTR_LIST } from './shared.jsx';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { practiceSteps, stepAtLine, stepAtPos } from '../engine/steps.js';
import { midi, enableMidi, onMidi, sounding, pressed as pressedNotes, noteOn as kbOn, noteOff as kbOff } from '../engine/midi.js';
import { mic, listen, makeHearer } from '../engine/audio.js';
import { pianoOn, pianoOff, click, strum, pianoChord, audioCtx } from '../engine/synth.js';
import { targetOf, judgeNotes } from '../engine/judge.js';
import { SongTracker, obsFromMidi, obsFromEar } from '../engine/tracker.js';
import { suggestCapo, closeVoicing, chordOf, mod12, noteName, midiName } from '../lib/music.js';
import { guitarShape } from '../lib/voicings.js';
import { keepAwake, plural } from '../lib/util.js';
import { live, follow, normRoom } from '../sync/room.js';
import { PianoRoll } from '../ui/PianoRoll.jsx';

const LEVELS = [
  { v: 0, label: 'Ver todo', short: '1', cm: 'all', hint: 'Todos los acordes a la vista.' },
  { v: 1, label: 'Lo que viene', short: '2', cm: 'near', hint: 'Solo se ven claros los del renglón que tocas.' },
  { v: 2, label: 'Pistas', short: '3', cm: 'dots', hint: 'Solo un puntito donde cambia el acorde.' },
  { v: 3, label: 'De memoria', short: '4', cm: 'none', hint: 'Sin acordes: te los muestra solo si te equivocas.' },
];
export const Stars = ({ n }) => <span class="stars" aria-label={n + ' de 4'}>{[0, 1, 2, 3].map((k) => <Icon name="star" size={13} class={k < n ? '' : 'off'} />)}</span>;

/* ---------------- Inicio de Practicar ---------------- */
/** «¿Quién practica?»: varias personas en un mismo equipo (Diego, la niña, Paolo…), cada una con lo suyo */
export function WhoBar() {
  const [edit, setEdit] = useState(null);
  const list = profiles.value;
  const cur = who.value;
  return (
    <>
      <div class="who-bar">
        <span class="who-l">Practica:</span>
        <button type="button" class={'chip' + (!cur ? ' on' : '')} onClick={() => { whoId.value = null; }}>Yo</button>
        {list.map((p) => <button type="button" class={'chip' + (cur && cur.id === p.id ? ' on' : '')} onClick={() => chooseWho(p.id)} onContextMenu={(e) => { e.preventDefault(); setEdit({ ...p }); }}>{p.name}</button>)}
        <button type="button" class="chip" onClick={() => setEdit({ name: '', inst: 'piano', notation: 'num', part: 'facil' })} aria-label="Agregar persona"><Icon name="plus" size={14} /></button>
        {cur && <button type="button" class="linkish small" onClick={() => setEdit({ ...cur })}>editar</button>}
      </div>
      {cur && (() => { const f = progressFor(cur.id); return f.songs ? <p class="who-sum">{cur.name}: {f.songs} canciones practicadas · {f.learned} ya casi de memoria · {Math.round(f.mins)} min</p> : null; })()}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id ? 'Editar a ' + edit.name : 'Agregar a alguien que practica'}>
        {edit && <>
          <Field label="Nombre"><input value={edit.name} onInput={(e) => setEdit({ ...edit, name: e.currentTarget.value })} placeholder="Diego" autofocus /></Field>
          <Field label="Instrumento"><Seg value={edit.inst} onChange={(v) => setEdit({ ...edit, inst: v })} options={INSTR_LIST.slice(0, 4).map((x) => ({ v: x.v, label: x.label }))} label="Instrumento" /></Field>
          <Field label="Cómo ve las notas"><Seg value={edit.notation} onChange={(v) => setEdit({ ...edit, notation: v })} options={[{ v: 'num', label: '1 2 3' }, { v: 'es', label: 'Do Re Mi' }, { v: 'en', label: 'C D E' }]} label="Notación" /></Field>
          {edit.inst === 'piano' && <Field label="Qué parte toca"><Seg value={edit.part} onChange={(v) => setEdit({ ...edit, part: v })} options={[{ v: 'facil', label: 'Fácil' }, { v: 'bajo', label: 'Bajo' }, { v: 'derecha', label: 'Derecha' }, { v: 'acordes', label: 'Todo' }]} label="Parte" /></Field>}
          <div class="row gap end mt">
            {edit.id && <Btn kind="danger" size="sm" icon="trash" onClick={() => { deleteProfile(edit.id); setEdit(null); }}>Quitar</Btn>}
            <Btn kind="primary" disabled={!edit.name.trim()} onClick={() => { const id = saveProfile({ ...edit, name: edit.name.trim() }); chooseWho(id); setEdit(null); }}>Guardar</Btn>
          </div>
          <p class="muted small mt">Cada persona guarda su avance (estrellas, minutos) en este equipo, con su instrumento y su forma de ver las notas.</p>
        </>}
      </Sheet>
    </>
  );
}

function PiecesList() {
  const [busy, setBusy] = useState(false);
  const add = async (f) => {
    if (!f) return;
    setBusy(true);
    try { const it = await importPiece(f); notify('Agregada: ' + it.title, { kind: 'ok' }); go('/practicar/notas/' + it.id); }
    catch (e) { notify(e.message || 'No se pudo leer ese archivo', { kind: 'bad' }); }
    setBusy(false);
  };
  return (
    <>
      <h3 class="group-h">Ejercicios de acordes</h3>
      <div class="list mb">{chordExercises.map((x) => (
        <button type="button" class="song-row" onClick={() => go('/practicar/' + x.id)}>
          <span class="sr-num"><Icon name="music" size={16} /></span>
          <span class="sr-t"><b>{x.title}</b><small>{x.tip}</small></span>
        </button>
      ))}</div>
      <h3 class="group-h">Piezas de notas (notas que caen)</h3>
      <div class="list mb">{pieces.value.map((x) => (
        <div class="rep-row pc-row">
          <span class="sr-num"><Icon name="keys" size={16} /></span>
          <button type="button" class="sr-t linkrow" onClick={() => go('/practicar/notas/' + x.id)}><b>{x.title}</b><small>{(PLEVELS[x.level] || '') + (x.author ? ' · ' + x.author : '')}</small></button>
          {x.mine && <IconBtn icon="trash" label="Quitar" onClick={() => removePiece(x.id)} />}
        </div>
      ))}</div>
      <label class={'btn btn-soft btn-wrap' + (busy ? ' is-busy' : '')}><Icon name="upload" /><span>{busy ? 'Leyendo…' : 'Agregar una pieza (MIDI o MusicXML)'}</span>
        <input type="file" accept=".mid,.midi,.musicxml,.xml,.mxl,audio/midi" hidden onChange={(e) => add(e.currentTarget.files[0])} /></label>
      <p class="muted small mt-s">De MuseScore, Ableton, Finale o cualquier programa: «Exportar» como MIDI o MusicXML. Se queda solo en este equipo.</p>
    </>
  );
}

export function PracticarHome() {
  const tab = route.value.q.t === 'piezas' ? 'piezas' : 'canciones';
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('todas');
  const inst = setting('instrument');
  const found = useSongSearch(q);
  const m = midi.value;
  const v = live.value;
  const room = credits.value.liveRoom;
  const rehearsal = v.role === 'follow' && v.state && v.state.live && v.state.mode === 'ensayo';
  useEffect(() => { if (room && !v.role) follow(room, { role: 'app' }); }, [room]);
  const list = useMemo(() => {
    let l = songs.value.filter((s) => modelOf(s).hasChords);
    if (filter === 'fav') l = favorites.value.map((id) => songById.value.get(id)).filter(Boolean);
    if (filter === 'aprender') l = l.slice().sort((a, b) => progressOf(a.id, inst).level - progressOf(b.id, inst).level || (progressOf(a.id, inst).last || 0) - (progressOf(b.id, inst).last || 0));
    return l;
  }, [songs.value, filter, inst, favorites.value]);
  const shown = found || list;
  return (
    <Page env="practicar" title="Practicar" sub="Aprende cada canción hasta saberla de memoria" backTo="/"
      actions={<IconBtn icon="usb" label="Teclado, piano y micrófono" onClick={() => go('/practicar/equipo')} />}>
      {rehearsal && (
        <button type="button" class="live-banner big" onClick={() => go('/sala/' + v.room + '?como=musico')}>
          <span class="live-dot" /><span class="lb-t"><b>Ensayo del grupo en vivo</b><small>Toca junto con los demás, cada uno con su instrumento</small></span><span class="lb-go">Unirme</span>
        </button>
      )}
      <WhoBar />
      <Seg value={tab} onChange={(v) => go('/practicar' + (v === 'piezas' ? '?t=piezas' : ''), { replace: true })} class="mb" options={[{ v: 'canciones', label: 'Canciones' }, { v: 'piezas', label: 'Ejercicios y piezas' }]} label="Qué practicar" />
      {tab === 'piezas' ? <PiecesList /> : <>
      <InstrumentPicker />
      {(inst === 'piano' || inst === 'bajo') && (
        <div class="card dev-card">
          <span class={'dev-state' + (m.status === 'on' ? ' on' : '')} />
          <div class="grow">
            <b>{m.status === 'on' ? m.inputs.map((x) => x.name).join(', ') : 'Teclado o piano por cable'}</b>
            <small>{m.status === 'on' ? 'Conectado: la app sabe qué teclas tocas.' : m.supported ? 'Conéctalo por USB (en el celular, con cable o adaptador USB‑C) para que la app te escuche sin errores.' : 'Este navegador no permite cable MIDI: usa Chrome (en Android o computadora) o el micrófono.'}</small>
          </div>
          {m.status !== 'on' && m.supported && <Btn kind="primary" size="sm" onClick={async () => { if (await enableMidi()) notify(midi.value.inputs.length ? 'Teclado conectado' : 'Listo: ahora conecta el teclado', { kind: 'ok' }); }}>Conectar</Btn>}
          <IconBtn icon="help" label="Cómo conectar" onClick={() => go('/practicar/equipo')} />
        </div>
      )}
      <div class="search">
        <Icon name="search" />
        <input type="search" placeholder="Buscar canción" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Buscar canción" />
      </div>
      {!found && <Seg value={filter} onChange={setFilter} class="mb" options={[{ v: 'todas', label: 'Todas' }, { v: 'aprender', label: 'Por aprender' }, { v: 'fav', label: 'Favoritas' }]} label="Filtro" />}
      <div class="list">
        {shown.length ? shown.map((s) => {
          const p = progressOf(s.id, inst);
          return <SongRow s={s} onClick={() => go('/practicar/' + s.id)} right={<Stars n={p.level + (p.plays ? 0 : 0)} />} sub={p.plays ? plural(p.plays, 'vez', 'veces') + ' practicada · nivel ' + (p.level + 1) : undefined} />;
        }) : <Empty icon="search" title="No hay canciones aquí" />}
      </div>
      </>}
    </Page>
  );
}

/* ---------------- Práctica de una canción ---------------- */
export function PracticeSong({ id }) {
  const s = songById.value.get(id) || exerciseById(id);
  const m = s ? modelOf(s) : null;
  const steps = useMemo(() => (m ? practiceSteps(m) : []), [m]);
  const inst = setting('instrument');
  const pref = prefOf(id);
  const [shift, setShiftRaw] = useState(pref.shift || 0);
  const capoSugg = useMemo(() => (m ? suggestCapo(m.chords, shift) : 0), [m, shift]);
  const [capo, setCapoRaw] = useState(pref.capo != null ? pref.capo : null);
  const capoV = inst === 'guitarra' ? (capo != null ? capo : 0) : 0;
  const [mode, setMode] = useState('ver');
  const [i, setI] = useState(0);
  const [fb, setFb] = useState(null);               // {kind, text}
  const [heard, setHeard] = useState([]);           // notas que suenan (cable)
  const [wrong, setWrong] = useState([]);
  const [opts, setOpts] = useState(false);
  const [done, setDone] = useState(null);
  const [view, setView] = useState(setting('pianoView') || 'teclado');
  const [part, setPart] = useState(setting('pianoPart') || 'acordes');
  const [bpm, setBpm] = useState(pref.bpm || (m && m.tempo) || 80);
  const [playing, setPlaying] = useState(false);
  const [withSound, setWithSound] = useState(true);
  const [input, setInput] = useState(midi.value.status === 'on' ? 'midi' : 'mic');
  // «Al ritmo» con la grabación: si la canción tiene sus acordes marcados en el tiempo (video o audio del ensayo)
  const timing = s && s.timing && s.timing.n === steps.length && s.timing.src && s.timing.src.kind !== 'clock' ? s.timing : null;
  const [withRec, setWithRecRaw] = useState(pref.withRec !== false);
  const setWithRec = (v) => { setWithRecRaw(v); setPref(id, 'withRec', v); };
  const recOn = mode === 'ritmo' && timing && withRec;
  const recBox = useRef(null), recPl = useRef(null);
  const [recErr, setRecErr] = useState(null);
  const prog = progressOf(id, inst);
  const [level, setLevelRaw] = useState(prog.level || 0);
  const stats = useRef({ ok: 0, miss: 0, t0: 0 });
  const prevVoice = useRef(null);
  const setShift = (v) => { setShiftRaw(v); setPref(id, 'shift', v); };
  const setCapo = (v) => { setCapoRaw(v); setPref(id, 'capo', v); };
  const setLevel = (v) => { setLevelRaw(v); updateProgress(id, inst, (p) => ({ ...p, level: v })); };
  const fmt = useMemo(() => chordFormatter({ shift: shift - capoV, notation: setting('notation'), key: m && m.key, instrument: inst }), [m, shift, capoV, settings.value.notation, inst]);
  const step = steps[i] || null;
  const nextStep = steps[i + 1] || null;
  const cur = step ? { block: step.block, line: step.line, seg: step.seg, v: step.v, n: step.n } : null;      // (v de n: en qué vuelta va, para apagar los acordes de la otra)
  const soundTok = (st) => (st ? transposeSafe(st.tok, shift) : null);

  useEffect(() => { keepAwake.want = true; keepAwake(true); window.scrollTo(0, 0); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  // sonido de la app al tocar el teclado por cable (el KeyLab no tiene parlante)
  useEffect(() => onMidi((e) => {
    if (e.type === 'on' && setting('appSound')) pianoOn(e.note, e.vel);
    if (e.type === 'off' && setting('appSound')) pianoOff(e.note);
    setHeard(sounding());
  }), []);
  // terminar
  const finish = useCallback(() => {
    const st = stats.current;
    const total = st.ok + st.miss;
    const acc = total ? st.ok / total : null;
    const mins = st.t0 ? (Date.now() - st.t0) / 60000 : 0;
    updateProgress(id, inst, (p) => ({ ...p, plays: (p.plays || 0) + 1, ok: (p.ok || 0) + st.ok, miss: (p.miss || 0) + st.miss, mins: (p.mins || 0) + mins, best: acc != null ? Math.max(p.best || 0, acc) : p.best }));
    setDone({ acc, mins, ok: st.ok, miss: st.miss, mode });
    setPlaying(false);
  }, [id, inst, mode]);
  const advance = useCallback((by = 1) => {
    setI((x) => {
      const n = x + by;
      if (n >= steps.length) { setTimeout(finish, 50); return x; }
      return Math.max(0, n);
    });
  }, [steps.length, finish]);
  const begin = () => { stats.current = { ok: 0, miss: 0, t0: Date.now() }; setDone(null); setI(0); setFb(null); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  /* ---- Esperar: con cable, se juzga cada vez que cambian las teclas ---- */
  const tgt = useMemo(() => (step ? targetOf(step.tok, shift, inst === 'bajo' ? 'bajo' : inst === 'piano' ? part : 'acordes') : null), [step && step.i, shift, inst, part]);
  useEffect(() => {
    if (mode !== 'esperar' || input !== 'midi' || !tgt) return;
    let okT = 0;
    const off = onMidi((e) => {
      if (e.type !== 'on' && e.type !== 'off') return;
      const notes = pressedNotes();
      const r = judgeNotes(notes, tgt);
      if (r.verdict === 'ok') {
        clearTimeout(okT);
        okT = setTimeout(() => { stats.current.ok++; setFb({ kind: 'ok', text: '¡Bien!' }); setWrong([]); advance(1); }, 90);
      } else if (r.verdict === 'bad' && e.type === 'on') {
        clearTimeout(okT);
        stats.current.miss++;
        setWrong(notes.filter((n) => r.extra && r.extra.includes(mod12(n))));
        setFb({ kind: 'bad', text: 'Esa no va: ' + r.extra.map((p) => noteName(p, 'sharp', setting('notation') === 'num' ? 'num' : setting('notation') === 'es' ? 'es' : 'en')).join(', ') });
      } else if (r.verdict === 'partial') {
        setFb({ kind: 'info', text: 'Falta: ' + r.missing.map((p) => noteName(p, 'sharp', setting('notation') === 'num' ? 'num' : setting('notation') === 'es' ? 'es' : 'en')).join(', ') });
      }
    });
    return () => { off(); clearTimeout(okT); };
  }, [mode, input, tgt, advance]);
  /* ---- Esperar con micrófono: oído de práctica ---- */
  const hearer = useRef(null);
  useEffect(() => {
    if (mode !== 'esperar' || input !== 'mic' || !tgt) return;
    let stop = null, alive = true;
    (async () => {
      try {
        if (!hearer.current) hearer.current = await makeHearer();
        hearer.current.target(tgt.pcs, [tgt.bass], 55, performance.now());
        stop = await listen(({ f }) => {
          if (!alive) return;
          const ev = hearer.current.frame(f);
          if (!ev) return;
          if (ev.type === 'ok') { stats.current.ok++; setFb({ kind: 'ok', text: '¡Bien!' }); advance(1); }
          else if (ev.type === 'bad') { stats.current.miss++; setFb({ kind: 'bad', text: 'Ese no es: prueba otra vez' }); }
          else if (ev.type === 'partial') setFb({ kind: 'info', text: 'Casi: falta alguna nota' });
        });
      } catch (e) { setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }); setMode('ver'); }
    })();
    return () => { alive = false; stop && stop(); };
  }, [mode, input, tgt && tgt.tok, tgt && tgt.part, shift]);
  /* ---- Seguir: el seguidor con esta canción ---- */
  const trk = useRef(null);
  useEffect(() => {
    if (mode !== 'seguir' || !m) return;
    const t = new SongTracker({ library: [{ id, model: m }], setlist: [id] });
    t.setCurrent(id, shift);
    if (step) t.anchor(step.block, step.line);
    trk.current = t;
    let stop = null, iv = 0, alive = true;
    const apply = (r) => {
      if (!alive || !r.pos) return;
      setI((x) => stepAtPos(steps, r.pos, x));
    };
    if (input === 'midi') iv = setInterval(() => apply(t.push(obsFromMidi(sounding()))), 50);
    else listen(({ lf, raw }) => apply(t.push(obsFromEar(lf, raw)))).then((s2) => { stop = s2; }).catch(() => { setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }); setMode('ver'); });
    return () => { alive = false; clearInterval(iv); stop && stop(); };
  }, [mode, input, m, shift]);
  /* ---- Al ritmo: metrónomo y acordes sonando ---- */
  useEffect(() => {
    if (!recOn) { if (recPl.current) { recPl.current.destroy(); recPl.current = null; } return; }
    let alive = true;
    setRecErr(null);
    const src = timing.src;
    (src.kind === 'yt' ? youtubePlayer(recBox.current, src.id, src.start || 0) : audioPlayer(recBox.current, src.key))
      .then((p) => { if (alive) recPl.current = p; else p.destroy(); })
      .catch((e) => { if (alive) setRecErr(e.message || String(e)); });
    return () => { alive = false; if (recPl.current) { recPl.current.destroy(); recPl.current = null; } };
  }, [recOn]);
  useEffect(() => {
    if (!recOn || !playing) { if (recPl.current) recPl.current.pause(); return; }
    const p = recPl.current;
    if (!p) { setPlaying(false); return; }
    const T = timing.T;
    if (p.time() > T[steps.length] - 0.2 || p.time() < T[0] - 3) p.seek(Math.max(0, (T[i] || 0) - 1.5));
    p.play();
    let raf = 0, last = -1;
    const loop = () => {
      const t = p.time();
      let k = 0; while (k + 1 < steps.length && T[k + 1] <= t + 0.03) k++;
      if (k !== last) { last = k; setI(k); }
      if (t > T[steps.length] + 0.3) { p.pause(); setPlaying(false); finish(); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [recOn, playing]);
  useEffect(() => {
    if (mode !== 'ritmo' || !playing || recOn) return;
    audioCtx();
    let beat = -4, k = i, left = steps[k] ? steps[k].beats : 4, tm = 0, alive = true;
    const spb = 60 / bpm;
    const tick = () => {
      if (!alive) return;
      if (beat < 0) { click(beat === -4); beat++; tm = setTimeout(tick, spb * 1000); return; }
      if (left === (steps[k] ? steps[k].beats : 0)) {
        const st = steps[k];
        if (st && withSound) {
          const tok = transposeSafe(st.tok, shift);
          if (inst === 'guitarra' || inst === 'ukelele' || inst === 'charango') { const g = guitarShape(tok); if (g) strum(g.notes); }
          else { const v = closeVoicing(tok); if (v) pianoChord([v.left, ...v.right], Math.min(2.5, st.beats * spb * 0.95), 70); }
        }
      }
      click(left === (steps[k] ? steps[k].beats : 0));
      left--;
      if (left <= 0) { k++; if (k >= steps.length) { setTimeout(finish, spb * 1000); return; } setI(k); left = steps[k].beats; }
      tm = setTimeout(tick, spb * 1000);
    };
    tick();
    return () => { alive = false; clearTimeout(tm); };
  }, [mode, playing, bpm, withSound, shift, recOn]);

  if (!s) return <Page env="practicar" title="Canción" backTo="/practicar"><Empty title="No encontré esta canción" /></Page>;
  if (!m.hasChords) return <Page env="practicar" title={displayTitle(s)} backTo="/practicar"><Empty icon="music" title="Esta canción no tiene acordes todavía" text="Puedes agregarlos en Crear." /></Page>;
  const lvl = LEVELS[level];
  const hideChordInDock = level === 3 && !(fb && fb.kind === 'bad');
  const onLine = (li) => { const k = stepAtLine(steps, li, i); if (k >= 0) { setI(k); setFb(null); if (trk.current) trk.current.anchor(steps[k].block, steps[k].line); } };
  const modeHint = mode === 'esperar' ? (input === 'midi' ? 'Toca el acorde: la canción avanza cuando suena bien.' : 'Toca el acorde cerca del celular: avanza cuando lo oye bien.')
    : mode === 'seguir' ? 'Toca normal: la app te sigue y marca dónde vas.' : mode === 'ritmo' ? 'Con metrónomo: los acordes cambian solos al tempo.' : 'Toca un renglón o usa las flechas.';
  return (
    <Page env="practicar" class="practice" title={numTitle(s)} sub={'Practicar · ' + (INSTR_LIST.find((x) => x.v === inst) || {}).label} backTo="/practicar"
      actions={<>
        <IconBtn icon="sliders" label="Opciones" onClick={() => setOpts(true)} />
      </>}>
      <div class="pr-main">
        {recOn && <div class={'pr-rec' + (timing.src.kind === 'yt' ? ' is-yt' : '')} ref={recBox} />}
        {recOn && recErr && <p class="tip"><Icon name="info" /><span>{recErr} Apaga «Con la grabación» para usar el metrónomo.</span></p>}
        <div class="pr-tools">
          <KeyControl model={m} shift={shift} onChange={setShift} />
          {inst === 'guitarra' && (
            <Chip onClick={() => setCapo(capoV === capoSugg ? 0 : capoSugg)} icon="guitar" active={capoV > 0}>{capoV ? 'Cejilla ' + capoV : capoSugg ? 'Sugerido: cejilla ' + capoSugg : 'Sin cejilla'}</Chip>
          )}
          <Chip icon="eye" onClick={() => setOpts(true)}>Memoria: {lvl.label}</Chip>
        </div>
        {done ? (
          <div class="card score-card mb">
            <h2>¡Terminaste la canción!</h2>
            {done.acc != null && <p class="big">{Math.round(done.acc * 100)}%</p>}
            <p class="muted">{done.acc != null ? done.ok + ' acordes bien' + (done.miss ? ', ' + done.miss + ' por corregir' : '') : 'Práctica guardada.'}{done.mins >= 1 ? ' · ' + Math.round(done.mins) + ' min' : ''}</p>
            {done.acc != null && done.acc >= 0.9 && level < 3 && <div class="tip"><Icon name="star" /><span>¡Muy bien! Prueba el siguiente nivel de memoria: <b>{LEVELS[level + 1].label}</b>.</span></div>}
            <div class="row gap center wrap mt">
              <Btn kind="primary" icon="repeat" onClick={begin}>Otra vez</Btn>
              {done.acc != null && done.acc >= 0.9 && level < 3 && <Btn kind="soft" onClick={() => { setLevel(level + 1); begin(); }}>Subir de nivel</Btn>}
            </div>
          </div>
        ) : null}
        <SongSheet model={m} mode="chords" fmt={fmt} cur={cur} chordMode={lvl.cm} onLineTap={onLine} autoScroll={mode !== 'ver'} class="tap-lines" />
      </div>
      <div class={'pr-dock' + (fb && fb.kind === 'ok' ? ' flash-ok' : '')} key={fb && fb.kind === 'ok' ? i : 'd'}>
        <div class="pr-dock-in">
          {inst === 'piano' && view === 'caen' ? (
            <PianoRoll steps={steps} i={i} shift={shift} part={part} mode={mode} playing={playing} bpm={bpm} pressed={heard} wrong={wrong} notation={setting('notation')} />
          ) : (
            <div class={'pr-now' + (inst === 'piano' ? ' is-piano' : '')}>
              <ChordBig tok={hideChordInDock ? null : soundTok(step)} label="Ahora" fmt={(t) => fmt(transposeSafe(t, -shift))} capo={0} />
              {!hideChordInDock && <InstrumentVisual tok={soundTok(step)} instrument={inst} notation={setting('notation')} capo={capoV} pressed={heard} wrong={wrong} part={part} prevRef={prevVoice} big={inst === 'piano'} />}
              {hideChordInDock && <div class="pr-visual muted small">De memoria: tócalo sin mirar 🙂</div>}
              <ChordBig tok={level >= 2 ? null : soundTok(nextStep)} label="Después" small fmt={(t) => fmt(transposeSafe(t, -shift))} />
            </div>
          )}
          <p class={'pr-feedback ' + (fb ? fb.kind : 'info')}>{fb ? fb.text : modeHint}</p>
          <div class="pr-transport">
            <IconBtn icon="back" label="Acorde anterior" onClick={() => { advance(-1); setFb(null); }} />
            <Seg value={mode} onChange={(x) => { setMode(x); setPlaying(false); setFb(null); if (x !== 'ver') begin(); }} size="sm" label="Modo"
              options={[{ v: 'ver', label: 'Ver' }, { v: 'esperar', label: 'Esperar' }, { v: 'seguir', label: 'Seguir' }, { v: 'ritmo', label: 'Al ritmo' }]} />
            {mode === 'ritmo'
              ? <IconBtn icon={playing ? 'pause' : 'play'} label={playing ? 'Pausa' : 'Empezar'} onClick={() => setPlaying(!playing)} active={playing} />
              : <IconBtn icon="next" label="Acorde siguiente" onClick={() => { advance(1); setFb(null); }} />}
          </div>
        </div>
      </div>
      <Sheet open={opts} onClose={() => setOpts(false)} title="Opciones de práctica">
        <Field label="Nivel de memoria" hint={lvl.hint}>
          <div class="mem-levels">
            {LEVELS.map((L) => <button type="button" class={level === L.v ? 'on' : ''} onClick={() => setLevel(L.v)}><b>{L.short}</b>{L.label}</button>)}
          </div>
        </Field>
        {(mode === 'esperar' || mode === 'seguir') && (
          <Field label="¿Cómo te escucha la app?">
            <Seg value={input} onChange={setInput} options={[{ v: 'midi', label: 'Por cable', icon: 'usb' }, { v: 'mic', label: 'Micrófono', icon: 'mic' }]} label="Entrada" />
          </Field>
        )}
        {input === 'midi' && midi.value.status !== 'on' && (mode === 'esperar' || mode === 'seguir') && <div class="tip"><Icon name="usb" /><span>Conecta el teclado o piano por cable. <a href="#/practicar/equipo">Ver cómo</a></span></div>}
        {inst === 'piano' && (
          <>
            <Field label="Qué parte tocas">
              <Seg value={part} onChange={(x) => { setPart(x); setSetting('pianoPart', x); }} size="sm" label="Parte"
                options={[{ v: 'acordes', label: 'Todo' }, { v: 'derecha', label: 'Mano derecha' }, { v: 'bajo', label: 'Solo el bajo' }, { v: 'facil', label: 'Fácil' }]} />
            </Field>
            <Field label="Cómo ver el piano">
              <Seg value={view} onChange={(x) => { setView(x); setSetting('pianoView', x); }} options={[{ v: 'teclado', label: 'Teclado' }, { v: 'caen', label: 'Notas que caen' }]} label="Vista del piano" />
            </Field>
          </>
        )}
        {mode === 'ritmo' && timing && <Switch checked={withRec} onChange={setWithRec} label="Con la grabación" hint={'Suena ' + (timing.src.kind === 'yt' ? 'el video de YouTube' : 'el audio del ensayo') + ' y los acordes cambian como se marcó en «Acordes en el tiempo».'} />}
        {mode === 'ritmo' && !recOn && (
          <>
            <Field label="Tempo (pulsos por minuto)"><Stepper value={bpm} min={40} max={200} step={4} onChange={(v) => { setBpm(v); setPref(id, 'bpm', v); }} label="tempo" /></Field>
            <Switch checked={withSound} onChange={setWithSound} label="Que suenen los acordes" hint="Para escuchar cómo va la canción" />
          </>
        )}
        <NotationPicker />
        {inst === 'guitarra' && <Field label="Cejilla"><Stepper value={capoV} min={0} max={9} onChange={setCapo} format={(v) => (v ? 'Traste ' + v : 'Sin cejilla')} label="cejilla" /></Field>}
        {inst === 'guitarra' && <Switch checked={setting('leftHanded')} onChange={(v) => setSetting('leftHanded', v)} label="Guitarra zurda" hint="Los dibujos de los acordes al revés" />}
        <Switch checked={setting('appSound')} onChange={(v) => setSetting('appSound', v)} label="Sonido de la app al tocar" hint="Para teclados sin parlante (como el KeyLab)" />
        <InstrumentPicker compact />
      </Sheet>
    </Page>
  );
}
const transposeSafe = (tok, shift) => (chordOf(tok) ? soundingTok(tok, shift) : tok);

/* ---------------- Equipo: teclado por cable y micrófono ---------------- */
export function DevicesPage() {
  const m = midi.value;
  const [log, setLog] = useState([]);
  const [notes, setNotes] = useState([]);
  const [micOn, setMicOn] = useState(false);
  const [micInfo, setMicInfo] = useState(null);
  useEffect(() => onMidi((e) => {
    if (e.type === 'on' || e.type === 'off') {
      setNotes(sounding());
      if (e.type === 'on') {
        if (setting('appSound')) pianoOn(e.note, e.vel);
        setLog((l) => [midiName(e.note, setting('notation') === 'en' ? 'en' : 'es') + ' (' + e.vel + ')', ...l].slice(0, 8));
      } else if (setting('appSound')) pianoOff(e.note);
    }
    if (e.type === 'device') notify(e.state === 'connected' ? 'Conectado: ' + e.name : 'Se desconectó: ' + e.name, { kind: e.state === 'connected' ? 'ok' : 'info' });
  }), []);
  useEffect(() => {
    if (!micOn) return;
    let stop = null;
    listen(({ f, lf }) => {
      const keys = Object.keys(lf.keys || {}).map(Number).sort((a, b) => a - b);
      setMicInfo({ level: f.peak, keys, tonal: lf.tonal });
    }).then((s2) => { stop = s2; }).catch(() => setMicOn(false));
    return () => stop && stop();
  }, [micOn]);
  return (
    <Page env="practicar" title="Teclado, piano y micrófono" backTo="/practicar">
      <section class="settings-group">
        <h3>Teclado o piano por cable (MIDI)</h3>
        <div class="card">
          <div class="dev-card" style={{ margin: '.6rem 0' }}>
            <span class={'dev-state' + (m.status === 'on' ? ' on' : '')} />
            <div class="grow"><b>{m.status === 'on' ? m.inputs.map((x) => x.name).join(', ') : m.status === 'none' ? 'Permiso listo: conecta el teclado' : m.status === 'denied' ? 'No se dio permiso' : m.supported ? 'Sin conectar' : 'Este navegador no permite cable MIDI'}</b>
              <small>{m.status === 'on' ? 'Toca unas teclas: deben encenderse abajo.' : 'Funciona con cualquier piano o teclado con salida USB.'}</small></div>
            {m.supported && m.status !== 'on' && <Btn kind="primary" size="sm" onClick={enableMidi}>Conectar</Btn>}
          </div>
          <PianoKeys lo={36} hi={96} pressed={notes} labels={setting('notation') === 'num' ? 'num' : 'none'} compact onKey={(n) => { kbOn(n, 90); setTimeout(() => kbOff(n), 300); }} />
          <p class="midi-log mt-s">{log.length ? log.join('  ·  ') : 'Aquí aparecen las notas que tocas.'}</p>
          <Switch checked={setting('appSound')} onChange={(v) => setSetting('appSound', v)} label="Sonido de la app al tocar" hint="Actívalo con teclados sin parlante (KeyLab). Con un piano que suena solo, apágalo." />
        </div>
      </section>
      <section class="settings-group">
        <h3>Cómo conectar un piano al celular</h3>
        <div class="card">
          <ol class="steps">
            <li><b>Usa Chrome en un celular Android</b> (o en una computadora). En iPhone el navegador no deja usar el cable: ahí usa el micrófono.</li>
            <li><b>Mira la salida USB del piano:</b> si es cuadrada (USB‑B, «to host»), usa un cable <b>USB‑B a USB‑C</b>. Si es USB‑C, un cable <b>USB‑C a USB‑C</b>. Si el teclado trae USB normal (USB‑A), un adaptador OTG.</li>
            <li>Conecta el cable, toca <b>Conectar</b> arriba y acepta el permiso. Toca una tecla: debe encenderse en el dibujo.</li>
            <li>¿No aparece? Prueba otro cable (algunos solo cargan), activa «OTG» en los ajustes del celular si lo pide, o desconecta y vuelve a conectar.</li>
            <li>Si el piano solo tiene un USB para memorias (para canciones en un «pen drive») no manda notas: usa el micrófono, que también funciona.</li>
          </ol>
          <div class="tip"><Icon name="info" /><span>Con el piano conectado por cable la app sabe exactamente qué teclas tocas: no se confunde con la voz ni con otros instrumentos.</span></div>
        </div>
      </section>
      <section class="settings-group">
        <h3>Micrófono</h3>
        <div class="card">
          <Switch checked={micOn} onChange={setMicOn} label="Probar el micrófono" hint="Toca algo cerca del celular: verás lo que oye." />
          {micOn && micInfo && (
            <div class="mt-s">
              <div class="row gap"><span class="muted small">Volumen</span><span class="meter" style={{ width: '160px' }}><i style={{ width: Math.max(0, Math.min(100, (micInfo.level + 90) * 1.4)) + '%' }} /></span></div>
              <PianoKeys lo={36} hi={96} pressed={micInfo.keys} compact labels="none" />
              <p class="muted small">{micInfo.tonal ? 'Oye notas: ' + micInfo.keys.map((k) => midiName(k, 'es')).join(', ') : 'No oye notas claras (silencio, voz o ruido).'}</p>
            </div>
          )}
          {mic.value.error && <p class="pr-feedback bad">{mic.value.error}</p>}
        </div>
      </section>
    </Page>
  );
}
