/* Practicar: quién practica, con qué instrumento, y qué: canciones (practicar/Cancion.jsx), ejercicios o piezas. Y el equipo:
   teclado por cable, micrófono y afinador. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { chordExercises, pieces, importPiece, removePiece, LEVELS as PLEVELS } from '../state/library.js';
import { profiles, who, whoId, chooseWho, saveProfile, deleteProfile, progressFor } from '../state/store.js';
import { route, go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, Empty, Switch, Field } from '../ui/kit.jsx';
import { PianoKeys } from '../ui/instruments.jsx';
import { songs, songById, modelOf, setting, setSetting, settings, progressOf, favorites, notify, credits } from '../state/store.js';
import { InstrumentPicker, INSTR_LIST } from './shared.jsx';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { midi, enableMidi, onMidi, sounding, noteOn as kbOn, noteOff as kbOff } from '../engine/midi.js';
import { mic, listen } from '../engine/audio.js';
import { pianoOn, pianoOff } from '../engine/synth.js';
import { midiName } from '../lib/music.js';
import { plural } from '../lib/util.js';
import { EJERCICIOS } from '../engine/ejercicios.js';
import { live, follow } from '../sync/room.js';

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
  const inst = setting('instrument'), fila = (x, icon, ir, sub) => (
    <button type="button" class="song-row" onClick={() => go(ir)} key={x.id}><span class="sr-num"><Icon name={icon} size={16} /></span><span class="sr-t"><b>{x.t || x.title}</b><small>{sub}</small></span></button>
  );
  const una = (tipo) => <div class="list mb">{EJERCICIOS.filter((e) => e.tipo === tipo).map((e) => fila(e, tipo === 'voz' ? 'mic' : 'guitar', '/practicar/ejercicio/' + e.id, e.d))}</div>;
  // primero lo de tu instrumento
  const G = { voz: ['Para la voz', una('voz')], bajo: ['Para el bajo', una('bajo')], acordes: ['Ejercicios de acordes', <div class="list mb">{chordExercises.map((x) => fila(x, 'music', '/practicar/' + x.id, x.tip))}</div>] };
  const orden = inst === 'voz' ? ['voz', 'bajo', 'acordes'] : inst === 'bajo' ? ['bajo', 'acordes', 'voz'] : ['acordes', 'voz', 'bajo'];
  return (
    <>
      {orden.map((g) => <><h3 class="group-h">{G[g][0]}</h3>{G[g][1]}</>)}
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
      actions={<><IconBtn icon="target" label="Afinador" onClick={() => go('/practicar/afinador')} /><IconBtn icon="usb" label="Teclado, piano y micrófono" onClick={() => go('/practicar/equipo')} /></>}>
      {rehearsal && (
        <button type="button" class="live-banner big" onClick={() => go('/sala/' + v.room + '?como=musico')}>
          <span class="live-dot" /><span class="lb-t"><b>Ensayo del grupo en vivo</b><small>Toca junto con los demás, cada uno con su instrumento</small></span><span class="lb-go">Unirme</span>
        </button>
      )}
      <WhoBar />
      <Seg value={tab} onChange={(v) => go('/practicar' + (v === 'piezas' ? '?t=piezas' : ''), { replace: true })} class="mb" options={[{ v: 'canciones', label: 'Canciones' }, { v: 'piezas', label: 'Ejercicios y piezas' }]} label="Qué practicar" />
      {tab === 'piezas' ? <PiecesList /> : <>
      <InstrumentPicker />
      {(inst === 'voz' || inst === 'bajo') && (
        <div class="pr-atajos">
          {(inst === 'voz' ? ['cinco', 'larga', 'eco'] : ['b-158', 'b-camino', 'b-notas']).map((k) => { const e = EJERCICIOS.find((x) => x.id === k); return <button type="button" class="chip" onClick={() => go('/practicar/ejercicio/' + k)}><Icon name={inst === 'voz' ? 'mic' : 'guitar'} size={14} />{e.t}</button>; })}
          <button type="button" class="chip" onClick={() => go('/practicar/afinador')}><Icon name="target" size={14} />Afinador</button>
        </div>
      )}
      {inst === 'piano' && (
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
