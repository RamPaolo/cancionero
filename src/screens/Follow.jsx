/* Seguir al grupo en vivo: la letra (o los acordes) de lo que se está cantando, sola, sin tocar nada */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { go, appUrl } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, MenuItem, Chip, Empty, Spinner, Switch } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import { SongEnd, Shepherd } from '../ui/art.jsx';
import { Paper, PaperCredits } from '../ui/Paper.jsx';
import { live, follow, setFollowRole, prettyRoom, normRoom } from '../sync/room.js';
import { songById, modelOf, displayTitle, setting, setSetting, settings, credits, massParts } from '../state/store.js';
import { keepAwake } from '../lib/util.js';
import { lineText } from '../lib/song.js';
import { hash32 } from '../lib/util.js';
import { TextSizeSheet } from './Cantar.jsx';
import { InstrumentPicker, NotationPicker } from './shared.jsx';
import { InstrumentVisual, ChordBig, soundingTok } from '../ui/InstrumentDock.jsx';
import { practiceSteps, stepAtPos } from '../engine/steps.js';

/** conectarse (sin hacer ruido) a la sala del grupo para saber si están en vivo */
export function useGroupLive() {
  const room = credits.value.liveRoom;
  useEffect(() => {
    if (!room) return;
    const v = live.value;
    if (v.role === 'lead' || (v.role === 'follow' && v.room === normRoom(room))) return;
    if (v.role === 'follow') return;                 // ya sigue otra sala
    follow(room, { role: 'app' });
  }, [room]);
}
export function LiveBanner({ big }) {
  const v = live.value;
  if (v.role !== 'follow' || !v.state || !v.state.live) return null;
  const song = v.song || songById.value.get(v.state.songId);
  return (
    <button type="button" class={'live-banner' + (big ? ' big' : '')} onClick={() => go('/sala/' + v.room)}>
      <span class="live-dot" />
      <span class="lb-t"><b>El grupo está en vivo</b><small>{song ? '«' + displayTitle(song) + '»' : 'Conectado'}{v.leader ? ' · dirige ' + v.leader : ''}</small></span>
      <span class="lb-go">Seguir <Icon name="next" size={18} /></span>
    </button>
  );
}

function useLiveSong() {
  const v = live.value;
  const st = v.state;
  return useMemo(() => {
    if (!st || !st.songId) return null;
    const local = songById.value.get(st.songId);
    // si la canción de quien dirige es distinta (la editó), se usa la que mandó
    if (v.song && v.song.id === st.songId) {
      if (local && local.src === v.song.src) return local;
      return { ...v.song, fromLeader: true };
    }
    return local || null;
  }, [st && st.songId, v.song && v.song.h, songById.value]);
}

export function FollowRoom({ room, as }) {
  const r = normRoom(room);
  const [mode, setMode] = useState(as === 'musico' ? 'chords' : (setting('followMode') || 'lyrics'));
  const [auto, setAuto] = useState(true);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [setOpen, setSetOpen] = useState(false);
  const v = live.value;
  const st = v.state;
  const song = useLiveSong();
  const m = song ? modelOf(song) : null;
  useEffect(() => { if (r) follow(r, { role: mode === 'chords' ? 'musico' : 'cantar', instrument: setting('instrument') }); }, [r]);
  useEffect(() => { setFollowRole(mode === 'chords' ? 'musico' : 'cantar', setting('instrument')); setSetting('followMode', mode); }, [mode]);
  useEffect(() => { keepAwake.want = true; keepAwake(true); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  // si la persona mueve la pantalla con el dedo, se deja de seguir hasta que toque «Volver»
  const lastAuto = useRef(0);
  useEffect(() => {
    const onScroll = () => { if (Date.now() - lastAuto.current > 900) setAuto(false); };
    const mark = () => { lastAuto.current = 0; };
    window.addEventListener('touchmove', onScroll, { passive: true });
    window.addEventListener('wheel', onScroll, { passive: true });
    return () => { window.removeEventListener('touchmove', onScroll); window.removeEventListener('wheel', onScroll); mark(); };
  }, []);
  useEffect(() => { lastAuto.current = Date.now(); }, [st && st.line, st && st.block, song && song.id]);
  useEffect(() => { if (song) { setAuto(true); window.scrollTo({ top: 0 }); } }, [song && song.id]);
  const inst = setting('instrument');
  const fmt = useMemo(() => chordFormatter({ shift: (st && st.shift) || 0, notation: setting('notation'), key: m && m.key, instrument: inst }), [m, st && st.shift, settings.value.notation, inst]);
  const cur = st && st.live && song && m ? { block: st.block, line: st.line, seg: st.seg } : null;
  const nextInfo = useMemo(() => {
    if (!m || !cur || st.oi == null) return null;
    const nb = m.order[st.oi + 1];
    if (nb == null) return null;
    const b = m.blocks[nb];
    return { name: b.name, first: b.lines.length ? lineText(m.lines[b.lines[0]]).trim() : '' };
  }, [m, st && st.oi]);
  // para músicos: el acorde de ahora y el que sigue
  const steps = useMemo(() => (m ? practiceSteps(m) : []), [m]);
  const stepRef = useRef(0);
  const stepNow = useMemo(() => {
    if (!steps.length || !cur) return -1;
    const i = stepAtPos(steps, { block: cur.block, line: cur.line, seg: cur.seg, oi: st.oi }, stepRef.current);
    stepRef.current = i;
    return i;
  }, [steps, cur && cur.block, cur && cur.line, cur && cur.seg, st && st.oi]);
  const shift = (st && st.shift) || 0;
  const showChords = mode === 'chords' && setting('followDock') !== false && stepNow >= 0;
  const status = v.status;
  const part = song && song.mass && song.mass.length ? (massParts.value.find((p) => p.id === song.mass[0]) || {}).name : null;
  const setItems = v.set && v.set.items || [];
  const nextSong = useMemo(() => {
    if (!st || !st.songId || !setItems.length) return null;
    const k = st.idx != null && setItems[st.idx] && setItems[st.idx].songId === st.songId ? st.idx : setItems.findIndex((it) => it.songId === st.songId);
    const it = k >= 0 ? setItems[k + 1] : null;
    if (!it) return null;
    const so = songById.value.get(it.songId);
    return { id: it.songId, title: so ? displayTitle(so) : it.title };
  }, [st && st.songId, st && st.idx, setItems]);
  const header = (
    <div class="follow-status">
      <span class={'conn conn-' + (st && st.live ? 'live' : status)}>
        {st && st.live ? <><span class="live-dot" /> En vivo</> : status === 'on' ? 'Conectado' : status === 'connecting' ? 'Conectando…' : 'Sin conexión'}
      </span>
      {v.leader && <small>dirige {v.leader}</small>}
    </div>
  );
  return (
    <Page env="cantar" class={'follow' + (st && st.live && song && mode === 'lyrics' ? ' reading' : '')} title={song ? displayTitle(song) : 'En vivo'} sub={song ? [part, cur && m.blocks[cur.block] ? m.blocks[cur.block].name : null].filter(Boolean).join(' · ') : 'Sala ' + prettyRoom(r)} backTo="/cantar"
      headerExtra={header}
      actions={<>
        {setItems.length > 0 && <IconBtn icon="list" label="Canciones de hoy" onClick={() => setSetOpen(true)} />}
        <IconBtn icon="text" label="Tamaño de la letra" onClick={() => setSizeOpen(true)} />
        <IconBtn icon="more" label="Opciones" onClick={() => setMenu(true)} />
      </>}>
      {!st && (status === 'connecting' || status === 'on') && <div class="follow-wait"><Spinner size={32} /><p>Conectando con el grupo…</p></div>}
      {!st && status === 'error' && <Empty icon="wifiOff" title="No hay conexión" text="Para seguir al grupo en vivo necesitas internet (datos o wifi). Igual puedes leer las canciones." ><Btn kind="primary" onClick={() => go('/cantar')}>Ver las canciones</Btn></Empty>}
      {st && !st.live && (
        <div class="follow-off">
          <Shepherd size={110} place="center" />
          <h2>El grupo no está en vivo ahora</h2>
          <p class="muted">Deja esta pantalla abierta: cuando empiecen, la canción aparecerá aquí sola.</p>
          {setItems.length > 0 && <Btn kind="soft" icon="list" onClick={() => setSetOpen(true)}>Ver las canciones de hoy</Btn>}
        </div>
      )}
      {st && st.live && !song && <div class="follow-wait"><Spinner size={32} /><p>Recibiendo la canción…</p></div>}
      {st && st.live && song && m && mode === 'lyrics' && (
        <div class="follow-paper">
          <Paper song={song} model={m} mode="lyrics" fmt={fmt} cur={cur} autoScroll={auto} scale={setting('lyricScale')} shift={shift} title={displayTitle(song)}
            next={nextSong ? { title: nextSong.title } : null}
            slot={<div class="follow-slot">
              {!auto && <Btn kind="primary" size="sm" icon="target" onClick={() => setAuto(true)}>Volver a lo que se canta</Btn>}
              {auto && nextInfo && <p class="follow-next"><small>Sigue:</small> <b>{nextInfo.name}</b>{nextInfo.first && <span> «{nextInfo.first}»</span>}</p>}
            </div>}>
            <PaperCredits compact />
          </Paper>
        </div>
      )}
      {st && st.live && song && m && mode === 'chords' && (
        <div class={'reader follow-reader' + (showChords ? ' pad-chords' + (inst === 'piano' ? ' pad-piano' : '') : '')}>
          {st.shift ? <p class="follow-key"><Chip icon="music">Tono cambiado {st.shift > 0 ? '+' : ''}{st.shift}</Chip></p> : null}
          <SongSheet model={m} mode="chords" fmt={fmt} cur={cur} autoScroll={auto} scale={setting('lyricScale')} />
          <SongEnd compact />
        </div>
      )}
      {st && st.live && song && mode === 'chords' && (
        <div class={'follow-dock' + (showChords ? ' with-chords' : '')}>
          {!auto && <Btn kind="primary" icon="target" onClick={() => setAuto(true)}>Volver a lo que se canta</Btn>}
          {auto && !showChords && nextInfo && <p class="follow-next"><small>Sigue:</small> <b>{nextInfo.name}</b> {nextInfo.first && <span>«{nextInfo.first}»</span>}</p>}
          {showChords && (
            <div class={'follow-chords pr-now' + (inst === 'piano' ? ' is-piano' : '')}>
              <ChordBig tok={steps[stepNow].tok} label="Ahora" fmt={fmt} />
              <InstrumentVisual tok={soundingTok(steps[stepNow].tok, shift)} instrument={inst} notation={setting('notation')} size={0.8} />
              <ChordBig tok={steps[stepNow + 1] ? steps[stepNow + 1].tok : null} label={steps[stepNow + 1] && steps[stepNow + 1].oi !== steps[stepNow].oi && m.blocks[m.order[steps[stepNow + 1].oi]] ? 'Después · ' + m.blocks[m.order[steps[stepNow + 1].oi]].name.toLowerCase() : 'Después'} small fmt={fmt} />
            </div>
          )}
        </div>
      )}
      <TextSizeSheet open={sizeOpen} onClose={() => setSizeOpen(false)} />
      <Sheet open={menu} onClose={() => setMenu(false)} title="¿Cómo quieres verlo?">
        <Seg value={mode} onChange={(x) => { setMode(x); }} options={[{ v: 'lyrics', label: 'Solo letra' }, { v: 'chords', label: 'Con acordes' }]} label="Vista" class="mb" />
        {mode === 'chords' && <><InstrumentPicker /><NotationPicker />
          <Switch checked={setting('followDock') !== false} onChange={(x) => setSetting('followDock', x)} label="Acorde grande abajo" hint="El de ahora, cómo se toca y el que sigue" /></>}
        <MenuItem icon="list" title="Ver todas las canciones" onClick={() => { setMenu(false); go('/cantar'); }} />
        <p class="muted small mt">Sala {prettyRoom(r)} · {v.links ? 'conectado a ' + v.links + ' servidor' + (v.links > 1 ? 'es' : '') : 'sin conexión'}{v.delay != null ? ' · demora ' + (v.delay / 1000).toFixed(1) + ' s' : ''}</p>
      </Sheet>
      <Sheet open={setOpen} onClose={() => setSetOpen(false)} title={(v.set && v.set.name) || 'Canciones de hoy'}>
        <div class="list">
          {setItems.map((it, k) => {
            const so = songById.value.get(it.songId);
            const isCur = st && st.songId === it.songId;
            return (
              <button type="button" class={'song-row' + (isCur ? ' cur' : '')} onClick={() => { setSetOpen(false); if (so) go('/cantar/' + so.id); }}>
                <span class="sr-num">{k + 1}</span>
                <span class="sr-t"><b>{so ? displayTitle(so) : it.title}</b><small>{it.part || (isCur ? 'Ahora' : '')}</small></span>
                {isCur && <span class="live-dot" />}
              </button>
            );
          })}
        </div>
      </Sheet>
    </Page>
  );
}
