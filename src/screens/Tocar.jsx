/* Tocar: la canción con acordes para quien toca (compacta). Baja sola a la velocidad que elijas, o siguiendo lo
   que escucha el micrófono / el teclado por cable; pasa de canción al toque (botones, deslizando, pedal o teclado,
   y con la voz). Si se comparte en vivo, todos los celulares del grupo siguen la misma canción y el mismo renglón.
   La misa se puede tocar sin programarla: arriba van sus momentos y en cada uno se elige el canto ahí mismo. */
import { useEffect, useMemo, useRef, useState, useCallback } from 'preact/hooks';
import { go, back } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, MenuItem, Empty, Switch, Field, Stepper, Spinner } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import { songs, songById, modelOf, displayTitle, numTitle, songRef, setting, setSetting, settings, credits, notify, sections, saveSetlist, prefOf, setPref, findSet, isAdmin, load, save } from '../state/store.js';
import { live, eco, votos, olvidaVotos, peersCount, startLeading, leadState, leadSong, leadSet } from '../sync/room.js';
import { sesion, guardaSesion, otroEquipo, terminando } from '../state/sesion.js';
import { misaVacia, anotaUso, nombreMomento, cantosDe } from '../state/misa.js';
import { VivoStrip, useTerminar } from '../ui/VivoStrip.jsx';
import { mueve } from '../ui/Ordenable.jsx';
import { Momentos, EligeCanto, FilaElige, nombreDe } from './tocar/Misa.jsx';
import { ListaHoy } from './tocar/ListaHoy.jsx';
import { KeyControl } from './shared.jsx';
import { useSongSearch } from './Cantar.jsx';
import { ShareRoom } from './Vivo.jsx';
import { Oido, prepararVoz } from '../oido/oido.js';
import { oidoListo, bajada, bajarSolo, porBajar } from '../oido/descarga.js';
import { useVista } from '../ui/useVista.js';
import { ritmos, guardaRitmo } from '../oido/ritmo.js';
import { VozCard } from '../ui/VozCard.jsx';
import { midi, enableMidi, sounding, onMidi } from '../engine/midi.js';
import { mic } from '../engine/audio.js';
import { pianoOn, pianoOff } from '../engine/synth.js';
import { keepAwake, todayISO, uid } from '../lib/util.js';
import { lineText } from '../lib/song.js';
import { voiceCommands, voice } from '../engine/voice.js';
import { Recorder } from '../engine/recorder.js';
import { practiceSteps } from '../engine/steps.js';

const SPEEDS = [3, 4.5, 6, 8, 10.5, 13.5, 17, 22, 28, 36, 46];      // px por segundo (nivel 1 a 11)
/** lo que se manda al grupo cuando no se sabe el renglón: en qué renglones puede ir (los más probables primero) */
const firma = (f) => [f.nivel, f.nivel === 2 ? f.parte : '', f.nivel <= 2 ? (f.z || []).filter(([, p]) => p >= 0.15).map(([l]) => l).sort().join() : '', (f.cand || []).map((c) => c.id).join()].join('|');
const firstLineOf = (m, b) => { const bl = m.blocks[b]; return bl && bl.lines.length ? bl.lines[0] : null; };
const inicioDe = (m) => (m && m.order.length ? { block: m.order[0], line: firstLineOf(m, m.order[0]), oi: 0, seg: null, pass: 0 } : null);
const igualPos = (p, q) => !!p && p.block === q.block && p.line === q.line && p.seg === q.seg && p.oi === q.oi && (p.pass || 0) === (q.pass || 0);
const titulo = (id) => { const so = songById.value.get(id); return so ? displayTitle(so) : ''; };

/* ---------- la lista que se toca ---------- */
const conU = (items) => items.map((it) => ({ ...it, u: it.u || uid(5) }));       // u: marca propia de cada lugar (para no perderse al reordenar)
const GUARDA = 3 * 3600e3;
function listaDe(setId) {
  const s = findSet(setId);
  if (s) return { ...s, items: conU(s.items.filter((it) => it.songId || s.kind === 'misa')) };
  if (setId.startsWith('c-')) return { id: null, name: 'Tocar', kind: 'ensayo', items: conU([{ songId: setId.slice(2) }]) };
  if (setId === 'misa') { const m = misaVacia(); return { ...m, items: conU(m.items) }; }
  return { id: null, name: 'Reunión', kind: 'reunion', items: [] };
}
/** con qué empieza: lo que estaba en vivo (o lo que se estaba tocando hace un rato), o la lista */
function arranque(setId, compartiendo) {
  const s = compartiendo ? sesion.value : load('tocando', null);
  if (s && s.setId === setId && s.set && Date.now() - (s.ts || 0) < GUARDA && (compartiendo || !findSet(setId))) return { set: { ...s.set, items: conU(s.set.items) }, idx: s.idx || 0, shifts: s.shifts || {}, vuelve: true };
  const set = listaDe(setId);
  return { set, idx: 0, shifts: Object.fromEntries(set.items.filter((it) => it.shift).map((it) => [it.songId, it.shift])) };
}

/** setId: id de un repertorio, 'misa' o 'libre' (se elige en el momento), o 'c-<id de canción>' (una sola). share: en vivo con el grupo */
export function Tocar({ setId, share }) {
  const boss = isAdmin.value, sharing = !!share && boss;
  const [ini] = useState(() => arranque(setId, sharing));
  const [set, setSet] = useState(ini.set);
  const [idx, setIdx] = useState(Math.min(ini.idx, Math.max(0, ini.set.items.length - 1)));
  const [shiftMap, setShiftMap] = useState(ini.shifts);
  const misa = set.kind === 'misa';
  const item = set.items[idx] || null;
  const song = item && item.songId ? songById.value.get(item.songId) : null;
  const m = song ? modelOf(song) : null;
  const shiftDe = (id) => (shiftMap[id] != null ? shiftMap[id] : prefOf(id).shift || 0);
  const shift = song ? shiftDe(song.id) : 0;
  const lugar = item ? item.u + '|' + (item.songId || '') : '';           // cambia al pasar de canción, no al reordenar la lista
  // lo último, para lo que corre fuera del dibujo (el oído, los avisos del grupo)
  const ref = useRef(null); ref.current = { set, idx, song, m, shift, sharing };
  const cambia = (items, k) => { const r = ref.current, ns = items === r.set.items ? r.set : { ...r.set, items }, nk = k == null ? r.idx : Math.max(0, Math.min(items.length - 1, k)); ref.current = { ...r, set: ns, idx: nk }; if (ns !== r.set) setSet(ns); setIdx(nk); };
  const [pos, setPos] = useState(null);                 // {block, line, seg, oi, pass, v, n}
  // cuánto se sabe de dónde van: 3 el renglón · 2 la parte · 1 solo la canción (no se señala nada) · 0 quizás es otra canción
  const [foco, setFoco0] = useState({ nivel: 1, parte: null, z: null, cand: null });
  const focoRef = useRef(foco);
  const setFoco = (f) => { if (firma(f) === firma(focoRef.current)) return false; focoRef.current = f; setFoco0(f); return true; };
  const [auto, setAuto] = useState(false);              // bajar sola
  const [speed, setSpeed] = useState(5);
  const [listening, setListening] = useState(false);
  const [src, setSrc] = useState(midi.value.status === 'on' ? 'midi' : 'mic');
  const [heard, setHeard] = useState(null);
  const [sheet, setSheet] = useState(null);             // 'lista' | 'tono' | 'mas' | 'qr' | 'agregar' | 'cambiar' | 'salir'
  const [q, setQ] = useState('');
  const [atEnd, setAtEnd] = useState(false);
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

  const [terminar, terminarUi] = useTerminar(() => go('/tocar/' + setId, { replace: true }));

  /* ---------- canción nueva: arriba, velocidad guardada ---------- */
  const vuelve = useRef(ini.vuelve);
  useEffect(() => {
    setAtEnd(false); setAuto(false);
    elapsed.current = 0; noEs.current.clear(); userTouch.current = 0;
    const antes = vuelve.current && eco.value && eco.value.state; vuelve.current = false;
    if (!song) { window.scrollTo({ top: 0 }); if (sharingRef.current) leadState(delLugar(), true); return; }        // (el grupo sigue viendo la anterior hasta que elija)
    setSpeed(prefOf(song.id).vel || setting('playSpeed') || 5); setTf(prefOf(song.id).tf || 0);
    if (antes && antes.songId === song.id && antes.line != null) {                                               // volvió a su en vivo: queda donde estaba
      setPos({ block: antes.block, line: antes.line, seg: null, oi: antes.oi || 0, pass: antes.ps || 0 }); setFoco({ nivel: 1, parte: null, z: null, cand: null });
      setTimeout(() => { const el = document.querySelector('.play-sheet .ln[data-i="' + antes.line + '"]'); if (el) window.scrollTo({ top: Math.max(0, window.scrollY + el.getBoundingClientRect().top - window.innerHeight * 0.28) }); }, 60);
      return;
    }
    window.scrollTo({ top: 0 });
    setPos(inicioDe(m)); setFoco({ nivel: listening ? 3 : 1, parte: null, z: null, cand: null });
    if (sharingRef.current) sendSong();
  }, [lugar]);

  /* ---------- compartir en vivo ---------- */
  const sharingRef = useRef(sharing);
  sharingRef.current = sharing;
  // al grupo le llegan solo los lugares que ya tienen canción
  const paraGrupo = () => { const { set: s } = ref.current; return { ...s, items: s.items.map((it, k) => ({ ...it, part: s.kind === 'misa' ? nombreDe(s.items, k) : nombreMomento(it.part), title: titulo(it.songId), shift: it.songId ? shiftDe(it.songId) : 0 })).filter((it) => it.songId) }; };
  const delLugar = () => { const { set: s, idx: k } = ref.current; return { idx: s.items.slice(0, k).filter((it) => it.songId).length, mom: s.kind === 'misa' ? nombreDe(s.items, k) : null }; };
  const sendSong = () => {
    const { song: s, m: mo, shift: sh } = ref.current;
    if (!s) { leadState(delLugar(), true); return; }
    leadSong(s);
    const f = inicioDe(mo);
    leadState({ songId: s.id, shift: sh, block: f ? f.block : null, line: f ? f.line : null, oi: 0, ps: 0, seg: null, ...delLugar(), ...focoMsg() }, true);
  };
  useEffect(() => {
    if (!sharing) return;
    let alive = true;
    (async () => {
      if (terminando()) await terminando();
      const sigue = !!(eco.value && eco.value.state && eco.value.state.songId && song && eco.value.state.songId === song.id);
      await startLeading({ name: (credits.value.contact && credits.value.contact.name) || setting('name') || '', mode: set.kind || 'reunion', otro: () => { otroEquipo(); go('/tocar/' + setId, { replace: true }); } });
      if (!alive) return;
      leadSet(paraGrupo());
      leadState({ live: true, mode: set.kind || 'reunion' }, true);
      if (!sigue) sendSong();
    })().catch(() => notify('No se pudo conectar para compartir en vivo', { kind: 'bad' }));
    return () => { alive = false; };
  }, [sharing]);
  useEffect(() => { if (sharing && song) leadState({ shift }, true); }, [shift]);
  // la lista de hoy: para el grupo, y anotada en el celular por si se cierra la app
  useEffect(() => { if (sharing) { leadSet(paraGrupo()); leadState(delLugar()); } }, [set, sharing]);
  useEffect(() => {
    const o = { setId, set, idx, shifts: shiftMap };
    if (sharing) guardaSesion(o); else if (!set.id && !setId.startsWith('c-')) save('tocando', { ...o, ts: Date.now() });
  }, [sharing, set, idx, shiftMap]);
  useEffect(() => { keepAwake.want = true; keepAwake(true); return () => { keepAwake.want = false; keepAwake(false); }; }, []);

  function focoMsg() { const f = focoRef.current; return { niv: f.nivel, pt: f.nivel === 2 ? f.parte : null, z: f.nivel <= 2 && f.z ? f.z.slice(0, 6) : null, cand: f.cand && f.cand.length ? f.cand.map((c) => c.id) : null }; }
  const sendPos = useCallback((p) => { if (sharingRef.current && p) leadState({ block: p.block, line: p.line, seg: p.seg != null ? p.seg : null, oi: p.oi != null ? p.oi : null, ps: p.pass || 0, pv: p.v || 0, pn: p.n || 1, ...focoMsg() }); }, []);

  // «¿Cambiaron de canción?»: si dos del grupo eligen la misma, cambia para todos (y se puede deshacer). Con uno solo, el oído la toma como pista
  const noVoto = useRef(null);
  useEffect(() => {
    if (!sharing) return;
    const c = {}; for (const v of votos.value) if ((!song || v.s !== song.id) && songById.value.has(v.s)) c[v.s] = (c[v.s] || 0) + 1;
    if (trk.current) trk.current.setVotos(c);
    const g = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    if (!g || g[1] < 2 || noVoto.current === g[0]) return;
    const a = { items: set.items, idx }, so = songById.value.get(g[0]);
    olvidaVotos(); desde.current = { id: so.id, pos: { oye: true } }; ponlaDonde(so.id);
    notify('Cambió a «' + numTitle(so) + '»: la eligieron ' + g[1] + ' del grupo', { ms: 9000, action: { label: 'Deshacer', run: () => { noVoto.current = so.id; cambia(a.items, a.idx); } } });
  }, [votos.value, sharing, song && song.id]);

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
        const np = { block: s2.block, line: s2.line, seg: s2.seg, oi: s2.oi, pass: s2.pass, v: s2.v, n: s2.n };
        setFoco({ nivel: 3, parte: s2.block, z: null, cand: null }); setPos(np); sendPos(np);
        const ln = document.querySelector('.play-sheet .ln[data-i="' + s2.line + '"]');
        if (ln && Date.now() - userTouch.current > 2500) { const r = ln.getBoundingClientRect(), vh = window.innerHeight; if (r.top < vh * 0.14 || r.top > vh * 0.4) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - vh * 0.24), behavior: 'smooth' }); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [auto, listening, timed, factor, lugar]);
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
  // en la misa se saltan los momentos que hoy no van (siguen ahí, por si acaso)
  const vecino = (dir) => { const { set: s, idx: i } = ref.current; let k = i + dir; while (s.items[k] && s.items[k].no && !s.items[k].songId) k += dir; return s.items[k] ? k : -1; };
  const choose = (k) => { if (k < 0 || k >= ref.current.set.items.length) return; cambia(ref.current.set.items, k); };
  const nextSong = () => choose(vecino(1));
  const prevSong = () => choose(vecino(-1));
  const page = (dir) => {
    if (listening) userTouch.current = Date.now() + 5000;                 // la movió a propósito: que el oído no la devuelva enseguida
    const doc = document.documentElement;
    const atBottom = window.innerHeight + window.scrollY >= doc.scrollHeight - 6;
    if (dir > 0 && atBottom) { nextSong(); return; }
    if (dir < 0 && window.scrollY <= 2) { prevSong(); return; }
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
    const np = { block: b, line: li, oi, seg: null, pass: 0, v: 0, n: 1 };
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
  // «¿Qué están tocando?»: la elige de un toque, y sigue en la parte por donde van
  const noEs = useRef(new Set()), desde = useRef(null);
  const esEsta = (id) => { const so = songById.value.get(id); if (!so || (song && song.id === id)) return; desde.current = { id, pos: { oye: true } }; ponlaDonde(id); };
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
    let alive = true, lastSong = song && song.id, ult = null;
    const apply = (r) => {
      if (!alive || !r) return;
      if (r.error) { notify('El oído: ' + r.error, { kind: 'bad' }); return; }
      if (r.mic === false) { setHeard((h) => ({ ...(h || {}), status: 'sinmic', oye: '' })); if (setFoco({ nivel: 1, parte: null, z: null, cand: null }) && sharingRef.current) leadState(focoMsg(), true); if (rec.current) rec.current.mark('se perdió el micrófono'); return; }
      if (r.mic === true) { notify('Volvió el micrófono: sigo escuchando', { kind: 'ok' }); if (rec.current) rec.current.sigue(); return; }
      setHeard(r);
      if (rec.current) rec.current.log(r);
      if (window.__oido) window.__oido.push(r);                    // para las pruebas (test/oido/e2e_real.py)
      if (r.song && r.song.id !== lastSong) {                       // pasaron a otra de la lista (o la reconoció)
        lastSong = r.song.id; const L = ref.current, act = L.set.items[L.idx];
        if (!act || act.songId !== r.song.id) {
          const estaba = L.set.items.some((it) => it.songId === r.song.id), so = songById.value.get(r.song.id); ponlaDonde(r.song.id);
          if (!estaba && so) notify('Pasé a «' + numTitle(so) + '»: es la que oigo', { kind: 'ok' });
          return;
        }
      }
      const suya = ref.current.song && r.song && r.song.id === ref.current.song.id;      // (eligiendo el canto que sigue, el grupo todavía ve el anterior)
      const nf = setFoco({ nivel: r.nivel, parte: r.parte, z: r.z, cand: r.cand });
      if (r.pos && nf) sendPos(r.pos);
      if (r.pos && r.status !== 'searching') {
        const np = { block: r.pos.block, line: r.pos.line, seg: r.pos.seg, oi: r.pos.oi, pass: r.pos.pass, v: r.pos.v, n: r.pos.n };
        if (!igualPos(ult, np)) { ult = np; sendPos(np); if (suya) setPos(np); }
      }
    };
    const t = new Oido({ songs: lib, setlist: cerca()[0], medleys, shifts: Object.fromEntries(lib.map((s) => [s.id, shiftDe(s.id)]).filter((x) => x[1])), durs: ritmos(), otras: setting('liveAutoSwitch') !== false }, apply);
    if (song) t.setCurrent(song.id, shift, fromScreen(), true);
    t.setSetlist(...cerca());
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
  // lo que puede sonar: la lista de hoy; en la misa, además, los cantos de este momento y del que sigue (los puestos, o los que van ahí)
  function cerca() {
    const { set: s, idx: i } = ref.current, L = s.items.map((it) => it.songId).filter(Boolean); if (s.kind !== 'misa') return [L];
    const S = []; let n = 0; for (let k = s.items[i] && s.items[i].songId ? i + 1 : i; k < s.items.length && n < 2; k++) { const it = s.items[k]; if (it.no && !it.songId) continue; n++; if (it.songId) S.push(it.songId); else S.push(...cantosDe(it.part).slice(0, 8).map((x) => x.id)); }
    return [[...new Set([...L, ...S])], S];
  }
  useEffect(() => { if (trk.current) trk.current.setSetlist(...cerca()); }, [set.items, idx]);
  useEffect(() => onMidi((e) => { if (setting('appSound') && listening && src === 'midi') { if (e.type === 'on') pianoOn(e.note, e.vel); if (e.type === 'off') pianoOff(e.note); } }), [listening, src]);
  // mientras escucha, la pantalla sigue a lo que suena, moviéndose lo menos posible (vista.js): si sabe el renglón, lo sigue; si
  // solo sabe la parte o la canción, deja a la vista la zona más probable sin señalar nada
  const nivel = foco.nivel, parte = foco.parte;
  const ve = useMemo(() => ({ nivel, line: pos && pos.line, lines: nivel === 2 && m && m.blocks[parte] ? m.blocks[parte].lines : null, z: foco.z }), [foco, pos, m]);
  useVista('.play-sheet', ve, listening && !sheet && !!m, lugar + '|' + scale, () => {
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

  /* ---------- la lista de hoy ---------- */
  // los cambios hechos a mano quedan en el repertorio (lo que agregó solo el oído, no)
  const guarda = () => { const { set: s } = ref.current; if (s.id && boss) saveSetlist({ ...s, items: s.items.filter((it) => !it.auto).map(({ u, auto, ...it }) => it) }); };
  /** pone una canción donde le toca: si ya está en la lista, va ahí; en la misa, en su momento; si no, después de la de ahora */
  function ponlaDonde(id, aMano) {
    const { set: s, idx: i } = ref.current, I = s.items, act = I[i]; if (act && act.songId === id) return;
    let k = I.findIndex((x, j) => j > i && x.songId === id); if (k < 0) k = I.findIndex((x) => x.songId === id);
    if (k >= 0) { cambia(I, k); return; }
    const so = songById.value.get(id), pone = { songId: id, shift: prefOf(id).shift || 0, ...(aMano ? null : { auto: true }) };
    if (s.kind === 'misa') { k = act && !act.songId ? i : I.findIndex((x, j) => j > i && !x.songId && so && (so.mass || []).includes(x.part)); if (k >= 0) { cambia(I.map((x, j) => (j === k ? { ...x, ...pone } : x)), k); return; } }
    const J = I.slice(); k = Math.min(I.length, i + 1); J.splice(k, 0, { u: uid(5), ...pone, ...(act && act.part ? { part: act.part } : null) }); cambia(J, k);
  }
  /** el canto de este momento, elegido a mano */
  const elige = (so) => {
    const { set: s, idx: i } = ref.current; setSheet(null); setQ(''); if (!s.items[i]) { ponlaDonde(so.id, true); guarda(); return; }
    if (s.items[i].part) anotaUso(s.items[i].part, so.id);
    cambia(s.items.map((x, j) => (j === i ? { ...x, songId: so.id, shift: prefOf(so.id).shift || 0, auto: undefined } : x)), i); guarda();
  };
  /** agrega otra: ya (después de esta, y pasa a ella) o para después (al final; en la misa, en este mismo momento), sin moverse de la que suena */
  const agrega = (so, ya) => {
    const { set: s, idx: i } = ref.current, act = s.items[i]; setSheet(null); setQ('');
    if (!act || (misa && !act.songId)) { elige(so); return; }
    const u = uid(5), k = misa || ya ? i + 1 : s.items.length, J = s.items.slice(); J.splice(k, 0, { u, songId: so.id, shift: prefOf(so.id).shift || 0, ...(misa ? { part: act.part } : null) });
    if (misa && act.part) anotaUso(act.part, so.id);
    cambia(J, ya ? k : i); guarda();
    if (!ya) notify('«' + numTitle(so) + '» va ' + (k === i + 1 ? 'después de esta' : 'al final'), { kind: 'ok', ms: 5000, action: { label: 'Tocarla ya', run: () => choose(ref.current.set.items.findIndex((x) => x.u === u)) } });
  };
  const quita = (k) => {
    const { set: s, idx: i } = ref.current, I = s.items, it = I[k], solo = misa && it.part && it.songId && I.filter((x) => x.part === it.part).length === 1;
    const J = solo ? I.map((x, j) => (j === k ? { ...x, songId: null, shift: 0, auto: undefined } : x)) : I.filter((_, j) => j !== k);         // en la misa el momento queda, sin canto
    cambia(J, k < i && !solo ? i - 1 : i); guarda();
    notify(it.songId ? 'Quitaste «' + titulo(it.songId) + '»' : 'Quitaste ' + nombreDe(I, k), { ms: 7000, action: { label: 'Deshacer', run: () => { cambia(I, i); guarda(); } } });
  };
  const ordena = (de, a) => { const { set: s, idx: i } = ref.current, u = s.items[i] && s.items[i].u, J = mueve(s.items, de, a); cambia(J, J.findIndex((x) => x.u === u)); guarda(); };
  const pickSong = (s) => { setSheet(null); setQ(''); ponlaDonde(s.id, true); guarda(); };
  const changeShift = (v) => { setShiftMap((mp) => ({ ...mp, [song.id]: v })); setPref(song.id, 'shift', v); if (set.id) { cambia(set.items.map((x, j) => (j === idx ? { ...x, shift: v } : x)), idx); guarda(); } };
  const changeSpeed = (v) => { setSpeed(v); if (song) setPref(song.id, 'vel', v); setSetting('playSpeed', v); };
  const slower = () => (timed ? (setTf(Math.max(-6, tf - 1)), song && setPref(song.id, 'tf', Math.max(-6, tf - 1))) : changeSpeed(Math.max(1, speed - 1)));
  const faster = () => (timed ? (setTf(Math.min(6, tf + 1)), song && setPref(song.id, 'tf', Math.min(6, tf + 1))) : changeSpeed(Math.min(SPEEDS.length, speed + 1)));
  const comparte = () => { setSheet('qr'); go('/vivo/dirigir/' + setId, { replace: true }); };
  const sale = () => { setListening(false); if (!sharing) save('tocando', null); back(setId.startsWith('c-') ? '/cantar/' + setId.slice(2) : '/vivo'); };
  const exit = () => { if (sharing) setSheet('salir'); else sale(); };
  const saveRep = () => { const id = saveSetlist({ ...set, id: set.id || undefined, items: set.items.map(({ u, auto, ...it }) => it), name: set.id ? set.name : (misa ? 'Misa ' : 'Repertorio ') + todayISO(), date: set.date || todayISO() }); setSet({ ...set, id }); notify('Repertorio guardado', { kind: 'ok' }); };
  const toggleRec = () => {
    if (rec.current) { rec.current.finish(song ? displayTitle(song) : 'en-vivo'); rec.current = null; notify('Listo: se descargó lo que oyó (archivo .zip)', { kind: 'ok' }); }
    else { if (!listening || src !== 'mic') { setSrc('mic'); setListening(true); } rec.current = new Recorder({ song: song && song.id, setlist: set.items.map((it) => it.songId).filter(Boolean), voz: { descargada: oidoListo(), activada: setting('vozOido') !== false, estado: bajada.value.status, error: bajada.value.error || null } }); notify('Grabando lo que oye… vuelve a tocar «Guardar lo que oyó» para terminar'); }
    setSheet(null);
  };

  const kSig = vecino(1), itSig = kSig >= 0 ? set.items[kSig] : null, soSig = itSig && itSig.songId ? songById.value.get(itSig.songId) : null;
  const nomSig = itSig ? (misa ? nombreDe(set.items, kSig) : '') : '', queSig = soSig ? numTitle(soSig) : itSig ? 'elegir canto' : '—';
  const nomAqui = misa && item ? nombreDe(set.items, idx) : '', usados = new Set(set.items.slice(0, idx).map((it) => it.songId).filter(Boolean));
  const curBlock = m && pos && m.blocks[pos.block];
  const st = heard;
  const sug = listening ? (foco.cand || []).filter((c) => !noEs.current.has(c.id)).map((c) => songById.value.get(c.id)).filter(Boolean).slice(0, 3) : [];
  const marca = !pos || !(listening || sharing || (auto && timed)) ? null : nivel >= 3 ? { block: pos.block, line: pos.line, seg: pos.seg, v: pos.v, n: pos.n } : nivel === 2 ? { block: parte } : null;
  const statusTxt = st && st.status === 'sinmic' ? 'No me llega sonido (¿una llamada u otra app?). Vuelvo a abrir el micrófono…' : !st ? (bajada.value.prep ? 'Preparando el oído…' : 'Escuchando…')
    : st.status === 'searching' ? 'Buscando la canción…' : st.status === 'waiting' ? 'Espera (silencio)' : st.status === 'end' ? 'Terminó'
    : nivel === 0 ? 'Creo que cambiaron de canción…' : nivel === 1 ? (st.voz || src === 'midi' ? 'En esta canción; busco por dónde van' : 'Solo oigo acordes: no sé por dónde van') : nivel === 2 ? 'En esta parte' : st.src === 'letra' ? 'Siguiendo la letra y los acordes' : 'Siguiendo los acordes';
  return (
    <Page env="vivo" class={'play' + (sharing ? ' is-live' : '') + (misa ? ' de-misa' : '')} title={song ? numTitle(song) : misa ? nomAqui || 'Misa' : set.name}
      sub={song ? [nomAqui || songRef(song) || null, curBlock && (!listening || nivel >= 2) ? curBlock.name : null].filter(Boolean).join(' · ') : misa ? (set.hint ? 'Hoy ' + set.hint.replace(/^.*?: /, '') : 'Elige el canto') : 'Elige una canción'}
      onBack={exit} strip={sharing ? <VivoStrip aqui onQR={() => setSheet('qr')} onFin={() => go('/tocar/' + setId, { replace: true })} /> : undefined}
      headerExtra={misa && <Momentos items={set.items} idx={idx} onGo={(k) => (k === idx ? song && setSheet('cambiar') : choose(k))} onMas={() => setSheet('agregar')} />}
      actions={<>
        {m && m.hasChords && <button type="button" class="key-pill" onClick={() => setSheet('tono')} aria-label="Cambiar el tono">{fmt(m.key ? keyTok(m) : '') || 'Tono'}</button>}
        {boss && !sharing && <IconBtn icon="radio" label="Compartir en vivo con el grupo" onClick={comparte} />}
        <IconBtn icon="list" label="Canciones de hoy: ordenar o quitar" onClick={() => setSheet('lista')} />
        <IconBtn icon="more" label="Más" onClick={() => setSheet('mas')} />
      </>}>
      {song && m ? (
        <div class="play-sheet" style={{ '--play-scale': scale }} onClick={onSheetClick} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
          onPointerDown={onPointerDown} onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerMove={cancelHold}>
          {song.author && <p class="play-author">{song.author}</p>}
          <SongSheet model={m} mode="chords" fmt={fmt} cur={marca} fade={false} scale={scale} chordMode={setting('playChords') || 'all'} />
          <div class="play-end">
            {itSig ? <Btn kind="primary" size="lg" onClick={nextSong}>{misa ? nomSig + ': ' + queSig : 'Sigue: ' + queSig} <Icon name="next" /></Btn>
              : <p class="muted small">{misa ? 'Fin de la misa' : 'Fin de la lista'} · <button type="button" class="linkish" onClick={() => setSheet('agregar')}>Agregar otra canción</button></p>}
            {misa && itSig && <button type="button" class="linkish small" onClick={() => setSheet('agregar')}>Otro canto para {nomAqui}</button>}
          </div>
        </div>
      ) : misa && item ? (
        <EligeCanto part={item.part} misa={set.misa} usados={usados} onPick={elige} onNada={itSig ? nextSong : null} nada={'Sin canto: pasar a ' + nomSig} />
      ) : (
        <Empty icon="music" title="Elige la primera canción" text="Búscala y se agrega a la lista de hoy. También puedes activar el micrófono y empezar a tocar: la app la reconoce.">
          <Btn kind="primary" icon="search" onClick={() => setSheet('agregar')}>Buscar canción</Btn>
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
          <IconBtn icon="back" label="Canción anterior" onClick={prevSong} disabled={vecino(-1) < 0} />
          <div class="play-scroll">
            <IconBtn icon={auto ? 'pause' : 'play'} label={auto ? 'Parar' : 'Bajar sola'} active={auto} onClick={() => { userTouch.current = 0; setAuto(!auto); }} disabled={listening || !song} />
            <button type="button" class="spd" onClick={slower} disabled={!song || (timed ? tf <= -6 : speed <= 1)} aria-label="Más lento"><Icon name="minus" size={16} /></button>
            <span class="spd-v" title={timed ? 'Con el tiempo marcado' : 'Velocidad'}>{listening ? 'oído' : timed ? '×' + factor.toFixed(2).replace(/0$/, '').replace('.', ',') : speed}</span>
            <button type="button" class="spd" onClick={faster} disabled={!song || (timed ? tf >= 6 : speed >= SPEEDS.length)} aria-label="Más rápido"><Icon name="plus" size={16} /></button>
          </div>
          <IconBtn icon={listening ? 'mic' : 'micOff'} label={listening ? 'Dejar de escuchar' : 'Escuchar (la app sigue la canción)'} active={listening} onClick={() => setListening(!listening)} />
          <button type="button" class={'play-next' + (atEnd && itSig ? ' glow' : '')} onClick={nextSong} disabled={!itSig} aria-label="Canción siguiente">
            <small>{itSig ? nomSig || 'Sigue' : 'Fin'}</small>
            <b>{queSig}</b>
            <Icon name="next" size={18} />
          </button>
        </div>
        {listening && <div class="play-ear"><span class={'dot ' + (st && nivel >= 2 && st.song ? 'ok' : 'wait')} />{statusTxt}{st && st.song && st.pos && nivel === 3 ? ' · seguridad ' + Math.max(5, Math.min(99, Math.round(100 * (st.cr || 0)))) + ' %' : ''}{src === 'mic' && <span class="meter"><i style={{ width: Math.max(0, Math.min(100, (mic.value.level + 90) * 1.4)) + '%' }} /></span>}
          {src === 'mic' && st && st.voz && st.oye ? <span class="ear-heard">«{st.oye}»</span> : null}
          {src === 'mic' && setting('vozOido') !== false && porBajar() && <button type="button" class="linkish ear-voz" onClick={() => setSheet('mas')}>{porBajar() === 'mejor' ? (bajada.value.nuevo && bajada.value.nuevo.status === 'loading' ? 'Actualizando el oído de la letra…' : 'Hay un oído mejor: actualizar →') : bajada.value.status === 'loading' ? 'Descargando el oído de la letra…' : 'Que entienda también la letra →'}</button>}
        </div>}
      </div>

      <ListaHoy open={sheet === 'lista'} onClose={() => setSheet(null)} set={set} idx={idx} guardada={!!set.id && boss} onGo={(k) => { setSheet(null); choose(k); }} onMove={ordena} onQuita={quita} onMas={() => setSheet('agregar')} />
      <Sheet open={sheet === 'cambiar'} onClose={() => setSheet(null)} title={'Cambiar el canto de ' + nomAqui} wide>
        {item && <EligeCanto part={item.part} misa={set.misa} usados={usados} actual={item.songId} onPick={elige} onNada={() => { setSheet(null); quita(idx); }} nada="Quitar el canto de este momento" />}
      </Sheet>
      <Sheet open={sheet === 'agregar'} onClose={() => { setSheet(null); setQ(''); }} title={misa ? 'Otro canto para ' + (nomAqui || 'la misa') : song ? 'Agregar canción' : 'Elegir canción'} wide>
        {misa ? <EligeCanto part={item && item.part} misa={set.misa} usados={usados} actual={item && item.songId} onPick={(s) => agrega(s, true)} onDespues={song ? (s) => agrega(s, false) : null} /> : <>
          <div class="search"><Icon name="search" /><input type="search" placeholder="Buscar canción o frase" value={q} onInput={(e) => setQ(e.currentTarget.value)} autofocus aria-label="Buscar" /></div>
          {song && <p class="muted small mb">Tócala para pasar a ella ya. Con <b>+</b> la dejas al final, para después.</p>}
          <div class="list">{(found || songs.value.filter((s) => !s.draft)).slice(0, 80).map((s) => <FilaElige s={s} key={s.id} onPick={pickSong} onDespues={song ? (x) => agrega(x, false) : null} />)}</div>
        </>}
      </Sheet>
      <Sheet open={sheet === 'salir'} onClose={() => setSheet(null)} title="Sigues en vivo">
        <p class="muted">¿Qué hago con el en vivo?</p>
        <div class="col gap mt">
          <Btn kind="primary" icon="radio" block onClick={() => { setSheet(null); sale(); }}>Salir y seguir en vivo</Btn>
          <Btn kind="danger" icon="close" block onClick={async () => { setSheet(null); if (await terminar()) sale(); }}>Terminar el en vivo</Btn>
        </div>
        <p class="muted small mt">Si sales sin terminar, el grupo sigue viendo la canción de ahora, y arriba te queda una franja roja para volver o terminar cuando quieras.</p>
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
        {boss && <MenuItem icon="list" title={misa ? 'Guardar esta misa como repertorio' : 'Guardar este repertorio'} hint="Para la próxima vez (y que el grupo lo vea)" onClick={() => { saveRep(); setSheet(null); }} />}
        {sharing && <MenuItem icon="qr" title="Enlace y QR para el grupo" onClick={() => setSheet('qr')} />}
        {sharing && <MenuItem icon="close" danger title="Terminar el en vivo" hint="El grupo deja de seguirte" onClick={() => { setSheet(null); terminar(); }} />}
        {song && <MenuItem icon="music" title="Ver como letra para todos" onClick={() => { setSheet(null); go('/cantar/' + song.id); }} />}
      </Sheet>
      {terminarUi}
    </Page>
  );
}
function keyTok(m) {
  const SH = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  return SH[m.key.pc] + (m.key.minor ? 'm' : '');
}
export { lineText };
