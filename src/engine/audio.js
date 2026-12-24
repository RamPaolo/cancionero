/* Micrófono: escucha a la banda (o al piano y la guitarra) y entrega cada 50 ms qué notas suenan.
   Se pide el sonido «crudo» (sin cancelar eco ni bajar el volumen): el celular, por defecto, borra las notas largas. */
import { signal } from '@preact/signals';
import { audioCtx } from './synth.js';

export const mic = signal({ status: 'off', level: -100, error: null, devices: [], label: '' });
const patch = (o) => { mic.value = { ...mic.value, ...o }; };
let E = null, timer = 0, Core = null, consumers = new Set();

export async function loadEar() {
  if (!Core) Core = (await import('./legacy-core.js')).default;
  return Core;
}
async function getStream(deviceId) {
  const base = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Este navegador no permite usar el micrófono.');
  try { return await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...base, deviceId: { exact: deviceId } } : base }); }
  catch (e) { if (deviceId) return navigator.mediaDevices.getUserMedia({ audio: base }); throw e; }
}
/** abre el micrófono (una sola vez; lo comparten todos los que escuchan) */
let opening = null, raws = 0;
async function open(deviceId) {
  if (E) return E;
  if (!opening) opening = (async () => {
    patch({ status: 'asking', error: null });
    try {
      const ac = audioCtx(), ms = await getStream(deviceId), src = ac.createMediaStreamSource(ms), track = ms.getAudioTracks()[0];
      E = { ms, src, sr: ac.sampleRate };
      patch({ status: 'on', label: track ? track.label : '' });
      navigator.mediaDevices.enumerateDevices().then((ds) => patch({ devices: ds.filter((d) => d.kind === 'audioinput').map((d) => ({ id: d.deviceId, label: d.label || 'Micrófono' })) })).catch(() => {});
      return E;
    } catch (e) {
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      patch({ status: denied ? 'denied' : 'error', error: denied ? 'No hay permiso para usar el micrófono.' : (e && e.message) || 'No se pudo abrir el micrófono.' });
      throw e;
    } finally { opening = null; }
  })();
  return opening;
}
/** solo el sonido, sin analizar (el oído del en vivo lo analiza en su propio hilo): {src, close()} */
export async function openMic({ deviceId } = {}) {
  const e = await open(deviceId); raws++;
  let done = false;
  return { src: e.src, track: e.ms.getAudioTracks()[0], close() { if (done) return; done = true; raws--; if (!raws && !consumers.size) stopMic(); } };
}
export const micLevel = (v) => patch({ level: v });
/** prende el micrófono y llama a fn({f, lf, raw}) cada 50 ms. Devuelve una función para dejar de escuchar. */
export async function listen(fn, { deviceId } = {}) {
  consumers.add(fn);
  try {
    const C = await loadEar(); await open(deviceId);
    if (!E.an) {
      const an = audioCtx().createAnalyser();
      an.fftSize = 8192; an.smoothingTimeConstant = 0; E.src.connect(an);
      const bins = an.frequencyBinCount, hzPerBin = E.sr / an.fftSize, map = [];
      for (let k = 1; k < bins; k++) {
        const f = k * hzPerBin; if (f < 100 || f > 2600) continue;
        const midi = 69 + 12 * Math.log2(f / 440), r = Math.round(midi), w = 1 - Math.min(1, Math.abs(midi - r) * 2);
        if (w > 0) map.push([k, ((r % 12) + 12) % 12, w]);
      }
      Object.assign(E, { an, buf: new Float32Array(bins), map, lis: C.listenCreate({ sr: E.sr, nfft: an.fftSize, tune: afina() }) });
      timer = setInterval(tick, 50);
    }
  } catch (e) { consumers.delete(fn); throw e; }
  return () => { consumers.delete(fn); if (!consumers.size) { if (raws) { clearInterval(timer); timer = 0; if (E) { E.an && E.src.disconnect(E.an); E.an = null; } } else stopMic(); } };
}
function read() {
  E.an.getFloatFrequencyData(E.buf);
  const raw = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  let peak = -160;
  for (const [k, pc, w] of E.map) {
    const db = E.buf[k]; if (!(db > -160)) continue;
    if (db > peak) peak = db;
    raw[pc] += Math.pow(10, db / 20) * w;
  }
  return { raw, peak, t: performance.now(), db: E.buf, mag: null, clip: false };
}
function tick() {
  if (!E) return;
  const f = read();
  const lf = E.lis.frame(f); guardaAfina(E.lis);
  patch({ level: f.peak });
  for (const fn of consumers) { try { fn({ f, lf, raw: f.raw }); } catch (e) { console.warn(e); } }
}
export function stopMic() {
  clearInterval(timer); timer = 0;
  if (E) { try { E.src.disconnect(); } catch (e) { /* nada */ } E.ms.getTracks().forEach((t) => t.stop()); }
  E = null; consumers.clear(); raws = 0;
  patch({ status: 'off', level: -100 });
}
/* La afinación del piano (cuántas centésimas está más alto o más bajo) se recuerda en este equipo: así acierta desde la primera nota */
const AF = 'fdp3.afina', afina = () => { try { const t = +localStorage.getItem(AF); return t >= -50 && t <= 50 ? t : 0; } catch (e) { return 0; } };
let afAt = 0;
function guardaAfina(o) {
  const t = performance.now(); if (!o || !o.tuneInfo || t - afAt < 5000) return; afAt = t; const g = o.tuneInfo();
  if (g && g.r >= 0.5 && g.w >= 60 && Math.round(g.t) !== afina()) try { localStorage.setItem(AF, String(Math.round(g.t))); } catch (e) { /* nada */ }
}
/** oído de práctica (¿tocó el acorde que toca?), del motor anterior: se le dice qué teclas van (target) y avisa ok / partial / bad */
export async function makeHearer() {
  const C = await loadEar(), ac = audioCtx(), H = C.hearCreate({ sr: ac.sampleRate, nfft: 8192, tune: afina() }), fr = H.frame;
  H.frame = (f) => { const ev = fr(f); guardaAfina(H); return ev; };
  return H;
}
/** La nota que suena, una a la vez (bajo, voz, o afinando una cuerda): llama a fn({r: medición, n: nota, t}) unas 60 veces por segundo */
export async function listenTono(fn, { modo = 'voz', deviceId } = {}) {
  const { Tono, Notas } = await import('./tono.js'), M = await openMic({ deviceId }), ac = audioCtx(), an = ac.createAnalyser(); an.fftSize = 8192; an.smoothingTimeConstant = 0; M.src.connect(an);
  const T = new Tono(ac.sampleRate, modo), K = new Notas(), x = new Float32Array(an.fftSize); let ult = 0, vivo = true;
  const iv = setInterval(() => {
    if (!vivo || ac.state !== 'running') return; an.getFloatTimeDomainData(x); const t = performance.now(), r = T.mide(x), n = K.pon(r, t); if (t - ult > 90) { ult = t; patch({ level: Math.max(-100, r.db + 6) }); }
    try { fn({ r, n, t }); } catch (e) { console.warn(e); }
  }, 16);
  return () => { if (!vivo) return; vivo = false; clearInterval(iv); try { M.src.disconnect(an); } catch (e) { /* nada */ } M.close(); };
}
export const micFrameRaw = () => (E ? read() : null);
/** el sonido del micrófono abierto (para grabarlo) */
export const micStream = () => (E ? E.ms : null);
