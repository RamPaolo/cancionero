/* Seguir al grupo en vivo: la letra (o los acordes) de lo que se está cantando, sola, sin tocar nada */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { go, appUrl } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, MenuItem, Chip, Empty, Spinner, Switch } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import { SongEnd, Shepherd } from '../ui/art.jsx';
import { Paper, PaperCredits } from '../ui/Paper.jsx';
import { live, eco, follow, unfollow, setFollowRole, votar, senal, esMiSala, prettyRoom, normRoom } from '../sync/room.js';
import { sesion } from '../state/sesion.js';
import { songById, modelOf, displayTitle, numTitle, songNum, setting, setSetting, settings, credits, massParts, isAdmin } from '../state/store.js';
import { keepAwake } from '../lib/util.js';
import { lineText } from '../lib/song.js';
import { hash32 } from '../lib/util.js';
import { TextSizeSheet } from './Cantar.jsx';
import { InstrumentPicker, NotationPicker } from './shared.jsx';
import { InstrumentVisual, ChordBig, soundingTok } from '../ui/InstrumentDock.jsx';
import { practiceSteps, stepAtPos } from '../engine/steps.js';
import { useVista } from '../ui/useVista.js';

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
/** cómo está la señal ahora (ver senal en room.js), sin parpadear: un corte de menos de 4 s no se dice */
export function useSenal(v) {
  const [, tic] = useState(0), buena = useRef({ e: 'busca', at: 0 });
  useEffect(() => { const iv = setInterval(() => tic((x) => x + 1), 1000); return () => clearInterval(iv); }, []);
  const now = Date.now(), e = senal(v, now), b = buena.current;
  if (e === 'red' && b.e !== 'red') { if (!b.corte) b.corte = now; if (now - b.corte < 4000) return b.e; } else b.corte = 0;
  b.e = e; return e;
}
export function LiveBanner({ big }) {
  const v = live.value, e = useSenal(v);
  if (v.role !== 'follow' || !v.state || (e !== 'vivo' && !(e === 'mudo' && v.at)) || sesion.value) return null;
  const song = v.song || songById.value.get(v.state.songId);
  return (
    <button type="button" class={'live-banner' + (big ? ' big' : '')} onClick={() => go('/sala/' + v.room)}>
      <span class="live-dot" />
      <span class="lb-t"><b>El grupo está en vivo</b><small>{song ? '«' + numTitle(song) + '»' : 'Conectado'}{v.leader ? ' · dirige ' + v.leader : ''}</small></span>
      <span class="lb-go">Seguir <Icon name="next" size={18} /></span>
    </button>
  );
}

function useLiveSong(v) {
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
  // en el celular que dirige: se ve lo mismo que ve el grupo, sin conectarse como uno más (así no se corta el en vivo)
  const yo = esMiSala(r), dirijo = live.value.role === 'lead' && live.value.room === r;
  const v = dirijo ? { ...live.value, ...eco.value, at: Date.now() } : live.value;
  const st = v.state, senalAhora = useSenal(v), en = dirijo ? 'vivo' : senalAhora, vivo = !!(st && st.live) && en !== 'fin';
  // «mia»: la canción que esta persona eligió mirar (porque cambiaron y la app todavía no se dio cuenta). Dura hasta que la del
  // grupo cambie: ahí vuelve sola a lo que se canta
  const [mia, setMia] = useState(null);
  const viva = useLiveSong(v), otra = mia ? songById.value.get(mia) : null;
  const song = otra || viva;
  const m = song ? modelOf(song) : null;
  useEffect(() => { setMia(null); }, [st && st.songId]);
  useEffect(() => { if (r && !dirijo) follow(r, { role: mode === 'chords' ? 'musico' : 'cantar', instrument: setting('instrument') }); }, [r, dirijo]);
  // al salir, la sala del grupo sigue conectada (para avisar en el inicio), pero ya no cuenta como «te sigue»
  useEffect(() => () => { if (live.value.role !== 'follow') return; if (normRoom(credits.value.liveRoom) === live.value.room) setFollowRole('app'); else unfollow(); }, []);
  useEffect(() => { setFollowRole(mode === 'chords' ? 'musico' : 'cantar', setting('instrument')); setSetting('followMode', mode); }, [mode]);
  useEffect(() => { keepAwake.want = true; keepAwake(true); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  // si la persona mueve la pantalla con el dedo, se deja de seguir: hasta que toque «Volver», o sola si pasa un rato sin tocar
  const toque = useRef(0);
  useEffect(() => {
    const onScroll = () => { toque.current = Date.now(); setAuto(false); };
    window.addEventListener('touchmove', onScroll, { passive: true });
    window.addEventListener('wheel', onScroll, { passive: true });
    return () => { window.removeEventListener('touchmove', onScroll); window.removeEventListener('wheel', onScroll); };
  }, []);
  useEffect(() => { if (auto) return; const iv = setInterval(() => { if (Date.now() - toque.current > 15000) setAuto(true); }, 1000); return () => clearInterval(iv); }, [auto]);
  useEffect(() => { if (song) { setAuto(true); window.scrollTo({ top: 0 }); } }, [song && song.id]);
  const inst = setting('instrument');
  const fmt = useMemo(() => chordFormatter({ shift: (st && st.shift) || 0, notation: setting('notation'), key: m && m.key, instrument: inst }), [m, st && st.shift, settings.value.notation, inst]);
  // solo se señala lo que se sabe: 3 el renglón, 2 la parte; si no, la letra entera sin marcar nada (para que nadie se pierda)
  const niv = vivo && !otra ? (st.niv != null ? st.niv : 3) : 1;
  const cur = vivo && song && m && !otra ? (niv >= 3 ? { block: st.block, line: st.line, seg: st.seg, v: st.pv, n: st.pn } : niv === 2 ? { block: st.pt != null ? st.pt : st.block } : null) : null;
  const ve = useMemo(() => ({ nivel: niv, line: cur && cur.line, lines: niv === 2 && cur && m.blocks[cur.block] ? m.blocks[cur.block].lines : null, z: otra ? null : st && st.z }), [niv, st, m, otra]);
  useVista(mode === 'chords' ? '.follow-reader' : '.follow-paper', ve, auto && !!(vivo && m), (song && song.id) + mode + setting('lyricScale'), () => {
    const a = document.querySelector('.topbar'), b = document.querySelector('.follow-cand') || (mode === 'chords' ? document.querySelector('.follow-dock') : null); return { arriba: a ? a.getBoundingClientRect().bottom : 0, abajo: b ? window.innerHeight - b.getBoundingClientRect().top : 0 };
  });
  // ¿cambiaron de canción? Mientras la app duda, cada uno puede elegir la que está oyendo, de un toque
  const cands = !otra && vivo && st.cand ? st.cand.map((id) => songById.value.get(id)).filter((x) => x && (!viva || x.id !== viva.id)).slice(0, 3) : [];
  // elegir ahí avisa al celular que dirige: si dos personas eligen la misma, cambia para todo el grupo
  const [avise, setAvise] = useState(null);
  useEffect(() => { setAvise(null); }, [st && st.songId]);
  const avisa = (x) => { votar(x.id); setAvise(x.id); setMia(x.id); setAuto(true); };
  const nextInfo = useMemo(() => {
    if (!m || !cur || niv < 3 || st.oi == null) return null;
    const nb = m.order[st.oi + 1];
    if (nb == null) return null;
    const b = m.blocks[nb];
    return { name: b.name, first: b.lines.length ? lineText(m.lines[b.lines[0]]).trim() : '' };
  }, [m, st && st.oi, niv]);
  // para músicos: el acorde de ahora y el que sigue
  const steps = useMemo(() => (m ? practiceSteps(m) : []), [m]);
  const stepRef = useRef(0);
  const stepNow = useMemo(() => {
    if (!steps.length || !vivo || otra || st.line == null) return -1;       // (si no se sabe el renglón, se ve apagado: es lo más probable)
    const i = stepAtPos(steps, { block: st.block, line: st.line, seg: st.seg, oi: st.oi, pass: st.ps }, stepRef.current);
    stepRef.current = i;
    return i;
  }, [steps, otra, vivo, st && st.block, st && st.line, st && st.seg, st && st.oi, st && st.ps]);
  const shift = (st && st.shift) || 0;
  const showChords = mode === 'chords' && setting('followDock') !== false && stepNow >= 0;
  const part = (!otra && st && st.mom) || (song && song.mass && song.mass.length ? (massParts.value.find((p) => p.id === song.mass[0]) || {}).name : null);
  const setItems = v.set && v.set.items || [];
  const nextSong = useMemo(() => {
    if (!st || !st.songId || !setItems.length) return null;
    const k = st.idx != null && setItems[st.idx] && setItems[st.idx].songId === st.songId ? st.idx : setItems.findIndex((it) => it.songId === st.songId);
    const it = k >= 0 ? setItems[k + 1] : null;
    if (!it) return null;
    const so = songById.value.get(it.songId);
    return { id: it.songId, title: so ? numTitle(so) : it.title };
  }, [st && st.songId, st && st.idx, setItems]);
  const DICE = { vivo: ['live', <><span class="live-dot" /> En vivo</>], mudo: ['error', <><Icon name="wifiOff" size={15} /> Quien dirige se quedó sin señal: esto es lo último</>], red: ['error', <><Icon name="wifiOff" size={15} /> Tu celular está sin internet</>], busca: ['connecting', 'Buscando al grupo…'], fin: ['on', 'No están en vivo ahora'] };
  const header = !(dirijo && sesion.value) && (
    <div class="follow-status">
      <span class={'conn conn-' + DICE[en][0]}>{DICE[en][1]}</span>
      {en !== 'mudo' && en !== 'red' && v.leader && <small>{yo ? 'diriges tú' : 'dirige ' + v.leader}{yo && en === 'vivo' ? ' desde otro equipo' : ''}</small>}
    </div>
  );
  return (
    <Page env="cantar" class={'follow' + (vivo && song && mode === 'lyrics' ? ' reading' : '')} title={song ? numTitle(song) : 'En vivo'} sub={song ? [part, cur && m.blocks[cur.block] ? m.blocks[cur.block].name : null].filter(Boolean).join(' · ') : 'Sala ' + prettyRoom(r)} backTo="/cantar"
      headerExtra={header}
      actions={<>
        {setItems.length > 0 && <IconBtn icon="list" label="Canciones de hoy" onClick={() => setSetOpen(true)} />}
        <IconBtn icon="text" label="Tamaño de la letra" onClick={() => setSizeOpen(true)} />
        <IconBtn icon="more" label="Opciones" onClick={() => setMenu(true)} />
      </>}>
      {/* es SU sala: volver a dirigir está a un toque (la franja roja de arriba, o este botón) */}
      {yo && !dirijo && isAdmin.value && en !== 'vivo' && en !== 'busca' && (
        <div class="card mia mb"><p><b>Esta es tu sala.</b> Aquí el grupo ve lo que tocas.</p><Btn kind="primary" size="sm" icon="radio" onClick={() => go('/vivo')}>Empezar un en vivo</Btn></div>
      )}
      {en === 'busca' && !song && <div class="follow-wait"><Spinner size={32} /><p>Buscando al grupo…</p></div>}
      {en === 'red' && !vivo && <Empty icon="wifiOff" title="Tu celular está sin internet" text="Para seguir al grupo en vivo necesitas internet (datos o wifi). Igual puedes leer las canciones." ><Btn kind="primary" onClick={() => go('/cantar')}>Ver las canciones</Btn></Empty>}
      {en === 'fin' && (
        <div class="follow-off">
          <Shepherd size={110} place="center" />
          <h2>El grupo no está en vivo ahora</h2>
          <p class="muted">Deja esta pantalla abierta: cuando empiecen, la canción aparecerá aquí sola.</p>
          {setItems.length > 0 && <Btn kind="soft" icon="list" onClick={() => setSetOpen(true)}>Ver las últimas canciones</Btn>}
        </div>
      )}
      {vivo && !song && en !== 'busca' && <div class="follow-wait"><Spinner size={32} /><p>{st.songId ? 'Recibiendo la canción…' : 'Ya están en vivo. Apenas elijan la canción, aparece aquí.'}</p></div>}
      {vivo && song && m && mode === 'lyrics' && (
        <div class="follow-paper" key={song.id}>
          <Paper song={song} model={m} mode="lyrics" fmt={fmt} cur={cur} scale={setting('lyricScale')} shift={shift} title={numTitle(song)}
            next={nextSong ? { title: nextSong.title } : null}>
            <PaperCredits compact />
          </Paper>
          {/* la hoja se desliza entera: si la persona se fue con el dedo, un botón flotante la trae de vuelta */}
        </div>
      )}
      {vivo && song && m && mode === 'chords' && (
        <div class={'reader follow-reader' + (showChords ? ' pad-chords' + (inst === 'piano' ? ' pad-piano' : '') : '')}>
          {st.shift ? <p class="follow-key"><Chip icon="music">Tono cambiado {st.shift > 0 ? '+' : ''}{st.shift}</Chip></p> : null}
          <SongSheet model={m} mode="chords" fmt={fmt} cur={cur} scale={setting('lyricScale')} fade={false} />
          <SongEnd compact />
        </div>
      )}
      {vivo && song && mode === 'chords' && (
        <div class={'follow-dock' + (showChords ? ' with-chords' : '')}>
          {auto && !showChords && nextInfo && <p class="follow-next"><small>Sigue:</small> <b>{nextInfo.name}</b> {nextInfo.first && <span>«{nextInfo.first}»</span>}</p>}
          {showChords && (
            <div class={'follow-chords pr-now' + (inst === 'piano' ? ' is-piano' : '') + (niv < 3 ? ' duda' : '')}>
              <ChordBig tok={steps[stepNow].tok} label="Ahora" fmt={fmt} />
              <InstrumentVisual tok={soundingTok(steps[stepNow].tok, shift)} instrument={inst} notation={setting('notation')} size={0.8} />
              <ChordBig tok={steps[stepNow + 1] ? steps[stepNow + 1].tok : null} label={steps[stepNow + 1] && steps[stepNow + 1].oi !== steps[stepNow].oi && m.blocks[m.order[steps[stepNow + 1].oi]] ? 'Después · ' + m.blocks[m.order[steps[stepNow + 1].oi]].name.toLowerCase() : 'Después'} small fmt={fmt} />
            </div>
          )}
        </div>
      )}
      {/* la hoja se queda quieta; abajo, lo justo: elegir si cambiaron de canción, o volver a lo que se canta */}
      {vivo && song && !dirijo && (cands.length > 0
        ? <div class={'follow-cand' + (showChords ? ' arriba' : '')} role="status">
            <b>¿Cambiaron de canción? Toca la que están cantando:</b>
            <div>{cands.map((x) => <button type="button" key={x.id} onClick={() => avisa(x)}>{numTitle(x)}</button>)}</div>
          </div>
        : (otra || !auto) && <div class={'follow-float' + (showChords ? ' arriba' : '')}>
            {otra && (avise === otra.id ? <p class="ff-nota"><Icon name="check" size={15} /> Avisado: si otra persona elige la misma, cambia para todos</p>
              : <Btn kind="soft" icon="radio" onClick={() => { votar(otra.id); setAvise(otra.id); }}>Es la que están cantando</Btn>)}
            <Btn kind="primary" icon="target" onClick={() => { setMia(null); setAuto(true); }}>{otra ? 'Volver a la canción del grupo' : 'Volver a lo que se canta'}</Btn>
          </div>)}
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
            const isCur = st && st.songId === it.songId, ve1 = song && song.id === it.songId;
            return (
              <button type="button" class={'song-row' + (ve1 ? ' cur' : '')} onClick={() => { setSetOpen(false); if (so) { setMia(isCur ? null : so.id); setAuto(true); } }}>
                <span class="sr-num">{songNum(so) || '·'}</span>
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
