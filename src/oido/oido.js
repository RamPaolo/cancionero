/* Quien maneja el oído desde la pantalla: abre el micrófono, le pasa el sonido al hilo del oído (worker.js) y avisa en
   qué canción y renglón van. Con teclado por cable no hace falta el micrófono: las notas entran directo al seguidor. */
import { audioCtx } from '../engine/synth.js';
import { openMic, micLevel } from '../engine/audio.js';
import { DT } from '../engine/seguidor.js';
import { Oyente } from '../engine/oyente.js';
import { oidoListo, leer, bajada } from './descarga.js';

const WORKLET = `class P extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1920);this.k=0;this.port.onmessage=(e)=>{if(e.data.port)this.o=e.data.port;if(e.data.fin)this.z=1;};}
process(I){const a=I[0];if(this.z)return false;if(!a||!a.length)return true;const n=a[0].length,c=a.length;for(let i=0;i<n;i++){let s=a[0][i];if(c>1)s=(s+a[1][i])/2;this.b[this.k++]=s;if(this.k===this.b.length){if(this.o){const x=this.b.slice();this.o.postMessage(x,[x.buffer]);}this.k=0;}}return true;}}
registerProcessor('fdp-pcm',P);`;
let wlURL = null, W = null, modelP = null, onW = null;

/** el hilo del oído (uno solo para toda la app: el modelo se prepara una vez) */
function worker() {
  if (!W) {
    W = new Worker(new URL('oido-hilo.js', document.baseURI).href);
    W.onmessage = (e) => {
      const m = e.data;
      if (m.t === 'modelo') { const f = W.res; W.res = null; f && f(m); return; }
      onW && onW(m);
    };
    W.onerror = (e) => { console.warn('oído', e.message); onW && onW({ t: 'error', error: e.message || 'El oído se detuvo' }); };
  }
  return W;
}
/** prepara el modelo de la voz en el hilo (si ya está descargado). Devuelve true si quedó listo */
export function prepararVoz() {
  if (!oidoListo()) return Promise.resolve(false);
  if (!modelP) modelP = (async () => {
    bajada.value = { ...bajada.value, prep: true };
    try {
      const f = await leer(); if (!f) return false;
      const w = worker();
      const r = await new Promise((res) => { w.res = res; w.postMessage({ t: 'modelo', rt: f['motor.wasm'], enc: f['voz.onnx'] }, [f['motor.wasm'], f['voz.onnx']]); });
      window.__voz = { ok: r.ok, ms: r.ms, error: r.error };            // para las pruebas
      if (!r.ok) throw new Error(r.error);
      bajada.value = { ...bajada.value, ms: r.ms };
      return true;
    } catch (e) { modelP = null; bajada.value = { ...bajada.value, error: 'No se pudo preparar: ' + ((e && e.message) || e) }; return false; }
    finally { bajada.value = { ...bajada.value, prep: false }; }
  })();
  return modelP;
}
export function soltarVoz() { if (W) W.terminate(); W = null; modelP = null; }

export class Oido {
  /** d: {songs (tal como están en el cancionero), setlist, medleys, shifts, durs}; onState(r) */
  constructor(d, onState) { this.d = d; this.on = onState; this.alive = true; this.O = null; this.q = []; }
  send(m) { if (this.O) this.local(m); else if (W && this.live) W.postMessage(m); else this.q.push(m); }
  setCurrent(id, tr, pos, inicio) { this.cur = id; this.send({ t: 'actual', id, tr, pos, inicio }); }
  anchor(block, line, oi) { this.send({ t: 'aqui', block, line, oi }); }
  setSetlist(ids, sig) { this.send({ t: 'lista', ids, sig }); }
  /** lo que avisan los celulares del grupo: {canción: cuántos} */
  setVotos(v) { this.send({ t: 'votos', v }); }
  free() { this.send({ t: 'libre' }); }
  /** con el micrófono */
  async startMic({ deviceId, voz = true } = {}) {
    const mic = await openMic({ deviceId });
    if (!this.alive) { mic.close(); return; }
    this.mic = mic; this.dev = deviceId; this.voz = voz;
    const w = worker(), ready = voz && oidoListo();
    if (ready) prepararVoz();                                 // si todavía no está lista, mientras tanto sigue con los acordes
    onW = (m) => {
      if (!this.alive) return;
      if (m.t === 'st') { this.llega(m.r); micLevel(m.r.level); if (!this.sin) this.on(m.r); }      // (sin micrófono se queda el aviso, hasta que vuelva)
      else if (m.t === 'ritmo') { this.onRit && this.onRit(m.r); }
      else if (m.t === 'error') { this.on({ error: m.error }); }
    };
    w.postMessage({ t: 'canciones', ...this.d });
    const p = this.conecta(ready);                            // (lo primero que hace es avisarle al hilo; detrás van los mensajes que esperaban)
    this.live = true; for (const m of this.q) w.postMessage(m); this.q = [];
    await p;
    if (!this.alive) return;
    this.vig = setInterval(() => this.vigila(), 1000); this.mira = () => { this.anda = performance.now(); this.vigila(); }; document.addEventListener('visibilitychange', this.mira);
    return ready;
  }
  /** del micrófono abierto al hilo del oído */
  async conecta(ready) {
    const ac = audioCtx(), ch = new MessageChannel(), mic = this.mic;
    W.postMessage({ t: 'empieza', sr: ac.sampleRate, voz: ready, port: ch.port1 }, [ch.port1]);
    if (ac.audioWorklet) {
      if (!wlURL) wlURL = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
      if (!ac.__fdp) { await ac.audioWorklet.addModule(wlURL); ac.__fdp = true; }
      if (!this.alive) return;
      const n = new AudioWorkletNode(ac, 'fdp-pcm', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      n.port.postMessage({ port: ch.port2 }, [ch.port2]);
      const g = ac.createGain(); g.gain.value = 0;              // conectado (en silencio) para que el navegador lo mantenga andando
      mic.src.connect(n); n.connect(g); g.connect(ac.destination);
      this.node = { stop() { try { n.port.postMessage({ fin: 1 }); mic.src.disconnect(n); n.disconnect(); g.disconnect(); } catch (e) { /* nada */ } } };
    } else {
      const n = ac.createScriptProcessor(2048, 1, 1); n.onaudioprocess = (e) => { const x = new Float32Array(e.inputBuffer.getChannelData(0)); ch.port2.postMessage(x, [x.buffer]); };
      mic.src.connect(n); n.connect(ac.destination);
      this.node = { stop() { try { mic.src.disconnect(n); n.disconnect(); } catch (e) { /* nada */ } } };
    }
  }
  llega(r) {
    this.ult = performance.now(); if (!r.hay) return;                                       // (recién abierto: todavía no midió nada)
    if (r.level > -150) { this.suena = true; this.nada = 0; this.desde = null; }          // (un micrófono de verdad nunca da cero puro)
    else { if (this.desde == null) this.desde = r.at; this.nada = r.at - this.desde; }
  }
  /** Una llamada, otra app o un audífono que se conecta pueden quitarle el micrófono en plena canción, y la pantalla se quedaría
      pegada sin que nadie se entere. Cada segundo se fija; si pasó, avisa y lo vuelve a abrir sola. */
  async vigila() {
    if (!this.alive || this.abre || document.visibilityState !== 'visible') return;
    const ac = audioCtx(), now = performance.now(), tr = this.mic.track;                    // (audioCtx ya lo despierta si se durmió)
    if (ac.currentTime !== this.reloj) { this.reloj = ac.currentTime; this.anda = now; }
    const murio = !tr || tr.readyState === 'ended', mal = murio || (tr.muted && now - this.ult > 3000) || this.nada > 4 || now - this.anda > 2500;
    if (!mal) { if (this.sin && this.suena) { this.sin = false; this.prox = 0; this.on({ mic: true }); } return; }
    if (!this.sin) { this.sin = true; this.on({ mic: false }); }
    if (now < (this.prox || 0)) return;
    this.prox = now + (murio ? 3000 : 10000); this.abre = true;
    try {
      if (this.node) this.node.stop();
      this.mic.close(); this.node = null;
      const mic = await openMic({ deviceId: this.dev });
      if (!this.alive) { mic.close(); return; }
      this.mic = mic; this.suena = false; this.nada = 0; this.desde = null; this.anda = performance.now();
      await this.conecta(this.voz && oidoListo());
    } catch (e) { /* todavía no se puede: se vuelve a intentar */ }
    this.abre = false;
  }
  /** el oído de la voz terminó de bajar mientras escuchaba: se suma sin cortar la canción */
  conVoz() { if (this.live && W && this.mic) { W.postMessage({ t: 'convoz' }); prepararVoz(); } }
  /** con el teclado por cable: notas() devuelve las teclas apretadas [números MIDI] */
  startMidi(notas, makeLib) {
    const O = this.O = new Oyente({ library: makeLib(), setlist: this.d.setlist, medleys: this.d.medleys, shifts: this.d.shifts, durs: this.d.durs, otras: this.d.otras });
    for (const m of this.q) this.local(m); this.q = [];
    let last = performance.now(), n = 0, held = 0;
    this.iv = setInterval(() => {
      const now = performance.now(); let k = Math.min(12, Math.round((now - last) / (DT * 1000)));
      if (k < 1) return;
      last += k * DT * 1000; if (now - last > 400) last = now;
      const ks = notas(); let C = null;
      if (ks.length) { held = 0; const c = new Float32Array(12); let s = 0; for (const x of ks) c[((x % 12) + 12) % 12] = 1; for (const v of c) s += v; s = Math.sqrt(s); for (let i = 0; i < 12; i++) c[i] /= s; C = O.moldes.score(c).slice(); } else held += k;
      for (; k > 0; k--) O.oye({ C, level: held > 45 ? -100 : -20 });
      if (++n % 2 === 0) this.on({ ...O.ver([], 1, false), level: ks.length ? -20 : -90 });
    }, DT * 1000);
  }
  local(m) {
    const O = this.O;
    if (m.t === 'actual') O.actual(m.id, m.tr || 0, m.pos, m.inicio); else if (m.t === 'aqui') O.aqui(m.block, m.line, m.oi); else if (m.t === 'lista') O.ponLista(m.ids, m.sig); else if (m.t === 'votos') O.votan(m.v); else if (m.t === 'libre') O.libre();
  }
  /** lo que se aprendió del compás de la canción: {id, d: {renglón: segundos}} */
  ritmo() {
    if (this.O) return Promise.resolve(this.O.ritmo());
    if (!this.live || !W) return Promise.resolve(null);
    return new Promise((res) => { const t = setTimeout(() => res(null), 400); this.onRit = (r) => { clearTimeout(t); res(r); }; W.postMessage({ t: 'ritmo' }); });
  }
  stop() {
    this.alive = false; clearInterval(this.iv); clearInterval(this.vig); if (this.mira) document.removeEventListener('visibilitychange', this.mira);
    if (this.node) this.node.stop();
    if (W && this.live) W.postMessage({ t: 'para' });
    if (this.mic) this.mic.close();
  }
}
