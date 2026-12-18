/* Oído de la VOZ (sin internet): reconoce las palabras que se cantan con Vosk (Kaldi en WebAssembly, en un worker),
   limitado a las palabras y renglones del cancionero. El modelo de castellano (40 MB) se descarga UNA vez y queda
   guardado en el celular (IndexedDB, lo hace vosk-browser). El sonido sale del mismo micrófono que usa el oído de los
   acordes (audio.js), pasado a 16 kHz en un AudioWorklet.
   Entrega a quien escucha: onPartial(texto, t) y onResult(palabras [{w, s, e}], texto, t), con t en segundos del
   reloj de la página (performance.now()/1000). */
import { signal } from '@preact/signals';
import { audioCtx } from './synth.js';
import { micSource } from './audio.js';

export const MODEL_URL = 'oido/modelo-es.tar.gz';
export const MODEL_MB = 40;
const LIB_URL = 'oido/vosk.js';
const VOCAB_URL = 'oido/palabras.txt';      // palabras que conoce el reconocedor (de la más usada a la menos usada)
const FLAG = 'fdp3.voz';
export const voz = signal({ status: 'off', progress: 0, error: null, ready: hasModel(), heard: '' });
const patch = (o) => { voz.value = { ...voz.value, ...o }; };

/** ¿ya se descargó el oído de la voz en este celular? */
export function hasModel() {
  try { return !!(JSON.parse(localStorage.getItem(FLAG) || 'null') || {}).ok; } catch (e) { return false; }
}
export const vozSupported = () => typeof window !== 'undefined' && typeof WebAssembly === 'object' && typeof Worker === 'function' && !!(window.AudioWorkletNode || window.AudioContext);

let libP = null, modelP = null, model = null;
function loadLib() {
  if (window.Vosk) return Promise.resolve(window.Vosk);
  if (!libP) libP = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = LIB_URL; s.async = true;
    s.onload = () => (window.Vosk ? res(window.Vosk) : rej(new Error('No cargó el oído de la voz')));
    s.onerror = () => { libP = null; rej(new Error('No se pudo bajar el oído de la voz (¿sin internet?)')); };
    document.head.appendChild(s);
  });
  return libP;
}
/** baja el modelo mostrando el avance (la primera vez); después el worker lo toma de la memoria del navegador */
async function prefetch(onProgress) {
  const r = await fetch(MODEL_URL, { cache: 'force-cache' });
  if (!r.ok) throw new Error('No se pudo bajar el oído de la voz (' + r.status + ')');
  const total = +r.headers.get('content-length') || MODEL_MB * 1048576;
  if (!r.body || !r.body.getReader) { await r.arrayBuffer(); return; }
  const rd = r.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    got += value.length;
    onProgress && onProgress(Math.min(0.99, got / total));
  }
}
/** las palabras que conoce el reconocedor (para cantar con piezas conocidas las que no conoce). null si no se pudo. */
let vocabP = null;
export function vozVocab() {
  if (!vocabP) vocabP = fetch(VOCAB_URL).then((r) => (r.ok ? r.text() : null)).then((t) => (t ? new Set(t.split('\n').filter(Boolean)) : null)).catch(() => null)
    .then((v) => { if (!v) vocabP = null; return v; });
  return vocabP;
}
/** prepara el oído de la voz (descarga la primera vez). Devuelve el modelo listo. */
export function loadVoz() {
  if (model) return Promise.resolve(model);
  if (modelP) return modelP;
  modelP = (async () => {
    patch({ status: 'loading', error: null, progress: 0 });
    try {
      const V = await loadLib();
      if (!hasModel()) { await prefetch((p) => patch({ progress: p })); vozVocab(); }
      patch({ status: 'preparing', progress: 1 });
      // dirección completa: el reconocedor corre en un worker que no sabe en qué carpeta está la app (/cancionero/)
      const m = await V.createModel(new URL(MODEL_URL, document.baseURI).href, -1);
      model = m;
      localStorage.setItem(FLAG, JSON.stringify({ ok: true, at: Date.now() }));
      patch({ status: 'ready', ready: true });
      return m;
    } catch (e) {
      modelP = null;
      patch({ status: 'error', error: (e && e.message) || 'No se pudo preparar el oído de la voz' });
      throw e;
    }
  })();
  return modelP;
}
/** borra el modelo guardado (para liberar espacio) */
export async function forgetVoz() {
  try { localStorage.removeItem(FLAG); } catch (e) { /* nada */ }
  try { if (model) model.terminate(); } catch (e) { /* nada */ }
  model = null; modelP = null;
  await new Promise((res) => { try { const r = indexedDB.deleteDatabase('/vosk'); r.onsuccess = r.onerror = r.onblocked = () => res(); } catch (e) { res(); } });
  patch({ status: 'off', ready: false, progress: 0 });
}

/* procesador de sonido: pasa el micrófono a 16 kHz (promedio de bloques, con un filtro simple antes) y lo manda
   en trozos de 0,1 s */
const WORKLET = `
class Pcm16 extends AudioWorkletProcessor {
  constructor(o) { super(); this.r = sampleRate / 16000; this.acc = 0; this.n = 0; this.buf = new Float32Array(1600); this.k = 0; this.lp = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    const a = Math.min(1, 16000 / sampleRate * 1.6);
    for (let i = 0; i < ch.length; i++) {
      this.lp += a * (ch[i] - this.lp);
      this.acc += this.lp; this.n++;
      if (this.n >= this.r) {
        this.buf[this.k++] = this.acc / this.n; this.acc = 0; this.n -= this.r;
        if (this.n < 0) this.n = 0;
        if (this.k === this.buf.length) { this.port.postMessage(this.buf.slice(0)); this.k = 0; }
      }
    }
    return true;
  }
}
registerProcessor('pcm16', Pcm16);`;
let workletURL = null;

/**
 * Empieza a reconocer la voz del micrófono (que ya debe estar abierto por audio.js).
 * grammar: frases permitidas (lyrics.grammarFor). Devuelve una función para parar.
 */
export async function startVoz({ grammar, onPartial, onResult }) {
  const m = await loadVoz();
  const ac = audioCtx();
  const src = micSource();
  if (!src) throw new Error('El micrófono no está abierto');
  const rec = new m.KaldiRecognizer(16000, JSON.stringify(grammar));
  rec.setWords(true);
  let t0 = null, sent = 0, alive = true, lastPartial = '';
  const at = (s) => (t0 == null ? performance.now() / 1000 : t0 + s);
  rec.on('partialresult', (msg) => {
    if (!alive) return;
    const p = (msg.result && msg.result.partial) || '';
    if (p === lastPartial) return;
    lastPartial = p;
    if (p) patch({ heard: p });
    onPartial && onPartial(p, performance.now() / 1000);
  });
  rec.on('result', (msg) => {
    if (!alive) return;
    const r = msg.result || {};
    const words = (r.result || []).map((w) => ({ w: w.word, s: at(w.start), e: at(w.end), c: w.conf }));
    lastPartial = '';
    if (r.text) patch({ heard: r.text });
    onResult && onResult(words, r.text || '', performance.now() / 1000);
  });
  rec.on('error', (msg) => console.warn('voz', msg && msg.error));
  let node = null, proc = null;
  const feed = (chunk) => {
    if (!alive) return;
    if (t0 == null) t0 = performance.now() / 1000 - chunk.length / 16000;
    sent += chunk.length;
    try { rec.acceptWaveformFloat(chunk, 16000); } catch (e) { /* nada */ }
  };
  if (ac.audioWorklet && window.AudioWorkletNode) {
    if (!workletURL) workletURL = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await ac.audioWorklet.addModule(workletURL);
    node = new AudioWorkletNode(ac, 'pcm16', { numberOfInputs: 1, numberOfOutputs: 0 });
    node.port.onmessage = (e) => feed(e.data);
    src.connect(node);
  } else {
    // navegadores viejos: ScriptProcessor (se pasa a 16 kHz aquí)
    proc = ac.createScriptProcessor(4096, 1, 1);
    const r = ac.sampleRate / 16000;
    proc.onaudioprocess = (e) => {
      const x = e.inputBuffer.getChannelData(0), n = Math.floor(x.length / r), out = new Float32Array(n);
      for (let i = 0; i < n; i++) { let s = 0; const a = Math.floor(i * r), b = Math.floor((i + 1) * r); for (let j = a; j < b; j++) s += x[j]; out[i] = s / Math.max(1, b - a); }
      feed(out);
    };
    src.connect(proc); proc.connect(ac.destination);
  }
  patch({ status: 'on' });
  return () => {
    alive = false;
    try { node && src.disconnect(node); } catch (e) { /* nada */ }
    try { proc && (src.disconnect(proc), proc.disconnect()); } catch (e) { /* nada */ }
    try { rec.remove(); } catch (e) { /* nada */ }
    patch({ status: voz.value.ready ? 'ready' : 'off', heard: '' });
  };
}
