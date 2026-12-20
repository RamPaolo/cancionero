/* «Guardar lo que oyó»: graba el sonido del micrófono mientras la app escucha, junto con lo que la app entendió
   (canción, parte, seguridad) momento a momento. Se entrega en un .zip para mandarlo y mejorar el reconocimiento. */
import { micStream } from './audio.js';
import { makeZip } from '../lib/zip.js';

export class Recorder {
  constructor(meta = {}) {
    this.meta = { ...meta, inicio: new Date().toISOString(), app: typeof __APPV__ !== 'undefined' ? __APPV__ : '', equipo: navigator.userAgent };
    this.events = []; this.chunks = []; this.partes = []; this.t0 = performance.now(); this.last = '';
    this.tryStart();
  }
  tryStart(n = 0) {
    const ms = micStream();
    if (!ms) { if (n < 40) this.tm = setTimeout(() => this.tryStart(n + 1), 250); return; }
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    const type = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
    try {
      this.mr = new MediaRecorder(ms, type ? { mimeType: type, audioBitsPerSecond: 96000 } : undefined);
      this.mr.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.mr.start(1000);
      this.t0 = performance.now();
    } catch (e) { this.error = String(e && e.message || e); }
  }
  /** el micrófono se volvió a abrir: lo que sigue va en otro archivo (sonido-2…), anotando en qué segundo empieza */
  sigue() {
    if (!this.mr) return;
    const mr = this.mr, parte = { chunks: this.chunks, mime: mr.mimeType || 'audio/webm' }; this.partes.push(parte);
    mr.ondataavailable = (e) => { if (e.data && e.data.size) parte.chunks.push(e.data); };
    try { if (mr.state !== 'inactive') mr.stop(); } catch (e) { /* ya estaba parado */ }
    const t0 = this.t0; this.chunks = []; this.mr = null; this.tryStart(); this.t0 = t0; this.mark('el micrófono se volvió a abrir: sonido-' + (this.partes.length + 1) + ' empieza aquí');
  }
  log(r) {
    if (!r) return;
    const k = [r.status, r.song && r.song.id, r.pos && r.pos.block, r.pos && r.pos.line, r.pos && r.pos.oi, r.src, r.nivel, (r.cand || []).map((c) => c.id).join(), r.oye].join('|');
    if (k === this.last) return;
    this.last = k;
    this.events.push({ t: +((performance.now() - this.t0) / 1000).toFixed(2), estado: r.status, cancion: r.song ? r.song.id : null, tono: r.song ? r.song.tr || 0 : 0,
      parte: r.pos ? r.pos.block : null, renglon: r.pos ? r.pos.line : null, vez: r.pos ? r.pos.oi : null, seguridad: r.sure != null ? r.sure : null,
      reloj: r.at != null ? +r.at.toFixed(2) : null, guia: r.src || null, entiende: r.det != null ? +r.det.toFixed(2) : null, nivel: r.nivel, duda: r.cand && r.cand.length ? r.cand : undefined, segCancion: r.cs != null ? +r.cs.toFixed(2) : undefined, calza: r.f != null ? +r.f.toFixed(2) : undefined, voz: r.voz || undefined, suena: r.tono || undefined, oye: r.oye || '', ms: r.ms || undefined, saltos: r.slow || undefined });
  }
  mark(text) { this.events.push({ t: +((performance.now() - this.t0) / 1000).toFixed(2), nota: text }); }
  async finish(name = 'grabacion') {
    clearTimeout(this.tm);
    if (this.mr && this.mr.state !== 'inactive') {
      await new Promise((res) => { this.mr.onstop = res; try { this.mr.stop(); } catch (e) { res(); } });
    } else await new Promise((res) => setTimeout(res, 80));                    // (si el micrófono ya se cerró, el último pedazo viene en camino)
    const ext = (mime) => (/mp4/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm'), sonidos = [];
    for (const p of [...this.partes, { chunks: this.chunks, mime: (this.mr && this.mr.mimeType) || 'audio/webm' }]) {
      const data = new Uint8Array(await new Blob(p.chunks, { type: p.mime }).arrayBuffer());
      if (data.length) sonidos.push({ name: 'sonido' + (sonidos.length ? '-' + (sonidos.length + 1) : '') + '.' + ext(p.mime), data });
    }
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const safe = String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 40);
    const files = [{ name: 'registro.json', data: JSON.stringify({ ...this.meta, fin: new Date().toISOString(), error: this.error || null, eventos: this.events }, null, 1) }];
    files.unshift(...sonidos);
    const blob = makeZip(files);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'lo-que-oyo-' + safe + '-' + stamp + '.zip';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
}
