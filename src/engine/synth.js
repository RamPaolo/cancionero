/* Sonido de la app: piano suave (para teclados sin parlante, como el KeyLab), guitarra rasgueada para escuchar
   los acordes, y el metrónomo. Todo se genera en el momento (no hay archivos de audio). */
let ac = null, master = null, comp = null;
export function audioCtx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC({ latencyHint: 'interactive' });
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ac.createGain(); master.gain.value = 0.8;
    master.connect(comp); comp.connect(ac.destination);
  }
  if (ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {});       // (dormido, o interrumpido por una llamada)
  return ac;
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const voices = new Map();

/** nota de piano (suena mientras se mantiene; al soltar se apaga suave) */
export function pianoOn(m, vel = 90) {
  const a = audioCtx(); if (!a) return;
  pianoOff(m, 0.03);
  const t = a.currentTime, f = hz(m), v = Math.pow(vel / 127, 1.4) * 0.32;
  const g = a.createGain(), lp = a.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.6;
  const bright = Math.min(9000, 1800 + f * 6 + vel * 30);
  lp.frequency.setValueAtTime(bright, t); lp.frequency.exponentialRampToValueAtTime(Math.max(500, f * 2.2), t + 1.2);
  const decay = Math.max(1.2, 6 - (m - 36) * 0.07);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006);
  g.gain.exponentialRampToValueAtTime(v * 0.45, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0002, t + decay);
  const o1 = a.createOscillator(), o2 = a.createOscillator(), o3 = a.createOscillator(), g2 = a.createGain(), g3 = a.createGain();
  o1.type = 'triangle'; o1.frequency.value = f;
  o2.type = 'sine'; o2.frequency.value = f * 2; g2.gain.value = 0.35;
  o3.type = 'sine'; o3.frequency.value = f * 1.002; g3.gain.value = 0.5;
  o1.connect(lp); o2.connect(g2).connect(lp); o3.connect(g3).connect(lp);
  lp.connect(g).connect(master);
  [o1, o2, o3].forEach((o) => { o.start(t); o.stop(t + decay + 0.1); });
  voices.set(m, { g, oscs: [o1, o2, o3], t });
}
export function pianoOff(m, rel = 0.28) {
  const v = voices.get(m); if (!v || !ac) return;
  voices.delete(m);
  const t = ac.currentTime;
  try {
    v.g.gain.cancelScheduledValues(t); v.g.gain.setValueAtTime(Math.max(0.0002, v.g.gain.value), t);
    v.g.gain.exponentialRampToValueAtTime(0.0001, t + rel);
    v.oscs.forEach((o) => o.stop(t + rel + 0.05));
  } catch (e) { /* ya terminó */ }
}
export function allNotesOff() { for (const m of [...voices.keys()]) pianoOff(m, 0.1); }

/* guitarra: cuerda pulsada (Karplus-Strong) calculada una vez por nota */
const ksCache = new Map();
function ksBuffer(m) {
  const a = audioCtx(); if (!a) return null;
  if (ksCache.has(m)) return ksCache.get(m);
  const sr = a.sampleRate, f = hz(m), N = Math.round(sr / f), len = Math.round(sr * 2.2);
  const buf = a.createBuffer(1, len, sr), d = buf.getChannelData(0), ring = new Float32Array(N);
  let seed = m * 7919;
  for (let i = 0; i < N; i++) { seed = (seed * 16807) % 2147483647; ring[i] = (seed / 2147483647) * 2 - 1; }
  let p = 0, prev = 0; const damp = 0.996 - Math.max(0, m - 60) * 0.0006;
  for (let i = 0; i < len; i++) {
    const cur = ring[p], nx = ring[(p + 1) % N];
    const out = (cur + nx) * 0.5 * damp;
    ring[p] = out; d[i] = cur * 0.6 + prev * 0.4; prev = cur; p = (p + 1) % N;
  }
  ksCache.set(m, buf);
  return buf;
}
export function pluck(m, when = 0, vel = 0.5) {
  const a = audioCtx(); if (!a) return;
  const b = ksBuffer(m); if (!b) return;
  const s = a.createBufferSource(), g = a.createGain();
  s.buffer = b; g.gain.value = vel * 0.55;
  s.connect(g).connect(master);
  s.start(a.currentTime + when);
}
/** rasgueo: notas de abajo hacia arriba con 18 ms entre cuerdas */
export function strum(notes, { when = 0, down = true, vel = 0.5 } = {}) {
  const ns = notes.filter((x) => x != null).slice().sort((a, b) => (down ? a - b : b - a));
  ns.forEach((m, i) => pluck(m, when + i * 0.018, vel * (down ? 1 : 0.8)));
}
/** acorde de piano corto (para «escuchar» la progresión) */
export function pianoChord(notes, dur = 0.9, vel = 80) {
  notes.forEach((m) => pianoOn(m, vel));
  setTimeout(() => notes.forEach((m) => pianoOff(m)), dur * 1000);
}
/** clic del metrónomo */
export function click(accent = false, when = 0) {
  const a = audioCtx(); if (!a) return;
  const t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
  o.frequency.value = accent ? 1760 : 1175; o.type = 'square';
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.25 : 0.14, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.06);
}

/** clic sin tono (para cuando el celular está escuchando: uno con tono sonaría como una nota) */
let ruidito = null;
export function clicSeco(accent = false, when = 0) {
  const a = audioCtx(); if (!a) return;
  if (!ruidito || ruidito.sampleRate !== a.sampleRate) { ruidito = a.createBuffer(1, Math.round(a.sampleRate * 0.03), a.sampleRate); const d = ruidito.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (a.sampleRate * 0.005)); }
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = ruidito; f.type = 'highpass'; f.frequency.value = 4500; g.gain.value = accent ? 1.1 : 0.6; s.connect(f); f.connect(g); g.connect(master); s.start(a.currentTime + when);
}
/** nota de guía para cantar o tocar: suave, sostenida `dur` segundos */
export function guia(m, dur = 0.9, vel = 0.5, when = 0) {
  const a = audioCtx(); if (!a) return; const t = a.currentTime + when, g = a.createGain(), o = a.createOscillator(), p = a.createOscillator(), q = a.createGain(); o.type = 'triangle'; p.type = 'sine'; o.frequency.value = hz(m); p.frequency.value = hz(m) * 2; q.gain.value = 0.25;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34 * vel, t + 0.03); g.gain.setValueAtTime(0.34 * vel, t + Math.max(0.05, dur - 0.12)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); p.connect(q).connect(g); g.connect(master); o.start(t); p.start(t); o.stop(t + dur + 0.05); p.stop(t + dur + 0.05);
}
