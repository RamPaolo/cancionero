/* El oído completo: junta el oído de los ACORDES (tracker.js: piano, guitarra, la banda) y el oído de la LETRA
   (lyrics.js: lo que se canta, también a capela), como lo haría una persona que conoce las canciones:
   - Primero se fija si suenan instrumentos o solo voces. Una voz sola (o todos cantando la misma melodía) hace UNA
     nota a la vez, y por sus armónicos parece un acorde: el oído de los acordes se confunde y cree oír otra canción.
     Entonces, con voces solas, los acordes esperan y manda la letra. Cuando vuelven los instrumentos, los acordes
     siguen desde donde va la letra.
   - Con instrumentos, si se entienden palabras de la canción, manda la letra: dice en qué renglón van (distingue
     estrofas con los mismos acordes) y en qué canción (aunque nadie la elija). El de los acordes se pone en ese lugar.
   - Si no hay palabras (intro, solo instrumental, mucho ruido, o el oído de la voz no está descargado), siguen los
     acordes como siempre.
   - El cambio de canción lo decide quien tenga más pruebas, sin temblar.
   Mismo resultado que el seguidor de acordes (song, pos, status, suggest, options) más «src» (letra|acordes),
   «voz» (true: solo voces) y lo último que entendió («heardText»). */
import { SongTracker } from './tracker.js';
import { LyricFollower } from './lyrics.js';

export class Oido {
  constructor({ library = [], setlist = [], medleys = {}, opts = {} } = {}) {
    this.ch = new SongTracker({ library, setlist, medleys, opts });
    this.ly = new LyricFollower({ library, setlist, medleys, opts: opts.lyr || {} });
    // fresh: segundos que vale una palabra (voces solas); con instrumentos la letra manda solo si es reciente (freshAcc),
    // segura del renglón (confAcc) y de la canción (eAcc); para cambiarle la canción a los acordes, eOverride
    this.o = { fresh: 6, freshAcc: 4, confAcc: 0.5, eAcc: 6, eOverride: 10, reanchor: false, nudge: 0.3, nudgeAfter: 8, soloIn: 1.9, soloOut: 2.5, win: 40, ...opts };
    this.C = null; this.L = null; this.t0 = null;
    this.heardText = ''; this.heardAt = -1e9;
    this.dis = null;            // desde cuándo no coinciden letra y acordes (para corregir a los acordes)
    this.cur = null;
    this.pw = [];               // cuántas notas a la vez en los últimos 2 s (solo cuadros con sonido)
    this.solo = false;          // ¿solo voces (sin instrumentos)?
  }
  setSetlist(ids) { this.ch.setSetlist(ids); this.ly.setSetlist(ids); }
  setJoin(join) { this.ly.setJoin(join); }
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
  /** ¿solo voces? (con un margen para no cambiar a cada rato) */
  polyphony(obs) {
    if (obs.src === 'midi' || obs.npc == null) { this.solo = false; return; }
    // solo cuadros con alguna nota clara (un acorde que se apaga o un golpe sin nota no dicen nada)
    this.pw.push(obs.loud && obs.npc > 0 ? obs.npc : -1);
    if (this.pw.length > this.o.win) this.pw.shift();
    let n = 0, s = 0;
    for (const v of this.pw) if (v >= 0) { n++; s += v; }
    if (n < this.o.win * 0.3) return;                     // casi silencio: se queda como estaba
    const m = s / n;
    if (!this.solo && m < this.o.soloIn) this.solo = true;
    else if (this.solo && m > this.o.soloOut) { this.solo = false; this.resync = true; }
  }
  /** un cuadro de lo que suena (acordes), cada 50 ms */
  push(obs, t = this.now()) {
    this.polyphony(obs);
    // con voces solas el de acordes espera (no se deja engañar por los armónicos de la voz)
    if (!this.solo) this.C = this.ch.push(obs);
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
  /** cuándo entendió la última palabra que encaja en la canción de la letra */
  lastWordT() {
    const L = this.L;
    const h = L && this.ly.trk && this.ly.trk.id === L.song ? this.ly.trk.h : null;
    return h && h.length ? h[h.length - 1].t : -1e9;
  }
  /** ¿la letra está mandando? (palabras recientes que encajan en la canción) */
  lyricsActive(t) {
    const L = this.L;
    if (!L || !L.song || !L.shown) return false;
    return t - this.lastWordT() < this.o.fresh && this.ly.cur && this.ly.cur.E > 3;
  }
  /** con instrumentos la voz se entiende peor (el reconocedor a veces «oye» palabras que no son): la letra manda solo
      si lo que entendió es reciente y seguro, y no le cambia la canción a los acordes sin muchas pruebas */
  lyricsLead(t, C) {
    const L = this.L, S = this.ly.cur, o = this.o;
    if (!L || !L.song || !L.shown || !S || S.id !== L.song) return false;
    if (t - this.lastWordT() > o.freshAcc || L.conf < o.confAcc || S.E < o.eAcc) return false;
    if (C && C.song && C.status === 'following' && C.song.id !== L.song && S.E < o.eOverride) return false;
    return true;
  }
  /** el de acordes se pone en la canción y el renglón de la letra */
  syncChords(L) {
    const id = L.song;
    if (!this.ch.cur || this.ch.cur.id !== id) {
      const h = this.ch.hyps.filter((x) => x.id === id).sort((a, b) => b.E - a.E)[0];
      this.ch.setCurrent(id, h ? h.tr : 0, { block: L.shown.block, line: L.shown.line });
    } else this.ch.anchor(L.shown.block, L.shown.line);
  }
  fromLyrics(base, t, status) {
    const L = this.L;
    const C2 = this.ch.cur && this.ch.cur.id === L.song ? this.ch.cur : null;
    this.cur = L.song;
    return {
      ...base, song: { id: L.song, tr: C2 ? C2.tr : 0 }, pos: { block: L.shown.block, line: L.shown.line, seg: base.segOk || null, oi: L.shown.oi },
      status, src: 'letra', conf: L.conf, fit: Math.max(base.fit || 0, Math.min(12, (this.ly.cur ? this.ly.cur.E : 0) / 3)),
      suggest: null, options: null,
    };
  }
  fuse(t) {
    if (this.L) this.L = this.ly.decide(t) || this.L;
    const C = this.C, L = this.L;
    const lyr = this.lyricsActive(t);
    const heardText = t - this.heardAt < 4 ? this.heardText : '';
    if (this.solo) {
      // voces solas: manda la letra (si ya sabe la canción); los acordes quedan listos en ese lugar
      const base = { t, status: 'searching', song: null, pos: null, conf: 0, cands: [], heardText, voz: true, src: 'letra' };
      if (L && L.song && L.shown) {
        if (!this.ch.cur || this.ch.cur.id !== L.song) this.syncChords(L);
        return { ...this.fromLyrics(base, t, lyr ? 'following' : 'unsure'), voz: true };
      }
      return base;
    }
    if (this.resync) {
      // vuelven los instrumentos: los acordes siguen desde donde va la letra
      this.resync = false;
      if (L && L.song && L.shown) this.syncChords(L);
    }
    const base = C ? { ...C } : { t, status: 'searching', song: null, pos: null, conf: 0, cands: [] };
    base.heardText = heardText;
    if (this.lyricsLead(t, C)) {
      // la letra manda: canción y renglón
      if (!this.ch.cur || this.ch.cur.id !== L.song) this.syncChords(L);
      // si los acordes dicen otro renglón por un rato, se corrigen (la letra sabe qué estrofa es)
      const cp = C && C.song && C.song.id === L.song ? C.pos : null;
      if (cp && (cp.line !== L.shown.line) && L.conf > 0.45 && this.o.reanchor) {
        if (!this.dis) this.dis = t;
        if (t - this.dis > 1.2) { this.ch.anchor(L.shown.block, L.shown.line); this.dis = null; }
      } else this.dis = null;
      base.segOk = cp && cp.line === L.shown.line ? cp.seg : null;
      const r = this.fromLyrics(base, t, 'following');
      delete r.segOk;
      return r;
    }
    // sin letra: los acordes (y la letra se pone donde dicen los acordes, para estar lista cuando vuelvan las palabras),
    // salvo que la letra esté muy segura de su canción hace poco
    const lyStrong = this.ly.cur && this.ly.cur.E > 6 && t - this.lastWordT() < 12;
    if (C && C.song && C.status === 'following' && (!this.ly.cur || this.ly.cur.id !== C.song.id)) {
      if (!lyStrong) this.ly.setCurrent(C.song.id, C.pos ? { block: C.pos.block, line: C.pos.line, oi: C.pos.oi } : null);
    } else if (C && C.pos && C.status === 'following' && this.ly.cur && this.ly.cur.id === C.song.id && t - this.lastWordT() > this.o.nudgeAfter && (!this.lastNudge || this.lastNudge.line !== C.pos.line || this.lastNudge.oi !== C.pos.oi)) {
      // hace rato que no se entiende la letra: se acerca a donde dicen los acordes (sin borrar lo que sabía)
      this.ly.nudge(C.pos.block, C.pos.line, C.pos.oi, this.o.nudge); this.lastNudge = { line: C.pos.line, oi: C.pos.oi };
    }
    this.cur = C && C.song ? C.song.id : this.cur;
    return { ...base, src: C && C.song ? 'acordes' : null };
  }
  heardChord() { return this.ch.heardChord(); }
}
