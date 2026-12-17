/* El oído completo: junta el oído de los ACORDES (tracker.js: piano, guitarra, la banda) y el oído de la LETRA
   (lyrics.js: lo que se canta, también a capela), como lo haría una persona que conoce las canciones:
   - Si se entienden palabras de la canción, manda la letra: dice en qué renglón van (distingue estrofas con los mismos
     acordes) y en qué canción (aunque nadie la elija). El de los acordes se pone en ese mismo lugar.
   - Si no hay palabras (intro, solo instrumental, mucho ruido, o el oído de la voz no está descargado), siguen los
     acordes como siempre.
   - El cambio de canción lo decide quien tenga más pruebas, sin temblar.
   Mismo resultado que el seguidor de acordes (song, pos, status, suggest, options) más «src» (letra|acordes) y lo
   último que entendió («heardText»). */
import { SongTracker } from './tracker.js';
import { LyricFollower } from './lyrics.js';

export class Oido {
  constructor({ library = [], setlist = [], medleys = {}, opts = {} } = {}) {
    this.ch = new SongTracker({ library, setlist, medleys, opts });
    this.ly = new LyricFollower({ library, setlist, medleys, opts: opts.lyr || {} });
    this.o = { fresh: 6, ...opts };
    this.C = null; this.L = null; this.t0 = null;
    this.heardText = ''; this.heardAt = -1e9;
    this.dis = null;            // desde cuándo no coinciden letra y acordes (para corregir a los acordes)
    this.cur = null;
  }
  setSetlist(ids) { this.ch.setSetlist(ids); this.ly.setSetlist(ids); }
  lock(v) { this.ch.lock(v); }
  /** quien dirige eligió la canción (y el tono) */
  setCurrent(id, tr = 0, pos) {
    this.ch.setCurrent(id, tr, pos);
    this.ly.setCurrent(id, pos);
    this.cur = id;
    return true;
  }
  /** «vamos aquí» */
  anchor(block, line, oi) { this.ch.anchor(block, line); this.ly.anchor(block, line, oi); }
  /** reloj común (segundos) */
  now() { return typeof performance !== 'undefined' ? performance.now() / 1000 : Date.now() / 1000; }
  /** un cuadro de lo que suena (acordes), cada 50 ms */
  push(obs, t = this.now()) {
    this.C = this.ch.push(obs);
    return this.fuse(t);
  }
  /** lo que va entendiendo el reconocedor de voz (texto parcial) */
  partial(text, t = this.now()) {
    if (text) { this.heardText = text; this.heardAt = t; }
    this.L = this.ly.partial(text, t);
    return this.fuse(t);
  }
  /** frase terminada (palabras con tiempos) */
  result(words, text, t = this.now()) {
    if (text) { this.heardText = text; this.heardAt = t; }
    this.L = this.ly.result(words, t);
    return this.fuse(t);
  }
  /** ¿la letra está mandando? (palabras recientes que encajan en la canción) */
  lyricsActive(t) {
    const L = this.L;
    if (!L || !L.song || !L.shown) return false;
    const h = this.ly.trk && this.ly.trk.id === L.song ? this.ly.trk.h : null;
    const last = h && h.length ? h[h.length - 1].t : -1e9;
    return t - last < this.o.fresh && this.ly.cur && this.ly.cur.E > 3;
  }
  fuse(t) {
    if (this.L) this.L = this.ly.decide(t) || this.L;
    const C = this.C, L = this.L;
    const lyr = this.lyricsActive(t);
    const base = C ? { ...C } : { t, status: 'searching', song: null, pos: null, conf: 0, cands: [] };
    base.heardText = t - this.heardAt < 4 ? this.heardText : '';
    if (lyr) {
      // la letra manda: canción y renglón
      const id = L.song;
      const chId = this.ch.cur && this.ch.cur.id;
      if (chId !== id) {
        // los acordes se ponen en la misma canción (en el tono que mejor le iba, si lo tenía)
        const h = this.ch.hyps.filter((x) => x.id === id).sort((a, b) => b.E - a.E)[0];
        this.ch.setCurrent(id, h ? h.tr : 0, { block: L.shown.block, line: L.shown.line });
      }
      const C2 = this.ch.cur;
      // si los acordes dicen otro renglón por un rato, se corrigen (la letra sabe qué estrofa es)
      const cp = C && C.pos;
      if (cp && (cp.line !== L.shown.line) && L.conf > 0.45) {
        if (!this.dis) this.dis = t;
        if (t - this.dis > 1.2) { this.ch.anchor(L.shown.block, L.shown.line); this.dis = null; }
      } else this.dis = null;
      const seg = cp && cp.line === L.shown.line ? cp.seg : null;
      this.cur = id;
      return {
        ...base, song: { id, tr: C2 ? C2.tr : 0 }, pos: { block: L.shown.block, line: L.shown.line, seg, oi: L.shown.oi },
        status: 'following', src: 'letra', conf: L.conf, fit: Math.max(base.fit || 0, Math.min(12, this.ly.cur.E / 3)),
        suggest: null, options: null,
      };
    }
    // sin letra: los acordes (y la letra se pone donde dicen los acordes, para estar lista cuando vuelvan las palabras)
    if (C && C.song && (!this.ly.cur || this.ly.cur.id !== C.song.id)) this.ly.setCurrent(C.song.id, C.pos ? { block: C.pos.block, line: C.pos.line, oi: C.pos.oi } : null);
    else if (C && C.pos && C.status === 'following' && (!this.lastNudge || this.lastNudge.line !== C.pos.line || this.lastNudge.oi !== C.pos.oi)) {
      this.ly.nudge(C.pos.block, C.pos.line, C.pos.oi, 0.5); this.lastNudge = { line: C.pos.line, oi: C.pos.oi };
    }
    this.cur = C && C.song ? C.song.id : this.cur;
    return { ...base, src: C && C.song ? 'acordes' : null };
  }
  heardChord() { return this.ch.heardChord(); }
}
