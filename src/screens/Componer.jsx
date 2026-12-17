/* Componer (a la manera de Julian Casablancas): primero una vuelta de acordes que te guste, que suene en bucle;
   encima tarareas frases hasta que una encaje (se graba tu voz); la letra va al final. Se guarda como canción nueva. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Field, Stepper, Chip, Empty, useConfirm } from '../ui/kit.jsx';
import { diatonic, keyName, chordOf, mod12 } from '../lib/music.js';
import { guitarShape } from '../lib/voicings.js';
import { closeVoicing } from '../lib/music.js';
import { strum, pianoChord, click, audioCtx } from '../engine/synth.js';
import { load, save, saveSong, notify } from '../state/store.js';
import { idbSet, idbGet, idbDel } from '../lib/idb.js';
import { uid } from '../lib/util.js';

const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const IDEAS = [
  { name: '1 – 5 – 6 – 4 (la de tantas alabanzas)', deg: [0, 4, 5, 3] },
  { name: '1 – 4 – 5 (rock and roll, Chuck Berry)', deg: [0, 3, 4, 4] },
  { name: '6 – 4 – 1 – 5 (más emotiva)', deg: [5, 3, 0, 4] },
  { name: '1 – 6 – 2 – 5 (años 50, doo‑wop)', deg: [0, 5, 1, 4] },
  { name: '2 – 5 – 1 (tipo The Strokes, en menor)', deg: [1, 4, 0, 0] },
];

export function Componer() {
  const st0 = load('componer', { root: 7, minor: false, bpm: 96, prog: [0, 4, 5, 3], beats: 4, sound: 'guitarra', lyrics: '', recs: [] });
  const [c, setC] = useState(st0);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(-1);
  const [rec, setRec] = useState(null);
  const [recs, setRecs] = useState(st0.recs || []);
  const [confirm, confirmUi] = useConfirm();
  const upd = (o) => setC((x) => { const n = { ...x, ...o }; save('componer', { ...n, recs }); return n; });
  useEffect(() => { save('componer', { ...c, recs }); }, [recs]);
  const key = { pc: c.root, minor: c.minor };
  const dia = diatonic(key);
  const names = c.prog.map((d) => (typeof d === 'number' ? dia[d].name : d));
  // bucle
  useEffect(() => {
    if (!playing) { setAt(-1); return; }
    audioCtx();
    let k = 0, beat = 0, tm = 0, alive = true;
    const spb = 60 / c.bpm;
    const tick = () => {
      if (!alive) return;
      const tok = names[k % names.length];
      if (beat === 0) {
        setAt(k % names.length);
        if (c.sound === 'guitarra') { const g = guitarShape(tok); if (g) strum(g.notes, { vel: 0.55 }); }
        else { const v = closeVoicing(tok); if (v) pianoChord([v.left, ...v.right], c.beats * spb * 0.95, 70); }
      } else if (c.sound === 'guitarra' && beat === 2) { const g = guitarShape(tok); if (g) strum(g.notes, { down: false, vel: 0.35 }); }
      click(beat === 0);
      beat++;
      if (beat >= c.beats) { beat = 0; k++; }
      tm = setTimeout(tick, spb * 1000);
    };
    tick();
    return () => { alive = false; clearTimeout(tm); };
  }, [playing, c.bpm, c.beats, c.sound, names.join(',')]);
  // grabar la voz encima del bucle
  const recRef = useRef(null);
  const startRec = async () => {
    try {
      const ms = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false } });
      const mr = new MediaRecorder(ms);
      const chunks = [];
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = async () => {
        ms.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
        const id = 'rec-' + uid(6);
        await idbSet(id, blob);
        setRecs((r) => [{ id, at: Date.now(), prog: names.join(' '), bpm: c.bpm }, ...r].slice(0, 30));
        setRec(null);
        notify('Grabación guardada', { kind: 'ok' });
      };
      mr.start();
      recRef.current = mr; setRec({ since: Date.now() });
      if (!playing) setPlaying(true);
    } catch (e) { notify('No se pudo grabar: ' + (e.message || 'sin permiso'), { kind: 'bad' }); }
  };
  const stopRec = () => { if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop(); };
  const playRec = async (r) => { const b = await idbGet(r.id); if (!b) { notify('No encontré esa grabación'); return; } const a = new Audio(URL.createObjectURL(b)); a.play(); };
  const delRec = async (r) => { if (await confirm({ title: '¿Borrar la grabación?', yes: 'Borrar', danger: true })) { await idbDel(r.id); setRecs((x) => x.filter((y) => y.id !== r.id)); } };
  const toSong = () => {
    const src = '# INTRO\n! ' + names.map((n) => '[' + n + ']').join(' ') + '\n\n' + (c.lyrics.trim() || 'La letra va aquí');
    const id = saveSong({ title: 'Idea nueva ' + new Date().toLocaleDateString('es-PE'), author: '', src, key: keyName(key, 'en'), section: '', refs: [], draft: true });
    notify('Guardada como canción nueva (borrador)', { kind: 'ok' });
    go('/crear/cancion/' + id);
  };
  return (
    <Page env="crear" title="Componer" sub="Acordes en bucle, tarareo y letra al final" backTo="/crear">
      <div class="tip"><Icon name="sparkle" /><span>1) Arma una vuelta de acordes que te guste. 2) Ponla a sonar y tararea encima (graba tu voz). 3) Cuando una frase encaje, escribe la letra.</span></div>
      <div class="card mb">
        <div class="row gap wrap">
          <Field label="Tono">
            <select value={c.root} onChange={(e) => upd({ root: +e.currentTarget.value })}>{ROOTS.map((r, k) => <option value={k}>{r}</option>)}</select>
          </Field>
          <Field label="Modo"><Seg value={c.minor ? 'm' : 'M'} onChange={(v) => upd({ minor: v === 'm' })} options={[{ v: 'M', label: 'Mayor' }, { v: 'm', label: 'Menor' }]} label="Modo" /></Field>
          <Field label="Tempo"><Stepper value={c.bpm} min={50} max={200} step={4} onChange={(v) => upd({ bpm: v })} label="tempo" /></Field>
          <Field label="Pulsos por acorde"><Stepper value={c.beats} min={1} max={8} onChange={(v) => upd({ beats: v })} label="pulsos" /></Field>
        </div>
        <p class="muted small mb">Toca un acorde para agregarlo a la vuelta (los números son los grados del tono):</p>
        <div class="palette mb">
          {dia.map((d, k) => <button type="button" onClick={() => upd({ prog: [...c.prog, k].slice(0, 12) })}>{d.name}<small>{k + 1}</small></button>)}
          <button type="button" onClick={() => upd({ prog: [...c.prog, dia[4].name + '7'].slice(0, 12) })}>{dia[4].name}7<small>5⁷</small></button>
        </div>
        <div class="prog">
          {names.length ? names.map((n, k) => (
            <button type="button" class={'prog-ch' + (at === k ? ' playing' : '')} title="Quitar" onClick={() => upd({ prog: c.prog.filter((_, j) => j !== k) })}>{n}<small>{typeof c.prog[k] === 'number' ? c.prog[k] + 1 : ''}</small></button>
          )) : <span class="muted">La vuelta está vacía</span>}
        </div>
        <div class="row gap wrap mt">
          <Btn kind="primary" icon={playing ? 'pause' : 'play'} onClick={() => setPlaying(!playing)}>{playing ? 'Parar' : 'Que suene en bucle'}</Btn>
          <Seg value={c.sound} onChange={(v) => upd({ sound: v })} size="sm" options={[{ v: 'guitarra', label: 'Guitarra' }, { v: 'piano', label: 'Piano' }]} label="Sonido" />
          {rec ? <Btn kind="danger" icon="stop" onClick={stopRec}>Terminar de grabar</Btn> : <Btn kind="soft" icon="mic" onClick={startRec}>Grabar mi voz encima</Btn>}
        </div>
        <details class="mt"><summary class="muted small">Ideas de vueltas para empezar</summary>
          <div class="chips-wrap mt-s">{IDEAS.map((i) => <Chip onClick={() => upd({ prog: i.deg.slice() })}>{i.name}</Chip>)}</div>
        </details>
      </div>
      {recs.length > 0 && (
        <div class="list rec-list mb">
          {recs.map((r) => (
            <div class="song-row">
              <IconBtn icon="play" label="Escuchar" onClick={() => playRec(r)} />
              <span class="sr-t"><b>{new Date(r.at).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' })}</b><small>{r.prog} · {r.bpm} pulsos</small></span>
              <IconBtn icon="trash" label="Borrar" onClick={() => delRec(r)} />
            </div>
          ))}
        </div>
      )}
      <div class="card">
        <Field label="Letra (al final, cuando ya tengas las frases)"><textarea rows={8} value={c.lyrics} onInput={(e) => upd({ lyrics: e.currentTarget.value })} placeholder="Escribe aquí las frases que salieron al tararear…" /></Field>
        <Btn kind="primary" icon="check" onClick={toSong}>Guardar como canción nueva</Btn>
      </div>
      {confirmUi}
    </Page>
  );
}
