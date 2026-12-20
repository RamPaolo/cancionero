/* Tocar: la canción con acordes para quien toca (compacta). Baja sola a la velocidad que elijas, o siguiendo lo
   que escucha el micrófono / el teclado por cable; pasa de canción al toque (botones, deslizando, pedal o teclado,
   y con la voz). Si se comparte en vivo, todos los celulares del grupo siguen la misma canción y el mismo renglón. */
import { useEffect, useMemo, useRef, useState, useCallback } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, MenuItem, Empty, Switch, Field, Stepper, useConfirm, Spinner } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import { songs, songById, modelOf, displayTitle, numTitle, songNum, songRef, setting, setSetting, settings, setlists, massParts, credits, notify, sections, saveSetlist, prefOf, setPref, findSet, isAdmin } from '../state/store.js';
import { live, peersCount, startLeading, leadState, leadSong, leadSet, stopLeading } from '../sync/room.js';
import { KeyControl } from './shared.jsx';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { ShareRoom } from './Vivo.jsx';
import { Oido, prepararVoz } from '../oido/oido.js';
import { oidoListo, bajada, bajarSolo } from '../oido/descarga.js';
import { useVista } from '../ui/useVista.js';
import { ritmos, guardaRitmo } from '../oido/ritmo.js';
import { VozCard } from '../ui/VozCard.jsx';
import { midi, enableMidi, sounding, onMidi } from '../engine/midi.js';
import { mic } from '../engine/audio.js';
import { pianoOn, pianoOff } from '../engine/synth.js';
import { keepAwake, todayISO } from '../lib/util.js';
import { lineText } from '../lib/song.js';
import { voiceCommands, voice } from '../engine/voice.js';
import { Recorder } from '../engine/recorder.js';
import { practiceSteps } from '../engine/steps.js';

const SPEEDS = [3, 4.5, 6, 8, 10.5, 13.5, 17, 22, 28, 36, 46];      // px por segundo (nivel 1 a 11)
const partName = (id) => { if (!id) return ''; const p = massParts.value.find((x) => x.id === id); return p ? p.name : id; };
/** lo que se manda al grupo cuando no se sabe el renglón: en qué renglones puede ir (los más probables primero) */
const firma = (f) => [f.nivel, f.nivel === 2 ? f.parte : '', f.nivel <= 2 ? (f.z || []).filter(([, p]) => p >= 0.15).map(([l]) => l).sort().join() : '', (f.cand || []).map((c) => c.id).join()].join('|');
const firstLineOf = (m, b) => { const bl = m.blocks[b]; return bl && bl.lines.length ? bl.lines[0] : null; };

/** setId: id de un repertorio, 'libre', o 'c-<id de canción>' (una sola canción) */
export function Tocar({ setId, share: shareStart }) {
  const saved = findSet(setId);
  const boss = isAdmin.value;
  const single = setId && setId.startsWith('c-') ? setId.slice(2) : null;
  const [set, setSet] = useState(() => saved ? { ...saved, items: saved.items.filter((it) => it.songId).map((it) => ({ ...it })) }
    : single ? { id: null, name: 'Tocar', kind: 'ensayo', items: [{ songId: single }] } : { id: null, name: 'En vivo', kind: 'reunion', items: [] });
  const [idx, setIdx] = useState(0);
  const item = set.items[idx] || null;
  const song = item ? songById.value.get(item.songId) : null;
  const m = song ? modelOf(song) : null;
  const [shiftMap, setShiftMap] = useState(() => Object.fromEntries(set.items.map((it) => [it.songId, it.shift || prefOf(it.songId).shift || 0])));
  const shift = (song && shiftMap[song.id]) || 0;
  const [pos, setPos] = useState(null);                 // {block, line, seg, oi}
  // cuánto se sabe de dónde van: 3 el renglón · 2 la parte · 1 solo la canción (no se señala nada) · 0 quizás es otra canción
  const [foco, setFoco0] = useState({ nivel: 1, parte: null, z: null, cand: null });
  const focoRef = useRef(foco);
  const setFoco = (f) => { if (firma(f) === firma(focoRef.current)) return false; focoRef.current = f; setFoco0(f); return true; };
  const [auto, setAuto] = useState(false);              // bajar sola
  const [speed, setSpeed] = useState(5);
  const [listening, setListening] = useState(false);
  const [src, setSrc] = useState(midi.value.status === 'on' ? 'midi' : 'mic');
  const [heard, setHeard] = useState(null);
  const [sharing, setSharing] = useState(!!shareStart && isAdmin.value);
  const [sheet, setSheet] = useState(null);             // 'lista' | 'tono' | 'mas' | 'qr' | 'buscar'
  const [q, setQ] = useState('');
  const [atEnd, setAtEnd] = useState(false);
  const [confirm, confirmUi] = useConfirm();
  const found = useSongSearch(q);
  const scale = setting('playScale') || 1;
  const fmt = useMemo(() => chordFormatter({ shift, notation: setting('notation'), key: m && m.key, instrument: setting('instrument') === 'bajo' ? 'bajo' : null }), [m, shift, settings.value.notation, settings.value.instrument]);
  const tapPage = setting('tapPage') !== false;
  // si la canción tiene «acordes en el tiempo», la pantalla puede bajar siguiendo ese tiempo
  const steps = useMemo(() => (m ? practiceSteps(m) : []), [m]);
  const timed = !!(song && song.timing && song.timing.n === steps.length && setting('playTimed') !== false);
  const [tf, setTf] = useState(0);              // más lento / más rápido que la grabación (con tiempo marcado)
  const factor = Math.pow(1.07, tf);
  const elapsed = useRef(0);

  /* ---------- canción nueva: arriba, velocidad guardada ---------- */
  useEffect(() => {
    window.scrollTo({ top: 0 });
    setAtEnd(false);
    elapsed.current = 0; noEs.current.clear(); userTouch.current = 0;
    if (song) { setSpeed(prefOf(song.id).vel || setting('playSpeed') || 5); setTf(prefOf(song.id).tf || 0); }
    const first = m && m.order.length ? { block: m.order[0], line: firstLineOf(m, m.order[0]), oi: 0, seg: null } : null;
    setPos(first); setFoco({ nivel: listening ? 3 : 1, parte: null, z: null, cand: null });
    if (sharingRef.current) sendSong();
  }, [song && song.id]);

  /* ---------- compartir en vivo ---------- */
  const sharingRef = useRef(sharing);
  sharingRef.current = sharing;
  const setForGroup = () => ({ ...set, items: set.items.map((it) => ({ ...it, title: songById.value.get(it.songId) ? displayTitle(songById.value.get(it.songId)) : '', part: partName(it.part) })) });
  const sendSong = () => {
    if (!song) { leadState({ songId: null }); return; }
    leadSong(song);
    const first = m && m.order.length ? { block: m.order[0], line: firstLineOf(m, m.order[0]) } : null;
    leadState({ songId: song.id, shift, block: first ? first.block : null, line: first ? first.line : null, oi: 0, seg: null, idx, ...focoMsg() }, true);
  };
  useEffect(() => {
    if (!sharing) return;
    let alive = true;
    startLeading({ name: (credits.value.contact && credits.value.contact.name) || setting('name') || '', mode: set.kind || 'reunion' }).then(() => {
      if (!alive) return;
      leadSet(setForGroup());
      leadState({ live: true, mode: set.kind || 'reunion' }, true);
      sendSong();
    }).catch(() => notify('No se pudo conectar para compartir en vivo', { kind: 'bad' }));
    return () => { alive = false; };
  }, [sharing]);
  useEffect(() => { if (sharing) leadState({ shift }, true); }, [shift]);
  // sin internet el grupo no ve los cambios: se avisa una vez, y otra cuando vuelve
  useEffect(() => {
    if (!sharing) return;
    let corte = 0, dicho = false;
    const iv = setInterval(() => {
      const t = Date.now();
      if (live.value.status === 'on') { corte = 0; if (dicho) { dicho = false; notify('Volvió la conexión: el grupo ya ve lo mismo que tú', { kind: 'ok' }); } return; }
      if (!corte) corte = t; else if (!dicho && t - corte > 6000) { dicho = true; notify('Sin internet: el grupo no ve los cambios. Apenas vuelva, se pone al día solo', { kind: 'bad' }); }
    }, 2000);
    return () => clearInterval(iv);
  }, [sharing]);
  useEffect(() => { keepAwake.want = true; keepAwake(true); return () => { keepAwake.want = false; keepAwake(false); }; }, []);

  function focoMsg() { const f = focoRef.current; return { niv: f.nivel, pt: f.nivel === 2 ? f.parte : null, z: f.nivel <= 2 && f.z ? f.z.slice(0, 6) : null, cand: f.cand && f.cand.length ? f.cand.map((c) => c.id) : null }; }
  const sendPos = useCallback((p) => { if (sharingRef.current && p) leadState({ block: p.block, line: p.line, seg: p.seg != null ? p.seg : null, oi: p.oi != null ? p.oi : null, ...focoMsg() }); }, []);

  /* ---------- bajar sola ---------- */
  const userTouch = useRef(0);
  useEffect(() => {
    if (!auto || listening || !timed) return;
    // con el tiempo marcado: cada acorde llega cuando le toca (más rápido o más lento con − / +)
    const T = song.timing.T;
    let raf = 0, last = performance.now(), k = -1;
    const tick = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (Date.now() - userTouch.current > 1200) elapsed.current += dt * factor;
      const el = elapsed.current;
      let nk = 0; while (nk + 1 < steps.length && T[nk + 1] <= el) nk++;
      if (el > T[steps.length] + 0.5) { setAuto(false); return; }
      if (nk !== k) {
        k = nk;
        const s2 = steps[nk];
        const np = { block: s2.block, line: s2.line, seg: s2.seg, oi: s2.oi };
        setFoco({ nivel: 3, parte: s2.block, z: null, cand: null }); setPos(np); sendPos(np);
        const ln = document.querySelector('.play-sheet .ln[data-i="' + s2.line + '"]');
        if (ln && Date.now() - userTouch.current > 2500) { const r = ln.getBoundingClientRect(), vh = window.innerHeight; if (r.top < vh * 0.14 || r.top > vh * 0.4) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - vh * 0.24), behavior: 'smooth' }); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [auto, listening, timed, factor, song && song.id]);
  useEffect(() => {
    if (!auto || listening || timed) return;
    let raf = 0, last = performance.now(), acc = 0;
    const tick = (t) => {
      const dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (Date.now() - userTouch.current > 1200) {
        acc += SPEEDS[speed - 1] * scale * dt;
        if (acc >= 1) { const d = Math.floor(acc); acc -= d; window.scrollBy(0, d); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [auto, speed, listening, scale]);
  // fin de la canción / renglón a la vista (para el grupo, si no está escuchando)
  useEffect(() => {
    let tm = 0;
    const onScroll = () => {
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6;
      setAtEnd(end);
      if (end && auto) setAuto(false);
      if (!sharingRef.current || listening) return;
      clearTimeout(tm);
      tm = setTimeout(() => {
        const y = window.innerHeight * 0.3;
        const els = document.querySelectorAll('.play-sheet .ln[data-i]');
        let best = null; const z = [];
        for (const el of els) { const r = el.getBoundingClientRect(); if (!best && r.bottom >= y) best = el; if (r.top >= 40 && r.bottom <= window.innerHeight * 0.62) z.push(+el.dataset.i); }
        if (best && m) {
          const li = +best.dataset.i, b = m.lines[li].block;
          // no se sabe en qué renglón van (solo lo que mira quien dirige): al grupo se le muestra ese pedazo, sin señalar
          setFoco({ nivel: 1, parte: b, z: z.slice(0, 6).map((l) => [l, +(1 / Math.min(6, z.length)).toFixed(2)]), cand: null });
          setPos((p) => {
            if (p && p.line === li) return p;
            let oi = p && p.oi != null ? p.oi : 0;
            const ks = m.order.map((x, k) => (x === b ? k : -1)).filter((k) => k >= 0);
            oi = ks.find((k) => k >= oi) ?? ks[ks.length - 1] ?? oi;
            const np = { block: b, line: li, oi, seg: null };
            sendPos(np);
            return np;
          });
        }
      }, 250);
    };
    const mark = () => { userTouch.current = Date.now(); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('touchmove', mark, { passive: true });
    window.addEventListener('wheel', mark, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('touchmove', mark); window.removeEventListener('wheel', mark); clearTimeout(tm); };
  }, [auto, listening, m]);

  /* ---------- pasar de página y de canción ---------- */
  const choose = (k) => { if (k < 0 || k >= set.items.length) return; setIdx(k); if (sharingRef.current) setTimeout(() => leadState({ idx: k }), 0); };
  const nextSong = () => choose(idx + 1);
  const prevSong = () => choose(idx - 1);
  const page = (dir) => {
    if (listening) userTouch.current = Date.now() + 5000;                 // la movió a propósito: que el oído no la devuelva enseguida
    const doc = document.documentElement;
    const atBottom = window.innerHeight + window.scrollY >= doc.scrollHeight - 6;
    if (dir > 0 && atBottom) { if (idx < set.items.length - 1) nextSong(); return; }
    if (dir < 0 && window.scrollY <= 2) { if (idx > 0) prevSong(); return; }
    window.scrollBy({ top: dir * window.innerHeight * 0.62, behavior: 'smooth' });
  };
  useEffect(() => {
    const k = (e) => {
      if (sheet || /input|textarea|select/i.test((e.target && e.target.tagName) || '')) return;
      if (['PageDown', 'ArrowDown', 'ArrowRight', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); page(1); }
      else if (['PageUp', 'ArrowUp', 'ArrowLeft'].includes(e.key)) { e.preventDefault(); page(-1); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  // deslizar a los lados: otra canción; tocar abajo/arriba: bajar/subir
  const touch = useRef(null);
  const onTouchStart = (e) => { const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY, at: Date.now() }; };
  const onTouchEnd = (e) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - s.at < 700) { dx < 0 ? nextSong() : prevSong(); }
  };
  const onSheetClick = (e) => {
    if (!tapPage || e.target.closest('button, a, input')) return;
    if (holdUsed.current) { holdUsed.current = false; return; }
    page(e.clientY > window.innerHeight * 0.45 ? 1 : -1);
  };
  // mantener presionado un renglón: «aquí estamos» (para el grupo y para el que escucha)
  const holdT = useRef(0), holdUsed = useRef(false);
  const onPointerDown = (e) => {
    const ln = e.target.closest('.ln[data-i]');
    clearTimeout(holdT.current);
    if (!ln || !m) return;
    holdT.current = setTimeout(() => { holdUsed.current = true; setLine(+ln.dataset.i); if (navigator.vibrate) navigator.vibrate(18); }, 480);
  };
  const cancelHold = () => clearTimeout(holdT.current);
  const setLine = (li) => {
    const b = m.lines[li].block;
    let oi = pos && pos.oi != null ? pos.oi : 0;
    const ks = m.order.map((x, k) => (x === b ? k : -1)).filter((k) => k >= 0);
    oi = ks.find((k) => k >= oi) ?? ks[ks.length - 1] ?? oi;
    const np = { block: b, line: li, oi, seg: null };
    setFoco({ nivel: 3, parte: b, z: null, cand: null }); setPos(np); sendPos(np);
    if (trk.current) trk.current.anchor(b, li, oi);
  };

  /* ---------- escuchar (micrófono o teclado por cable) ---------- */
  const trk = useRef(null);
  const rec = useRef(null), recName = useRef(''); recName.current = song ? displayTitle(song) : 'en-vivo';
  // si sale sin terminar «Guardar lo que oyó», se guarda igual (no se pierde lo grabado)
  useEffect(() => () => { const r = rec.current; if (r) { rec.current = null; r.finish(recName.current); notify('Se descargó lo que oyó (archivo .zip)', { kind: 'ok' }); } }, []);
  // ¿desde dónde? Si la pantalla está arriba, desde el comienzo; si la bajaste hasta una parte, desde ahí
  const fromScreen = () => {
    if (window.scrollY < 60 || !m) return null;
    for (const el of document.querySelectorAll('.play-sheet .ln[data-i]')) {
      const r = el.getBoundingClientRect();
      if (r.top >= window.innerHeight * 0.08) { const li = +el.dataset.i, b = m.lines[li].block, oi = m.order.indexOf(b); return { block: b, line: li, oi: oi < 0 ? 0 : oi, soft: true }; }
    }
    return null;
  };
  const setRef = useRef(set); setRef.current = set;
  // «¿Qué están tocando?»: la elige de un toque, y sigue en la parte por donde van
  const noEs = useRef(new Set()), desde = useRef(null);
  const esEsta = (id) => { const so = songById.value.get(id); if (!so || (song && song.id === id)) return; desde.current = { id, pos: { oye: true } }; pickSong(so); };
  // el oído de la letra: con wifi se baja solo (una vez), y queda listo para cuando toquen «Escuchar»; si termina con la canción
  // ya empezada, se suma sin cortar nada
  useEffect(() => { if (setting('vozOido') !== false) { if (oidoListo()) prepararVoz(); bajarSolo(); } }, []);
  useEffect(() => { if (bajada.value.status !== 'ready' || setting('vozOido') === false) return; if (trk.current && src === 'mic') trk.current.conVoz(); else prepararVoz(); }, [bajada.value.status]);
  useEffect(() => {
    if (!listening) { trk.current = null; setHeard(null); return; }
    const lib = songs.value.filter((s) => !s.draft);
    const medleys = {};
    for (const sec of sections.value.filter((x) => x.medley)) {
      const ids = lib.filter((s) => s.section === sec.id).map((s) => s.id);
      ids.forEach((id, k) => { if (ids[k + 1]) medleys[id] = ids[k + 1]; });
    }
    let alive = true, lastSong = song && song.id;
    const apply = (r) => {
      if (!alive || !r) return;
      if (r.error) { notify('El oído: ' + r.error, { kind: 'bad' }); return; }
      if (r.mic === false) { setHeard((h) => ({ ...(h || {}), status: 'sinmic', oye: '' })); if (setFoco({ nivel: 1, parte: null, z: null, cand: null }) && sharingRef.current) leadState(focoMsg(), true); if (rec.current) rec.current.mark('se perdió el micrófono'); return; }
      if (r.mic === true) { notify('Volvió el micrófono: sigo escuchando', { kind: 'ok' }); if (rec.current) rec.current.sigue(); return; }
      setHeard(r);
      if (rec.current) rec.current.log(r);
      if (window.__oido) window.__oido.push(r);                    // para las pruebas (test/oido/e2e_real.py)
      if (r.song && r.song.id !== lastSong) {                       // pasaron a otra del repertorio (o la reconoció)
        lastSong = r.song.id;
        const k = setRef.current.items.findIndex((it) => it.songId === r.song.id);
        if (k < 0) { const so = songById.value.get(r.song.id); if (so) notify('Pasé a «' + numTitle(so) + '»: es la que oigo'); }
        setIdx(k < 0 ? addSong(r.song.id) : k);
        return;
      }
      const nf = setFoco({ nivel: r.nivel, parte: r.parte, z: r.z, cand: r.cand });
      if (r.pos && nf) sendPos(r.pos);
      if (r.pos && r.status !== 'searching') {
        setPos((p) => {
          if (p && p.block === r.pos.block && p.line === r.pos.line && p.seg === r.pos.seg && p.oi === r.pos.oi) return p;
          const np = { block: r.pos.block, line: r.pos.line, seg: r.pos.seg, oi: r.pos.oi };
          sendPos(np);
          return np;
        });
      }
    };
    const t = new Oido({ songs: lib, setlist: set.items.map((it) => it.songId), medleys, shifts: { ...shiftMap }, durs: ritmos(), otras: setting('liveAutoSwitch') !== false }, apply);
    if (song) t.setCurrent(song.id, shift, fromScreen(), true);
    trk.current = t; trkSong.current = song ? song.id + '|' + shift : null;
    if (src === 'midi') { enableMidi(); t.startMidi(sounding, () => lib.map((s) => ({ id: s.id, model: modelOf(s) }))); }
    else t.startMic({ voz: setting('vozOido') !== false }).catch(() => { if (!alive) return; notify(mic.value.error || 'No se pudo usar el micrófono', { kind: 'bad' }); setListening(false); });
    return () => { alive = false; t.ritmo().then((r) => { guardaRitmo(r); t.stop(); }); };
  }, [listening, src]);
  // quien dirige cambió la canción o el tono: el oído se pone ahí
  const trkSong = useRef(null);
  useEffect(() => {
    const t = trk.current, k = song ? song.id + '|' + shift : null;
    if (!t || !song || trkSong.current === k) return;
    const same = trkSong.current && trkSong.current.split('|')[0] === song.id;
    trkSong.current = k;
    const h = heard && heard.song;
    if (h && h.id === song.id && h.tr === shift) return;             // fue el propio oído el que pasó de canción
    t.ritmo().then(guardaRitmo);
    const d = desde.current && desde.current.id === song.id ? desde.current.pos : null; desde.current = null;
    t.setCurrent(song.id, shift, same ? pos : d);
  }, [song && song.id, shift]);
  useEffect(() => { if (trk.current) trk.current.setSetlist(set.items.map((it) => it.songId)); }, [set.items]);
  useEffect(() => onMidi((e) => { if (setting('appSound') && listening && src === 'midi') { if (e.type === 'on') pianoOn(e.note, e.vel); if (e.type === 'off') pianoOff(e.note); } }), [listening, src]);
  // mientras escucha, la pantalla sigue a lo que suena, moviéndose lo menos posible (vista.js): si sabe el renglón, lo sigue; si
  // solo sabe la parte o la canción, deja a la vista la zona más probable sin señalar nada
  const nivel = foco.nivel, parte = foco.parte;
  const ve = useMemo(() => ({ nivel, line: pos && pos.line, lines: nivel === 2 && m && m.blocks[parte] ? m.blocks[parte].lines : null, z: foco.z }), [foco, pos, m]);
  useVista('.play-sheet', ve, listening && !sheet && !!m, (song && song.id) + '|' + scale, () => {
    const a = document.querySelector('.topbar'), b = document.querySelector('.play-dock'); return { arriba: a ? a.getBoundingClientRect().bottom : 0, abajo: b ? window.innerHeight - b.getBoundingClientRect().top : 0, quieto: Date.now() - userTouch.current < 2500 };
  });

  /* ---------- voz: «siguiente», «anterior», «baja», «sube», «pausa», «dale», «otra vez» ---------- */
  useEffect(() => {
    if (!voice.value.on) return;
    return voiceCommands((cmd) => {
      if (cmd === 'siguiente') nextSong();
      else if (cmd === 'anterior') prevSong();
      else if (cmd === 'baja') page(1);
      else if (cmd === 'sube') page(-1);
      else if (cmd === 'pausa') setAuto(false);
      else if (cmd === 'dale') setAuto(true);
      else if (cmd === 'otra') window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, [voice.value.on, idx, set.items.length]);

  /* ---------- repertorio ---------- */
  function addSong(id) {
    const items = set.items.slice();
    const k = Math.min(items.length, idx + 1);
    items.splice(k, 0, { songId: id });
    const ns = { ...set, items };
    setSet(ns);
    if (sharingRef.current) leadSet({ ...ns, items: ns.items.map((it) => ({ ...it, title: songById.value.get(it.songId) ? displayTitle(songById.value.get(it.songId)) : '', part: partName(it.part) })) });
    return k;
  }
  const pickSong = (s) => { const k = set.items.findIndex((it) => it.songId === s.id); setSheet(null); setQ(''); if (k >= 0) choose(k); else { const nk = addSong(s.id); setTimeout(() => setIdx(nk), 0); } };
  const changeShift = (v) => { setShiftMap((mp) => ({ ...mp, [song.id]: v })); setPref(song.id, 'shift', v); };
  const changeSpeed = (v) => { setSpeed(v); if (song) setPref(song.id, 'vel', v); setSetting('playSpeed', v); };
  const slower = () => (timed ? (setTf(Math.max(-6, tf - 1)), song && setPref(song.id, 'tf', Math.max(-6, tf - 1))) : changeSpeed(Math.max(1, speed - 1)));
  const faster = () => (timed ? (setTf(Math.min(6, tf + 1)), song && setPref(song.id, 'tf', Math.min(6, tf + 1))) : changeSpeed(Math.min(SPEEDS.length, speed + 1)));
  const toggleShare = async () => {
    if (sharing) {
      if (await confirm({ title: '¿Dejar de compartir en vivo?', text: 'Las pantallas del grupo dirán que ya no están en vivo.', yes: 'Dejar de compartir' })) { setSharing(false); await stopLeading(); }
    } else { setSharing(true); setSheet('qr'); }
  };
  const exit = async () => {
    if (sharing && !(await confirm({ title: '¿Terminar el en vivo?', text: 'Las pantallas del grupo dirán que ya no están en vivo.', yes: 'Terminar', danger: true }))) return;
    setListening(false); if (sharing) await stopLeading();
    go(saved ? '/vivo' : single ? '/cantar/' + single : '/vivo', { replace: true });
  };
  const saveRep = () => { const id = saveSetlist({ ...set, id: set.id || undefined, name: set.name === 'En vivo' || set.name === 'Tocar' ? 'Repertorio ' + todayISO() : set.name, date: set.date || todayISO() }); setSet({ ...set, id }); notify('Repertorio guardado', { kind: 'ok' }); };
  const toggleRec = () => {
    if (rec.current) { rec.current.finish(song ? displayTitle(song) : 'en-vivo'); rec.current = null; notify('Listo: se descargó lo que oyó (archivo .zip)', { kind: 'ok' }); }
    else { if (!listening || src !== 'mic') { setSrc('mic'); setListening(true); } rec.current = new Recorder({ song: song && song.id, setlist: set.items.map((it) => it.songId), voz: { descargada: oidoListo(), activada: setting('vozOido') !== false, estado: bajada.value.status, error: bajada.value.error || null } }); notify('Grabando lo que oye… vuelve a tocar «Guardar lo que oyó» para terminar'); }
    setSheet(null);
  };

  const nextItem = set.items[idx + 1] ? songById.value.get(set.items[idx + 1].songId) : null;
  const curBlock = m && pos && m.blocks[pos.block];
  const st = heard;
  const sug = listening ? (foco.cand || []).filter((c) => !noEs.current.has(c.id)).map((c) => songById.value.get(c.id)).filter(Boolean).slice(0, 3) : [];
  const marca = !pos || !(listening || sharing || (auto && timed)) ? null : nivel >= 3 ? { block: pos.block, line: pos.line, seg: pos.seg } : nivel === 2 ? { block: parte } : null;
  const statusTxt = st && st.status === 'sinmic' ? 'No me llega sonido (¿una llamada u otra app?). Vuelvo a abrir el micrófono…' : !st ? (bajada.value.prep ? 'Preparando el oído…' : 'Escuchando…')
    : st.status === 'searching' ? 'Buscando la canción…' : st.status === 'waiting' ? 'Espera (silencio)' : st.status === 'end' ? 'Terminó'
    : nivel === 0 ? 'Creo que cambiaron de canción…' : nivel === 1 ? (st.voz || src === 'midi' ? 'En esta canción; busco por dónde van' : 'Solo oigo acordes: no sé por dónde van') : nivel === 2 ? 'En esta parte' : st.src === 'letra' ? 'Siguiendo la letra y los acordes' : 'Siguiendo los acordes';
  return (
    <Page env="vivo" class={'play' + (sharing ? ' is-live' : '')} title={song ? numTitle(song) : set.name}
      sub={song ? [partName(item.part) || songRef(song) || null, curBlock && (!listening || nivel >= 2) ? curBlock.name : null].filter(Boolean).join(' · ') : 'Elige una canción'}
      onBack={exit}
      actions={<>
        {m && m.hasChords && <button type="button" class="key-pill" onClick={() => setSheet('tono')} aria-label="Cambiar el tono">{fmt(m.key ? keyTok(m) : '') || 'Tono'}</button>}
        {boss && <IconBtn icon="radio" label={sharing ? 'Compartiendo en vivo' : 'Compartir en vivo con el grupo'} active={sharing} onClick={toggleShare} badge={sharing ? peersCount.value : null} />}
        <IconBtn icon="list" label="Canciones" onClick={() => setSheet('lista')} />
        <IconBtn icon="more" label="Más" onClick={() => setSheet('mas')} />
      </>}>
      {song && m ? (
        <div class="play-sheet" style={{ '--play-scale': scale }} onClick={onSheetClick} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
          onPointerDown={onPointerDown} onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerMove={cancelHold}>
          {song.author && <p class="play-author">{song.author}</p>}
          <SongSheet model={m} mode="chords" fmt={fmt} cur={marca} fade={false} scale={scale} chordMode={setting('playChords') || 'all'} />
          <div class="play-end">
            {nextItem ? <Btn kind="primary" size="lg" onClick={nextSong}>Sigue: {numTitle(nextItem)} <Icon name="next" /></Btn>
              : <p class="muted small">Fin del repertorio · <button type="button" class="linkish" onClick={() => setSheet('buscar')}>Agregar otra canción</button></p>}
          </div>
        </div>
      ) : (
        <Empty icon="music" title="Elige la primera canción" text="Búscala y se agrega a la lista de hoy. También puedes activar «Escuchar» y empezar a tocar: la app la reconoce.">
          <Btn kind="primary" icon="search" onClick={() => setSheet('buscar')}>Buscar canción</Btn>
        </Empty>
      )}
      <div class="play-dock">
        {sug.length > 0 && (
          <div class="suggest">
            <span>{sug.length > 1 ? '¿Cuál están tocando?' : '¿Están tocando esta?'}</span>
            {sug.map((x) => <Btn key={x.id} kind="dark" size="sm" onClick={() => esEsta(x.id)}>{numTitle(x)}</Btn>)}
            <IconBtn icon="close" size={18} label="Ninguna de estas" onClick={() => { for (const x of sug) noEs.current.add(x.id); setFoco({ ...focoRef.current, cand: [] }); }} />
          </div>
        )}
        <div class="play-dock-in">
          <IconBtn icon="back" label="Canción anterior" onClick={prevSong} disabled={idx <= 0} />
          <div class="play-scroll">
            <IconBtn icon={auto ? 'pause' : 'play'} label={auto ? 'Parar' : 'Bajar sola'} active={auto} onClick={() => { userTouch.current = 0; setAuto(!auto); }} disabled={listening} />
            <button type="button" class="spd" onClick={slower} disabled={timed ? tf <= -6 : speed <= 1} aria-label="Más lento"><Icon name="minus" size={16} /></button>
            <span class="spd-v" title={timed ? 'Con el tiempo marcado' : 'Velocidad'}>{listening ? 'oído' : timed ? '×' + factor.toFixed(2).replace(/0$/, '').replace('.', ',') : speed}</span>
            <button type="button" class="spd" onClick={faster} disabled={timed ? tf >= 6 : speed >= SPEEDS.length} aria-label="Más rápido"><Icon name="plus" size={16} /></button>
          </div>
          <IconBtn icon={listening ? 'mic' : 'micOff'} label={listening ? 'Dejar de escuchar' : 'Escuchar (la app sigue la canción)'} active={listening} onClick={() => setListening(!listening)} />
          <button type="button" class={'play-next' + (atEnd && nextItem ? ' glow' : '')} onClick={nextSong} disabled={!nextItem} aria-label="Canción siguiente">
            <small>{nextItem ? 'Sigue' : 'Fin'}</small>
            <b>{nextItem ? numTitle(nextItem) : '—'}</b>
            <Icon name="next" size={18} />
          </button>
        </div>
        {listening && <div class="play-ear"><span class={'dot ' + (st && nivel >= 2 && st.song ? 'ok' : 'wait')} />{statusTxt}{st && st.song && st.pos && nivel === 3 ? ' · seguridad ' + Math.max(5, Math.min(99, Math.round(100 * (st.cr || 0)))) + ' %' : ''}{src === 'mic' && <span class="meter"><i style={{ width: Math.max(0, Math.min(100, (mic.value.level + 90) * 1.4)) + '%' }} /></span>}
          {src === 'mic' && st && st.voz && st.oye ? <span class="ear-heard">«{st.oye}»</span> : null}
          {src === 'mic' && bajada.value.status !== 'ready' && !oidoListo() && <button type="button" class="linkish ear-voz" onClick={() => setSheet('mas')}>{bajada.value.status === 'loading' ? 'Descargando el oído de la letra…' : 'Que entienda también la letra →'}</button>}
        </div>}
      </div>

      <Sheet open={sheet === 'lista'} onClose={() => setSheet(null)} title={set.name}>
        <div class="list mb">
          {set.items.map((it, k) => {
            const so = songById.value.get(it.songId);
            return (
              <button type="button" class={'song-row' + (k === idx ? ' cur' : '')} onClick={() => { setSheet(null); choose(k); }}>
                <span class="sr-num">{songNum(so) || '·'}</span>
                <span class="sr-t"><b>{so ? displayTitle(so) : '¿?'}</b><small>{partName(it.part) || (k === idx ? 'Ahora' : k < idx ? 'Ya se cantó' : '')}</small></span>
              </button>
            );
          })}
        </div>
        <Btn kind="soft" icon="plus" onClick={() => setSheet('buscar')}>Agregar canción</Btn>
      </Sheet>
      <Sheet open={sheet === 'buscar'} onClose={() => setSheet(null)} title="Agregar canción" wide>
        <div class="search"><Icon name="search" /><input type="search" placeholder="Buscar canción o frase" value={q} onInput={(e) => setQ(e.currentTarget.value)} autofocus aria-label="Buscar" /></div>
        <div class="list">{(found || songs.value.filter((s) => !s.draft)).slice(0, 80).map((s) => <SongRow s={s} onClick={() => pickSong(s)} />)}</div>
      </Sheet>
      <Sheet open={sheet === 'tono'} onClose={() => setSheet(null)} title="Tono de esta canción">
        {m && <KeyControl model={m} shift={shift} onChange={changeShift} label="Tono" />}
        <p class="muted small mt">{sharing ? 'El grupo también ve los acordes en este tono.' : 'Se guarda para la próxima vez.'}</p>
      </Sheet>
      <Sheet open={sheet === 'qr'} onClose={() => setSheet(null)} title="Para que el grupo te siga">
        {live.value.room ? <ShareRoom room={live.value.room} /> : <Spinner />}
        <p class="muted small mt">{peersCount.value ? peersCount.value + ' conectados ahora' : 'Todavía no hay nadie conectado.'}</p>
      </Sheet>
      <Sheet open={sheet === 'mas'} onClose={() => setSheet(null)} title="Opciones">
        <Field label="Tamaño de la letra">
          <Stepper value={scale} min={0.7} max={1.8} step={0.1} onChange={(v) => setSetting('playScale', v)} format={(v) => Math.round(v * 100) + ' %'} label="tamaño" />
        </Field>
        <Field label="Acordes">
          <Seg value={setting('playChords') || 'all'} onChange={(v) => setSetting('playChords', v)} options={[{ v: 'all', label: 'Todos' }, { v: 'near', label: 'Solo los de ahora' }, { v: 'none', label: 'Solo letra' }]} label="Acordes" />
        </Field>
        <Switch checked={tapPage} onChange={(v) => setSetting('tapPage', v)} label="Tocar la pantalla para bajar o subir" hint="Abajo de la pantalla baja; arriba sube. Mantén presionado un renglón para decir «aquí estamos»." />
        <Switch checked={voice.value.on} onChange={(v) => voice.value = { ...voice.value, on: v }} label="Mandar con la voz" hint="Di «siguiente», «anterior», «baja», «sube», «pausa», «dale» u «otra vez»." />
        <Field label="La app escucha por">
          <Seg value={src} onChange={(v) => { setSrc(v); if (v === 'midi') enableMidi(); }} options={[{ v: 'mic', label: 'Micrófono', icon: 'mic' }, { v: 'midi', label: 'Teclado por cable', icon: 'usb' }]} label="Entrada" />
        </Field>
        <Switch checked={setting('liveAutoSwitch') !== false} onChange={(v) => setSetting('liveAutoSwitch', v)} label="Darse cuenta si tocan otra canción" hint="Apenas la letra lo confirma, pasa sola a la canción que cantan, esté o no en la lista. Si duda, no salta: te muestra las más probables para elegir." />
        {src === 'mic' && <VozCard />}
        {song && song.timing && <Switch checked={setting('playTimed') !== false} onChange={(v) => setSetting('playTimed', v)} label="Bajar con los acordes en el tiempo" hint="Esta canción tiene el tiempo marcado: la pantalla va al ritmo de esa grabación (− / + para más lento o más rápido)." />}
        {song && boss && <MenuItem icon="metronome" title="Marcar los acordes en el tiempo" hint="Con el video o una grabación del ensayo" onClick={() => { setSheet(null); go('/crear/tiempo/' + song.id); }} />}
        <MenuItem icon="wave" title={rec.current ? 'Terminar y guardar lo que oyó' : 'Guardar lo que oyó'} hint="Graba lo que escucha y lo que la app entendió, para mejorar el reconocimiento" onClick={toggleRec} />
        {boss && <MenuItem icon="list" title="Guardar este repertorio" hint="Para la próxima vez (y que el grupo lo vea)" onClick={() => { saveRep(); setSheet(null); }} />}
        {sharing && <MenuItem icon="qr" title="Enlace y QR para el grupo" onClick={() => setSheet('qr')} />}
        {song && <MenuItem icon="music" title="Ver como letra para todos" onClick={() => { setSheet(null); go('/cantar/' + song.id); }} />}
      </Sheet>
      {confirmUi}
    </Page>
  );
}
function keyTok(m) {
  const SH = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  return SH[m.key.pc] + (m.key.minor ? 'm' : '');
}
export { lineText };
