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
/** prende el micrófono y llama a fn({f, lf, raw}) cada 50 ms. Devuelve una función para dejar de escuchar. */
export async function listen(fn, { deviceId } = {}) {
  consumers.add(fn);
  if (!E) {
    patch({ status: 'asking', error: null });
    try {
      const C = await loadEar();
      const ac = audioCtx();
      const ms = await getStream(deviceId);
      const src = ac.createMediaStreamSource(ms), an = ac.createAnalyser();
      an.fftSize = 8192; an.smoothingTimeConstant = 0; src.connect(an);
      const bins = an.frequencyBinCount, hzPerBin = ac.sampleRate / an.fftSize, map = [];
      for (let k = 1; k < bins; k++) {
        const f = k * hzPerBin; if (f < 100 || f > 2600) continue;
        const midi = 69 + 12 * Math.log2(f / 440), r = Math.round(midi), w = 1 - Math.min(1, Math.abs(midi - r) * 2);
        if (w > 0) map.push([k, ((r % 12) + 12) % 12, w]);
      }
      E = { ms, src, an, buf: new Float32Array(bins), map, lis: C.listenCreate({ sr: ac.sampleRate, nfft: an.fftSize }), sr: ac.sampleRate };
      const track = ms.getAudioTracks()[0];
      patch({ status: 'on', label: track ? track.label : '' });
      timer = setInterval(tick, 50);
      navigator.mediaDevices.enumerateDevices().then((ds) => patch({ devices: ds.filter((d) => d.kind === 'audioinput').map((d) => ({ id: d.deviceId, label: d.label || 'Micrófono' })) })).catch(() => {});
    } catch (e) {
      consumers.delete(fn);
      const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      patch({ status: denied ? 'denied' : 'error', error: denied ? 'No hay permiso para usar el micrófono.' : (e && e.message) || 'No se pudo abrir el micrófono.' });
      throw e;
    }
  }
  return () => { consumers.delete(fn); if (!consumers.size) stopMic(); };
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
  const lf = E.lis.frame(f);
  patch({ level: f.peak });
  for (const fn of consumers) { try { fn({ f, lf, raw: f.raw }); } catch (e) { console.warn(e); } }
}
export function stopMic() {
  clearInterval(timer); timer = 0;
  if (E) { try { E.src.disconnect(); } catch (e) { /* nada */ } E.ms.getTracks().forEach((t) => t.stop()); }
  E = null; consumers.clear();
  patch({ status: 'off', level: -100 });
}
/** oído de práctica (¿tocó el acorde que toca?), del motor anterior */
export async function makeHearer() {
  const C = await loadEar();
  const ac = audioCtx();
  return C.hearCreate({ sr: ac.sampleRate, nfft: 8192 });
}
export const micFrameRaw = () => (E ? read() : null);
/** la entrada del micrófono abierto (para el oído de la voz, que la toma también) */
export const micSource = () => (E ? E.src : null);
/** el sonido del micrófono abierto (para grabarlo) */
export const micStream = () => (E ? E.ms : null);
