/* Practicar una canción con tu instrumento (o con la voz). Modos: Ver (a tu ritmo), Esperar (la canción espera a que suene bien),
   Seguir (tocas o cantas normal y la app te sigue) y Al ritmo (con metrónomo; si quieres, te escucha y cuenta cuántos entraron a tiempo).
   Cómo oye cada uno: por cable, sabe qué teclas son; por el micrófono, los acordes (piano, guitarra) con el oído de acordes, y el bajo y
   la voz con el que mide UNA nota a la vez (tono.js). Seguir usa el mismo oído que En vivo: acordes y, si está descargado, la letra. */
import { useEffect, useMemo, useRef, useState, useCallback } from 'preact/hooks';
import { youtubePlayer, audioPlayer } from '../../lib/media.js';
import { exerciseById } from '../../state/library.js';
import { Icon } from '../../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Sheet, Chip, Empty, Switch, Stepper, Field } from '../../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../../ui/SongSheet.jsx';
import { InstrumentVisual, ChordBig, soundingTok } from '../../ui/InstrumentDock.jsx';
import { Mastil, VozTraza } from '../../ui/UnaNota.jsx';
import { VozCard } from '../../ui/VozCard.jsx';
import { songById, modelOf, displayTitle, numTitle, setting, setSetting, settings, progressOf, updateProgress, prefOf, setPref } from '../../state/store.js';
import { InstrumentPicker, NotationPicker, KeyControl, INSTR_LIST } from '../shared.jsx';
import { practiceSteps, stepAtLine, stepAtPos } from '../../engine/steps.js';
import { lineaBajo, lineaVoz, LINEAS, PARTES_VOZ } from '../../engine/linea.js';
import { midi, onMidi, sounding, pressed as pressedNotes } from '../../engine/midi.js';
import { mic, listen, listenTono, makeHearer } from '../../engine/audio.js';
import { pianoOn, pianoOff, click, clicSeco, guia, pluck, strum, pianoChord, audioCtx } from '../../engine/synth.js';
import { targetOf, judgeNotes } from '../../engine/judge.js';
import { metronomo } from '../../engine/metronomo.js';
import { Oido, prepararVoz } from '../../oido/oido.js';
import { oidoListo, bajada, bajarSolo } from '../../oido/descarga.js';
import { ritmos } from '../../oido/ritmo.js';
import { suggestCapo, closeVoicing, rootVoicing, chordOf, mod12, noteName } from '../../lib/music.js';
import { guitarShape } from '../../lib/voicings.js';
import { keepAwake } from '../../lib/util.js';
import { PianoRoll } from '../../ui/PianoRoll.jsx';

const LEVELS = [
  { v: 0, label: 'Ver todo', short: '1', cm: 'all', hint: 'Todos los acordes a la vista.' },
  { v: 1, label: 'Lo que viene', short: '2', cm: 'near', hint: 'Solo se ven claros los del renglón que tocas.' },
  { v: 2, label: 'Pistas', short: '3', cm: 'dots', hint: 'Solo un puntito donde cambia el acorde.' },
  { v: 3, label: 'De memoria', short: '4', cm: 'none', hint: 'Sin acordes: te los muestra solo si te equivocas.' },
];
/** para la voz, lo que se va tapando es la LETRA */
const LETRA = [
  { v: 0, label: 'Ver todo', short: '1', hint: 'La letra completa.' },
  { v: 1, label: 'Con huecos', short: '2', hint: 'Faltan palabras: complétalas cantando.' },
  { v: 2, label: 'Primera palabra', short: '3', hint: 'Solo cómo empieza cada renglón.' },
  { v: 3, label: 'De memoria', short: '4', hint: 'Todo tapado. En «Seguir», cada renglón aparece cuando ya lo cantaste. Si te trabas, tócalo y se destapa.' },
];
const notas = () => (setting('notation') === 'num' ? 'num' : setting('notation') === 'en' || setting('notation') === 'deg' ? 'en' : 'es');
const nom = (pc) => noteName(mod12(pc), 'sharp', notas());
const lista = (L) => (L.length <= 1 ? L.join('') : L.slice(0, -1).join(', ') + ' y ' + L[L.length - 1]);
const CUERDA = ['Mi', 'La', 'Re', 'Sol'];
const transposeSafe = (tok, shift) => (chordOf(tok) ? soundingTok(tok, shift) : tok);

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
  const una = inst === 'bajo' || inst === 'voz';     // se oye una nota a la vez
  const [entrada, setInput] = useState(midi.value.status === 'on' ? 'midi' : 'mic'), input = inst === 'voz' ? 'mic' : entrada;
  const [oye, setOye] = useState(false);            // «Al ritmo»: que me escuche y cuente los que entraron a tiempo
  const [fonos, setFonos] = useState(false);        // con audífonos la app puede sonar mientras escucha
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
    const setShift = (v) => { setShiftRaw(v); setPref(id, 'shift', v); };
  const setCapo = (v) => { setCapoRaw(v); setPref(id, 'capo', v); };
  const setLevel = (v) => { setLevelRaw(v); updateProgress(id, inst, (p) => ({ ...p, level: v })); };
  const fmt = useMemo(() => chordFormatter({ shift: shift - capoV, notation: setting('notation'), key: m && m.key, instrument: inst }), [m, shift, capoV, settings.value.notation, inst]);
  const step = steps[i] || null;
  const nextStep = steps[i + 1] || null;
  const [vpos, setVpos] = useState(null);           // «Seguir»: el renglón donde va (aunque no tenga acordes)
  const cur = mode === 'seguir' && vpos ? vpos : step ? { block: step.block, line: step.line, seg: step.seg, v: step.v, n: step.n } : null;      // (v de n: en qué vuelta va, para apagar los acordes de la otra)
  const soundTok = (st) => (st ? transposeSafe(st.tok, shift) : null);
  // una nota a la vez: la línea del bajo, o la voz de apoyo
  const estilo = setting('bajoLinea') || 'simple', parteV = setting('vozParte') || 'segunda', centro = setting('vozCentro') || 57;
  const linea = useMemo(() => (inst === 'bajo' ? lineaBajo(steps, shift, estilo) : null), [steps, shift, inst, estilo]);
  const voces = useMemo(() => (inst === 'voz' ? lineaVoz(steps, shift, parteV, centro) : null), [steps, shift, inst, parteV, centro]);
  const facil = part === 'facil' || !!setting('pianoEasy');
  const manos = useMemo(() => {                      // piano: las teclas de cada acorde, con la mano moviéndose poco (las que se ven son las que se escuchan)
    if (inst !== 'piano') return null; let p = null;
    return steps.map((st) => { const tok = transposeSafe(st.tok, shift); if (!p || p.tok !== tok) p = { tok, v: facil ? rootVoicing(tok) : closeVoicing(tok, p && p.v) }; return p.v; });
  }, [steps, shift, inst, facil]);
  const [falta, setFalta] = useState([]);           // piano: las teclas que le faltaron (brillan)
  const [sub, setSub] = useState(0);                // bajo: cuántas notas de este acorde ya tocó
  const [oigo, setOigo] = useState(null);           // {m, cents, ok}
  const [lleno, setLleno] = useState(0);            // voz: cuánto lleva sosteniendo la nota
  const traza = useRef([]);
  const marcas = useRef([]), pulso = useRef(null);  // «Al ritmo»: cómo entró cada acorde, y cuándo empezó el de ahora
  const [abiertas, setAbiertas] = useState(() => new Set());       // voz: renglones ya cantados o destapados
  const cantados = useRef(new Set());
  useEffect(() => { setSub(0); setLleno(0); setFalta([]); }, [i, estilo]);

  useEffect(() => { keepAwake.want = true; keepAwake(true); window.scrollTo(0, 0); return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  // sonido de la app al tocar el teclado por cable (el KeyLab no tiene parlante)
  useEffect(() => onMidi((e) => {
    if (e.type === 'on' && setting('appSound')) pianoOn(e.note, e.vel);
    if (e.type === 'off' && setting('appSound')) pianoOff(e.note);
    setHeard(sounding());
  }), []);
  // terminar
  const finish = useCallback(() => {
    const st = stats.current, M = marcas.current.filter(Boolean), ritmo = mode === 'ritmo' && oye, cuantos = (c) => M.filter((x) => x.como === c).length;
    const total = ritmo ? steps.length : st.ok + st.miss, bien = ritmo ? cuantos('ok') : st.ok;
    const acc = total ? bien / total : null, mins = st.t0 ? (Date.now() - st.t0) / 60000 : 0;
    updateProgress(id, inst, (p) => ({ ...p, plays: (p.plays || 0) + 1, ok: (p.ok || 0) + bien, miss: (p.miss || 0) + (ritmo ? total - bien : st.miss), mins: (p.mins || 0) + mins, best: acc != null ? Math.max(p.best || 0, acc) : p.best }));
    const letra = inst === 'voz' && mode === 'seguir' ? m.lines.filter((l) => l.type === 'lyric' && m.order.includes(l.block)).filter((l) => !cantados.current.has(l.i)) : null;
    setDone({ acc, mins, ok: bien, miss: total - bien, mode, ritmo, tarde: cuantos('tarde'), antes: cuantos('antes'), no: total - M.length, cents: st.nc ? st.cents / st.nc : null, letra });
    setPlaying(false);
  }, [id, inst, mode, oye, steps.length]);
  const advance = useCallback((by = 1) => {
    setI((x) => {
      const n = x + by;
      if (n >= steps.length) { setTimeout(finish, 50); return x; }
      return Math.max(0, n);
    });
  }, [steps.length, finish]);
  const begin = () => { stats.current = { ok: 0, miss: 0, t0: Date.now(), cents: 0, nc: 0 }; marcas.current = []; cantados.current = new Set(); setAbiertas(new Set()); setVpos(null); setDone(null); setI(0); setSub(0); setFb(null); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  /** lo que hay que tocar, para oírlo: el acorde, la línea del bajo o la nota de la voz */
  const suena = (k, dur = 1.2) => {
    const st = steps[k]; if (!st) return; const tok = transposeSafe(st.tok, shift);
    if (inst === 'bajo') { const L = (linea && linea[k]) || []; L.forEach((q, j) => pluck(q.m, (j * dur) / Math.max(1, L.length), 0.95)); }
    else if (inst === 'voz') { const v = closeVoicing(tok); if (v) pianoChord([v.left, ...v.right], Math.min(dur, 1.6), 38); if (voces && voces[k] != null) guia(voces[k], dur, 0.8); }
    else if (inst === 'piano') { const v = manos && manos[k]; if (v) pianoChord(part === 'bajo' ? [v.left] : part === 'derecha' || part === 'facil' ? v.right : [v.left, ...v.right], Math.min(2.5, dur), 70); }
    else { const g = guitarShape(tok); if (g) strum(g.notes); }
  };
  const callada = useRef(0);                         // mientras la app da la nota, no se escucha a sí misma

  /* ---- lo que pasa cuando suena bien (o mal), venga de donde venga ---- */
  const AH = useRef({}); AH.current = { mode, i, sub, step, linea, voces, playing, tgt: null, steps };
  const bien = (t = performance.now()) => {
    const A = AH.current;
    if (A.mode === 'esperar') { stats.current.ok++; setFb({ kind: 'ok', text: '¡Bien!' }); setWrong([]); advance(1); }
    else if (A.mode === 'ritmo' && pulso.current) {
      const p = pulso.current, pul = 60000 / bpm; if (marcas.current[p.k]) return; const d = t - p.t - demora(), como = Math.abs(d) <= Math.max(140, pul * 0.3) ? 'ok' : d < 0 ? 'antes' : 'tarde';
      marcas.current[p.k] = { d, como }; setWrong([]); setFalta([]); setFb(como === 'ok' ? { kind: 'ok', text: '¡A tiempo!' } : { kind: 'info', text: como === 'antes' ? 'Bien, pero un poco antes' : 'Bien, pero un poco tarde' });
    }
  };
  // lo que tardan el parlante, el micrófono y el oído de la app (por cable, casi nada): no es culpa de quien toca
  const demora = () => { const a = audioCtx(), sale = a ? Math.min(0.25, a.outputLatency || a.baseLatency || 0.04) * 1000 : 40; return input === 'midi' ? sale + 10 : sale + (una ? 95 : 60); };
  const escuchando = mode === 'esperar' || (mode === 'ritmo' && oye && playing && !recOn);

  /* ---- por cable: se juzga cada vez que cambian las teclas ---- */
  const tgt = useMemo(() => (step ? targetOf(step.tok, shift, inst === 'bajo' ? 'bajo' : inst === 'piano' ? part : 'acordes') : null), [step && step.i, shift, inst, part]);
  const tgt2 = useMemo(() => (step && step.opt && nextStep ? targetOf(nextStep.tok, shift, inst === 'bajo' ? 'bajo' : inst === 'piano' ? part : 'acordes') : null), [step && step.i, shift, inst, part]);      // un adorno (entre paréntesis) se puede pasar de largo
  useEffect(() => {
    if (!escuchando || input !== 'midi' || !tgt) return;
    let okT = 0;
    const off = onMidi((e) => {
      if (e.type !== 'on' && e.type !== 'off') return;
      const notes = pressedNotes(), A = AH.current, L = A.linea && A.linea[A.i];
      if (L && L.length > 1) {                                                   // bajo por cable, con su línea: nota por nota
        if (e.type !== 'on') return; const q = L[A.sub]; if (!q) return;
        if (mod12(e.note) === mod12(q.m)) { if (A.sub + 1 >= L.length) bien(); else setSub(A.sub + 1); setFb({ kind: 'ok', text: '¡Bien!' }); } else { stats.current.miss++; setFb({ kind: 'bad', text: 'Eso es ' + nom(e.note) + '. Va ' + nom(q.m) }); }
        return;
      }
      const r = judgeNotes(notes, tgt);
      if (r.verdict === 'ok') { clearTimeout(okT); const t = performance.now(); okT = setTimeout(() => bien(t), 90); }
      else if (tgt2 && mode === 'esperar' && judgeNotes(notes, tgt2).verdict === 'ok') { clearTimeout(okT); okT = setTimeout(() => { stats.current.ok++; setWrong([]); setFb({ kind: 'ok', text: '¡Bien! (pasaste el adorno)' }); advance(2); }, 90); }
      else if (r.verdict === 'bad' && e.type === 'on') {
        clearTimeout(okT); stats.current.miss++;
        setWrong(notes.filter((n) => r.extra && r.extra.includes(mod12(n)))); setFb({ kind: 'bad', text: (r.missing && !r.missing.length ? 'Sobra: ' : 'Esa no va: ') + lista(r.extra.map(nom)) });
      } else if (r.verdict === 'partial') { setWrong([]); setFb({ kind: 'info', text: 'Falta: ' + lista(r.missing.map(nom)) }); }
    });
    return () => { off(); clearTimeout(okT); };
  }, [escuchando, input, tgt, tgt2, advance]);

  /* ---- por el micrófono, acordes (piano, guitarra…): el oído de acordes, mirando justo las teclas que muestra la pantalla ---- */
  const hearer = useRef(null);
  const teclas = useMemo(() => { const v = manos && manos[i]; return v ? (part === 'bajo' ? [v.left] : part === 'derecha' || part === 'facil' ? v.right : [v.left, ...v.right]) : null; }, [manos, i, part]);
  const apunta = () => { const T = AH.current.tgtMic; if (hearer.current && T) hearer.current.target(T.pcs, T.deja, T.reg, performance.now(), T.keys); };
  AH.current.tgtMic = tgt && (teclas ? { pcs: [...new Set(teclas.map(mod12))], deja: tgt.pcs.concat(tgt.bass), reg: Math.min(...teclas), keys: teclas } : { pcs: tgt.pcs, deja: [tgt.bass], reg: 45, keys: null });
  useEffect(() => { apunta(); }, [tgt, teclas]);
  useEffect(() => {
    if (!escuchando || una || input !== 'mic') return;
    let stop = null, alive = true;
    (async () => {
      try {
        if (!hearer.current) hearer.current = await makeHearer();
        apunta();
        stop = await listen(({ f, lf }) => {
          if (!alive) return;
          if (inst === 'piano') setHeard(Object.keys(lf.keys || {}).filter((k) => lf.keys[k] >= 0.55).map(Number));
          const ev = hearer.current.frame(f); if (!ev) return;
          const T = AH.current.tgtMic, tk = (L) => (T && T.keys ? T.keys.filter((k) => L.includes(mod12(k))) : []);
          if (ev.type === 'ok') { setFalta([]); bien(ev.t); }
          else if (ev.type === 'bad') { if (!(ev.conf < 0.88) && AH.current.mode === 'esperar') stats.current.miss++; const L = ev.pcs || []; setFalta([]); setFb({ kind: 'bad', text: !L.length ? 'Ese no es: prueba otra vez' : ev.extra ? 'Sobra ' + lista(L.map(nom)) + ': toca solo las del acorde' : 'Oigo ' + lista(L.map(nom)) + (T ? '. Van ' + lista(T.pcs.map(nom)) : '') }); }
          else if (ev.type === 'partial') { setFalta(tk(ev.miss || [])); setFb({ kind: 'info', text: (ev.have && ev.have.length ? 'Bien ' + lista(ev.have.map(nom)) + '. ' : '') + 'Falta ' + lista((ev.miss || []).map(nom)) }); }
        });
        if (!alive) stop();
      } catch (e) { setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }); setMode('ver'); }
    })();
    return () => { alive = false; stop && stop(); setHeard([]); };
  }, [escuchando, una, input]);

  /* ---- por el micrófono, una nota a la vez: el bajo y la voz ---- */
  const desde = useRef(0); useEffect(() => { desde.current = performance.now(); }, [i, mode, playing]);
  useEffect(() => {
    if (!escuchando || !una || input !== 'mic') return;
    let stop = null, alive = true, usada = null, mala = null, sost = 0, mal = 0, ant = 0, ui = 0; traza.current = [];
    const pasa = ({ r, n, t }) => {
      if (!alive) return; const A = AH.current, dt = Math.min(80, t - ant); ant = t; if (t < callada.current) { sost = 0; traza.current.push({ t, d: null }); return; }
      if (inst === 'bajo') {
        const L = A.linea && A.linea[A.i], q = L && L[A.sub]; if (t - ui > 60) { ui = t; setOigo(n ? { m: n.m, cents: n.cents, ok: !!q && L.some((z) => mod12(z.m) === mod12(n.m)) } : null); }
        if (!n || !q || usada === n.desde) return; const si = mod12(n.m) === mod12(q.m);
        if (si && n.desde > desde.current - (A.mode === 'ritmo' ? 0.35 * 60000 / bpm : 120)) { usada = n.desde; if (A.sub + 1 >= L.length) { bien(n.desde); } else { AH.current.sub = A.sub + 1; setSub(A.sub + 1); setFb({ kind: 'ok', text: '¡Bien! Ahora ' + nom(L[A.sub + 1].m) }); } }
        else if (!si && n.dura > 230 && n.desde > desde.current + 60 && mala !== n.desde) { mala = n.desde; if (A.mode === 'esperar') stats.current.miss++; setFb({ kind: 'bad', text: 'Eso es ' + nom(n.m) + '. Va ' + nom(q.m) + ': cuerda ' + CUERDA[q.s] + (q.f ? ', traste ' + q.f : ' al aire') }); }
        return;
      }
      const T = traza.current, meta = A.voces && A.voces[A.i], d = r.f && meta != null ? ((((r.m - meta + 6) % 12) + 12) % 12) - 6 : null; T.push({ t, d }); if (T.length > 260) T.shift();       // en cualquier octava
      if (d != null && Math.abs(d) <= 0.45) { sost += dt; stats.current.cents = (stats.current.cents || 0) + Math.abs(d) * 100; stats.current.nc = (stats.current.nc || 0) + 1; } else sost = Math.max(0, sost - dt * 1.4);
      mal = d != null && Math.abs(d) > 0.45 ? mal + dt : 0;                       // (el consejo espera un poco: al pasar de una nota a otra no parpadea)
      if (t - ui > 90) { ui = t; setLleno(sost / 420); if (A.mode === 'esperar') setFb(d == null || (mal > 0 && mal < 400) ? null : Math.abs(d) <= 0.45 ? { kind: 'ok', text: '¡Ahí! Sostén…' } : { kind: 'info', text: d < 0 ? 'Un poco más arriba ↑' : 'Un poco más abajo ↓' }); }
      if (sost >= 420 && usada !== A.i) { usada = A.i; sost = 0; setLleno(0); bien(t - 420); }
    };
    listenTono(pasa, { modo: inst === 'bajo' ? 'bajo' : 'voz' }).then((s2) => { stop = s2; if (!alive) stop(); }).catch(() => { setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }); setMode('ver'); });
    return () => { alive = false; stop && stop(); setOigo(null); setLleno(0); };
  }, [escuchando, una, input, inst, bpm]);
  // la voz necesita oír de dónde sale su nota: la app da el acorde y la nota, y después escucha
  useEffect(() => { if (mode !== 'esperar' || inst !== 'voz' || done || setting('vozGuia') === false) return; const t = setTimeout(() => { callada.current = performance.now() + 1050; suena(i, 0.9); }, 120); return () => clearTimeout(t); }, [mode, inst, i, parteV, !!done]);

  /* ---- Seguir: el mismo oído del en vivo, solo con esta canción ---- */
  const trk = useRef(null);
  useEffect(() => {
    if (mode !== 'seguir' || !m) return;
    let alive = true, stop = null;
    if (inst === 'bajo' && input === 'mic') {                                    // solo el bajo: por el orden de sus notas (puede saltarse alguna)
      let usada = null;
      listenTono(({ n, t }) => {
        if (!alive) return; const A = AH.current; if (!n) { setOigo(null); return; } const de = (k) => (A.linea[k] && A.linea[k][0] ? mod12(A.linea[k][0].m) : -1), pc = mod12(n.m); if (n.nueva || t - (usada && usada.ui ? usada.ui : 0) > 80) setOigo({ m: n.m, cents: n.cents, ok: pc === de(A.i) });
        if (usada && usada.d === n.desde) return; if (n.dura < 40) return;
        const k = [A.i, A.i + 1, A.i + 2, A.i + 3].find((j, z) => de(j) === pc && !(z === 0 && usada && usada.i === A.i)); if (k != null && k < A.steps.length) { usada = { d: n.desde, i: k, ui: t }; if (k !== A.i) { AH.current.i = k; setI(k); } if (k === A.steps.length - 1) setTimeout(() => alive && finish(), 2500); }
      }, { modo: 'bajo' }).then((s2) => { stop = s2; if (!alive) stop(); }).catch(() => { setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }); setMode('ver'); });
      return () => { alive = false; stop && stop(); setOigo(null); };
    }
    const t = new Oido({ songs: [s], setlist: [id], medleys: {}, shifts: { [id]: shift }, durs: ritmos(), otras: false }, (r) => {
      if (!alive || !r) return; if (window.__oido) window.__oido.push({ at: r.at, nivel: r.nivel, line: r.pos ? r.pos.line : null });            // (para las pruebas)
      if (r.error || r.mic === false) { setFb({ kind: 'bad', text: r.error ? 'El oído: ' + r.error : 'No me llega sonido' }); return; } if (r.mic === true) { setFb(null); return; }
      if (!r.pos || r.status === 'searching') { setFb({ kind: 'info', text: 'Buscando por dónde vas…' }); return; }
      if (r.nivel >= 2) {
        setVpos(r.nivel >= 3 ? { block: r.pos.block, line: r.pos.line, seg: r.pos.seg, v: r.pos.v, n: r.pos.n } : { block: r.parte }); setI((x) => stepAtPos(steps, r.pos, x));
        if (r.nivel >= 3) { cantados.current.add(r.pos.line); if (inst === 'voz') setAbiertas((S) => { const N = new Set(S); let ch = false; for (const l of m.lines) if (l.type === 'lyric' && !N.has(l.i) && l.i < r.pos.line && cantados.current.has(l.i)) { N.add(l.i); ch = true; } return ch ? N : S; }); }
      }
      setFb({ kind: 'info', text: r.status === 'waiting' ? 'Te espero…' : r.nivel >= 2 ? 'Te sigo' : 'Buscando por dónde vas…' });
      if (r.status === 'end') finish();
    });
    t.setCurrent(id, shift, step ? { block: step.block, line: step.line, oi: step.oi, soft: true } : null, true); trk.current = t;
    if (input === 'midi') t.startMidi(sounding, () => [{ id, model: m }]);
    else t.startMic({ voz: setting('vozOido') !== false }).catch(() => { setFb({ kind: 'bad', text: mic.value.error || 'No se pudo usar el micrófono' }); setMode('ver'); });
    return () => { alive = false; t.stop(); trk.current = null; setVpos(null); };
  }, [mode, input, m, shift, inst]);
  // el oído de la letra: con wifi se baja solo, y se suma apenas está
  useEffect(() => { if (mode !== 'seguir' || input !== 'mic' || inst === 'bajo' || setting('vozOido') === false) return; if (oidoListo()) prepararVoz(); bajarSolo(); }, [mode, input, inst]);
  useEffect(() => { if (mode === 'seguir' && bajada.value.status === 'ready' && setting('vozOido') !== false && trk.current && trk.current.conVoz && input === 'mic') trk.current.conVoz(); }, [bajada.value.status]);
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
  const [cuenta, setCuenta] = useState(null);       // «Ritmo»: el pulso de ahora: {n, de} dentro del acorde, o {previa} en la cuenta de entrada
  useEffect(() => {
    if (mode !== 'ritmo' || !playing || recOn) return;
    let k = i, van = 0; const spb = 60 / bpm, clic = oye && !fonos ? clicSeco : click;
    const M = metronomo(bpm, (n, falta, t) => {
      if (n < 4) { clic(n === 0, falta); M.en(() => { setCuenta({ previa: 4 - n }); if (!n && oye && !fonos && inst === 'voz') suena(k, spb * 2.6); }, falta); return; }       // (cuatro pulsos para entrar)
      const st = steps[k]; if (!st) { M.en(finish, falta); return; }
      const kk = k, v = van; clic(!v, falta);
      M.en(() => { setCuenta({ n: v, de: st.beats }); if (v) return; pulso.current = { k: kk, t, dur: st.beats * spb * 1000 }; setI(kk); if (withSound && (!oye || fonos)) suena(kk, Math.min(4, st.beats * spb * 0.95)); }, falta);
      if (++van >= st.beats) { k++; van = 0; }
    });
    return () => { M.para(); setCuenta(null); pulso.current = null; };
  }, [mode, playing, bpm, withSound, shift, recOn, oye, fonos, estilo, parteV]);

  if (!s) return <Page env="practicar" title="Canción" backTo="/practicar"><Empty title="No encontré esta canción" /></Page>;
  if (!m.hasChords) return <Page env="practicar" title={displayTitle(s)} backTo="/practicar"><Empty icon="music" title="Esta canción no tiene acordes todavía" text="Puedes agregarlos en Crear." /></Page>;
  const NIV = inst === 'voz' ? LETRA : LEVELS, lvl = NIV[level];
  const hideChordInDock = inst !== 'voz' && level === 3 && !(fb && fb.kind === 'bad');
  const onLine = (li) => { if (inst === 'voz' && level > 0) setAbiertas((S) => { const N = new Set(S); N.add(li); return N; }); const k = stepAtLine(steps, li, i); if (k >= 0) { setI(k); setFb(null); } if (trk.current && m.lines[li]) trk.current.anchor(m.lines[li].block, li); };
  const enC = inst === 'bajo' && linea ? linea[i] || [] : [], subN = enC[sub];
  const modeHint = mode === 'esperar' ? (inst === 'voz' ? 'Canta la nota de la línea verde (en tu octava) y sostenla.' : inst === 'bajo' ? (subN ? 'Toca ' + nom(subN.m) + ': cuerda ' + CUERDA[subN.s] + (subN.f ? ', traste ' + subN.f : ' al aire') : 'Toca la nota del acorde.') : input === 'midi' ? 'Toca el acorde: la canción avanza cuando suena bien.' : 'Toca el acorde cerca del celular: avanza cuando lo oye bien.')
    : mode === 'seguir' ? (inst === 'voz' ? (oidoListo() ? 'Canta normal: la app te sigue por la letra.' : 'Para seguirte por la letra hay que bajar el oído de la voz (abajo).') : 'Toca normal: la app te sigue y marca dónde vas.') : mode === 'ritmo' ? 'Con metrónomo: los acordes cambian solos al tempo.' : inst === 'voz' ? 'Toca un renglón, u «Oír» para escuchar tu nota.' : 'Toca un renglón o usa las flechas.';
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
          <Chip icon="eye" onClick={() => setOpts(true)}>{inst === 'voz' ? 'Letra: ' : 'Memoria: '}{lvl.label}</Chip>
          {inst === 'bajo' && <Chip icon="music" onClick={() => setOpts(true)}>{(LINEAS.find((x) => x.v === estilo) || LINEAS[0]).label}</Chip>}
          {inst === 'voz' && <Chip icon="mic" onClick={() => setOpts(true)}>{(PARTES_VOZ.find((x) => x.v === parteV) || PARTES_VOZ[0]).label}</Chip>}
        </div>
        {done ? (
          <div class="card score-card mb">
            <h2>¡Terminaste la canción!</h2>
            {done.acc != null && <p class="big">{Math.round(done.acc * 100)}%</p>}
            <p class="muted">{done.ritmo ? done.ok + ' de ' + (done.ok + done.miss) + ' a tiempo' + (done.tarde ? ' · ' + done.tarde + ' un poco tarde' : '') + (done.antes ? ' · ' + done.antes + ' un poco antes' : '') + (done.no ? ' · ' + done.no + ' que no oí' : '') : done.acc != null ? done.ok + (una ? ' notas bien' : ' acordes bien') + (done.miss ? ', ' + done.miss + ' por corregir' : '') : 'Práctica guardada.'}{done.cents != null && inst === 'voz' && done.mode === 'esperar' ? ' · afinación: a ' + Math.round(done.cents) + ' centésimas en promedio' : ''}{done.mins >= 1 ? ' · ' + Math.round(done.mins) + ' min' : ''}</p>
            {done.letra && (done.letra.length ? <div class="tip"><Icon name="info" /><span>Estos renglones no los oí: {done.letra.slice(0, 4).map((l) => '«' + l.segs.map((x) => x.t).join('').trim().slice(0, 32) + '»').join(', ')}{done.letra.length > 4 ? ' y ' + (done.letra.length - 4) + ' más' : ''}.</span></div> : <div class="tip"><Icon name="star" /><span>¡La cantaste entera!</span></div>)}
            {done.acc != null && done.acc >= 0.9 && level < 3 && <div class="tip"><Icon name="star" /><span>¡Muy bien! Prueba el siguiente nivel de memoria: <b>{NIV[level + 1].label}</b>.</span></div>}
            <div class="row gap center wrap mt">
              <Btn kind="primary" icon="repeat" onClick={begin}>Otra vez</Btn>
              {done.acc != null && done.acc >= 0.9 && level < 3 && <Btn kind="soft" onClick={() => { setLevel(level + 1); begin(); }}>Subir de nivel</Btn>}
            </div>
          </div>
        ) : null}
        <SongSheet model={m} mode={inst === 'voz' ? 'lyrics' : 'chords'} fmt={fmt} cur={cur} chordMode={inst === 'voz' ? 'all' : lvl.cm} tapa={inst === 'voz' ? level : 0} abiertas={abiertas} onLineTap={onLine} autoScroll={mode !== 'ver'} class="tap-lines" />
        {inst === 'voz' && mode === 'seguir' && !oidoListo() && bajada.value.status !== 'ready' && <VozCard />}
      </div>
      <div class={'pr-dock' + (fb && fb.kind === 'ok' ? ' flash-ok' : '')} key={fb && fb.kind === 'ok' ? i : 'd'}>
        <div class="pr-dock-in">
          {inst === 'piano' && view === 'caen' ? (
            <PianoRoll steps={steps} i={i} shift={shift} part={part} voces={manos} falta={falta} mode={mode} playing={playing} bpm={bpm} pressed={heard} wrong={wrong} notation={setting('notation')} />
          ) : una ? (
            <div class="pr-una">
              <div class="pr-una-ac"><ChordBig tok={soundTok(step)} label="Ahora" fmt={(t) => fmt(transposeSafe(t, -shift))} /><ChordBig tok={level >= 2 && inst === 'bajo' ? null : soundTok(nextStep)} label="Después" small fmt={(t) => fmt(transposeSafe(t, -shift))} /></div>
              {inst === 'bajo' ? <Mastil notas={level === 3 && !(fb && fb.kind === 'bad') ? [] : enC} hechas={mode === 'esperar' ? sub : 0} luego={level >= 2 ? [] : (linea && linea[i + 1]) || []} oigo={oigo} notation={notas()} zurdo={setting('leftHanded')} />
                : <VozTraza traza={traza} lleno={lleno} m={voces && voces[i]} notation={notas()} />}
            </div>
          ) : (
            <div class={'pr-now' + (inst === 'piano' ? ' is-piano' : '')}>
              <ChordBig tok={hideChordInDock ? null : soundTok(step)} label="Ahora" fmt={(t) => fmt(transposeSafe(t, -shift))} capo={0} />
              {!hideChordInDock && <InstrumentVisual tok={soundTok(step)} instrument={inst} notation={setting('notation')} capo={capoV} pressed={heard} wrong={wrong} part={part} voz={manos && manos[i]} falta={falta} big={inst === 'piano'} />}
              {hideChordInDock && <div class="pr-visual muted small">De memoria: tócalo sin mirar 🙂</div>}
              <ChordBig tok={level >= 2 ? null : soundTok(nextStep)} label="Después" small fmt={(t) => fmt(transposeSafe(t, -shift))} />
            </div>
          )}
          {mode === 'ritmo' && playing && cuenta && <div class="pulsos" aria-hidden="true">{cuenta.previa ? <b>{cuenta.previa}</b> : Array.from({ length: Math.min(8, cuenta.de) }, (_, j) => <i class={j === cuenta.n % 8 ? 'on' : ''} key={j} />)}</div>}
          <p class={'pr-feedback ' + (fb ? fb.kind : 'info')}>{fb ? fb.text : modeHint}</p>
          <div class="pr-transport">
            <IconBtn icon="back" label="Acorde anterior" onClick={() => { advance(-1); setFb(null); }} />
            <Seg value={mode} onChange={(x) => { setMode(x); setPlaying(false); setFb(null); if (x !== 'ver') begin(); }} size="sm" label="Modo"
              options={[{ v: 'ver', label: 'Ver' }, { v: 'esperar', label: 'Esperar' }, { v: 'seguir', label: 'Seguir' }, { v: 'ritmo', label: 'Ritmo' }]} />
            {mode === 'ritmo'
              ? <IconBtn icon={playing ? 'pause' : 'play'} label={playing ? 'Pausa' : 'Empezar'} onClick={() => { if (!playing) { audioCtx(); if (done || i >= steps.length - 1) begin(); marcas.current = []; } setPlaying(!playing); }} active={playing} />
              : mode === 'esperar' || mode === 'ver' ? <><IconBtn icon="speaker" label="Oír lo que va aquí" onClick={() => { audioCtx(); callada.current = performance.now() + 1500; suena(i, 1.3); }} /><IconBtn icon="next" label="Acorde siguiente" onClick={() => { advance(1); setFb(null); }} /></> : <IconBtn icon="next" label="Acorde siguiente" onClick={() => { advance(1); setFb(null); }} />}
          </div>
        </div>
      </div>
      <Sheet open={opts} onClose={() => setOpts(false)} title="Opciones de práctica">
        <Field label="Nivel de memoria" hint={lvl.hint}>
          <div class="mem-levels">
            {NIV.map((L) => <button type="button" class={level === L.v ? 'on' : ''} onClick={() => setLevel(L.v)}><b>{L.short}</b>{L.label}</button>)}
          </div>
        </Field>
        {inst === 'bajo' && <Field label="Qué toca el bajo" hint={(LINEAS.find((x) => x.v === estilo) || LINEAS[0]).hint}><Seg value={estilo} onChange={(x) => setSetting('bajoLinea', x)} size="sm" options={LINEAS} label="Línea" /></Field>}
        {inst === 'voz' && <Field label="Qué cantas en «Esperar»" hint={(PARTES_VOZ.find((x) => x.v === parteV) || PARTES_VOZ[0]).hint}><Seg value={parteV} onChange={(x) => setSetting('vozParte', x)} size="sm" options={PARTES_VOZ} label="Voz" /></Field>}
        {inst === 'voz' && <Switch checked={setting('vozGuia') !== false} onChange={(v) => setSetting('vozGuia', v)} label="Que la app dé la nota antes" hint="Suena el acorde y tu nota; después te escucha." />}
        {inst !== 'voz' && (mode !== 'ver') && (
          <Field label="¿Cómo te escucha la app?">
            <Seg value={input} onChange={setInput} options={[{ v: 'midi', label: 'Por cable', icon: 'usb' }, { v: 'mic', label: 'Micrófono', icon: 'mic' }]} label="Entrada" />
          </Field>
        )}
        {input === 'midi' && midi.value.status !== 'on' && mode !== 'ver' && <div class="tip"><Icon name="usb" /><span>Conecta el teclado o piano por cable. <a href="#/practicar/equipo">Ver cómo</a></span></div>}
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
            <Switch checked={withSound} onChange={setWithSound} label={inst === 'bajo' ? 'Que suene la línea del bajo' : inst === 'voz' ? 'Que suene tu voz de apoyo' : 'Que suenen los acordes'} hint="Para escuchar cómo va la canción" />
            <Switch checked={oye} onChange={setOye} label="Que me escuche" hint="Cuenta cuántos entraron a tiempo. Mientras escucha, la app solo hace el clic (o usa audífonos)." />
            {oye && input === 'mic' && <Switch checked={fonos} onChange={setFonos} label="Uso audífonos" hint="Así puede sonar la app sin que el micrófono se confunda" />}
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
