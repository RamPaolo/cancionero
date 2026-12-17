// Simulador de una misa/reunión para probar el seguidor: genera «lo que oye el celular» cuadro a cuadro
// (acordes con notas que faltan, notas de la voz, ruido, silencios, gente hablando) y la verdad para comparar.
import fs from 'fs';
import { buildModel, lineRepeat } from '../src/lib/song.js';
import { chordOf, chordPcs, mod12 } from '../src/lib/music.js';
import { SongTracker } from '../src/engine/tracker.js';

const book = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url)));
export const SONGS = book.songs.filter((s) => !s.draft);
export const MODELS = new Map(SONGS.map((s) => [s.id, buildModel(s)]));

let seed = 12345;
export const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
export const setSeed = (s) => { seed = s; };
const syl = (t) => ((t || '').match(/[aeiouáéíóúü]+/gi) || []).length;

/** interpretación de una canción: lista de {tok, block, line, dur} siguiendo el orden (con variaciones) */
export function perform(id, { tr = 0, tempo = 1, skipBlock = null, extraChorus = 0, startAtChorus = false } = {}) {
  const m = MODELS.get(id);
  let order = m.order.slice();
  if (skipBlock != null) order = order.filter((b, k) => !(b === skipBlock && k > 0));
  if (startAtChorus) { const c = m.blocks.find((b) => b.kind === 'coro'); if (c) order = [c.id, ...order]; }
  if (extraChorus) { const c = m.blocks.find((b) => b.kind === 'coro'); if (c) for (let k = 0; k < extraChorus; k++) order.push(c.id); }
  const out = [];
  const spsyl = 0.3 * tempo;
  for (const bid of order) {
    const b = m.blocks[bid];
    let group = [];
    for (const li of b.lines) {
      const l = m.lines[li];
      const evs = [];
      let lastEv = out.length ? out[out.length - 1] : null;
      for (const s of l.segs || []) {
        if (s.c != null && chordOf(s.c)) { const e = { tok: s.c, block: bid, line: li, syl: l.type === 'instr' ? 3 : syl(s.t) }; evs.push(e); lastEv = e; }
        else if (evs.length) evs[evs.length - 1].syl += syl(s.t);
        else if (lastEv) lastEv.syl += syl(s.t);
      }
      group.push(evs);
      const rep = l.type === 'instr' ? 1 : lineRepeat(l);
      const flat = (g) => g.flat().map((e) => ({ ...e }));
      if (rep > 1) { for (let r = 0; r < rep; r++) out.push(...flat(group)); group = []; }
    }
    out.push(...group.flat().map((e) => ({ ...e })));
  }
  for (const e of out) e.dur = Math.max(0.5, (e.syl * spsyl + 0.35) * (0.85 + rnd() * 0.3));
  return out.map((e) => ({ ...e, tr }));
}

/** cuadros de 50 ms de una interpretación (con verdad) */
export function frames(perf, { id, noise = 0.15, miss = 0.15, voice = 0.5, src = 'mic' }) {
  const out = [];
  for (const e of perf) {
    const c = chordOf(e.tok);
    const pcs = chordPcs({ ...c, bass: null }).map((p) => mod12(p + e.tr));
    const bass = mod12((c.bass != null ? c.bass : c.root) + e.tr);
    const n = Math.round(e.dur / 0.05);
    for (let k = 0; k < n; k++) {
      const P = new Float32Array(12);
      for (const p of pcs) if (rnd() > miss) P[p] = 0.55 + rnd() * 0.45;
      if (rnd() < noise) P[Math.floor(rnd() * 12)] = Math.max(P[Math.floor(rnd() * 12)], 0.3 + rnd() * 0.35);
      if (rnd() < voice) { const p = pcs[Math.floor(rnd() * pcs.length)]; const step = [0, 2, 4, 5, 7, 9][Math.floor(rnd() * 6)]; const vp = mod12(pcs[0] + step); P[vp] = Math.max(P[vp], 0.4 + rnd() * 0.3); }
      const hasBass = rnd() < 0.7;
      out.push({ obs: { pcs: P, bass: hasBass ? bass : -1, bassConf: hasBass ? 0.6 : 0, loud: true, tonal: true, src }, truth: { id, block: e.block, line: e.line } });
    }
  }
  return out;
}
export function silence(sec, talk = false) {
  const out = [];
  for (let k = 0; k < sec / 0.05; k++) {
    const P = new Float32Array(12);
    if (talk) for (let p = 0; p < 12; p++) P[p] = rnd() * 0.35;
    out.push({ obs: { pcs: P, bass: -1, bassConf: 0, loud: talk, tonal: false, src: 'mic' }, truth: { id: null } });
  }
  return out;
}
export function makeTracker(setlist, opts) {
  const lib = SONGS.map((s) => ({ id: s.id, model: MODELS.get(s.id), section: s.section }));
  return new SongTracker({ library: lib, setlist, opts });
}
/** corre una escena y mide: ¿acertó la canción? ¿la parte? ¿el renglón? ¿cuánto tardó en reconocer? */
export function run(tracker, fr, { warm = 5 } = {}) {
  let songOk = 0, songN = 0, blockOk = 0, blockN = 0, lineOk = 0, lineNear = 0;
  let curTruth = null, since = 0, idTimes = [], found = false, lastSong = null, falseSw = 0;
  let lead = 0, lag = 0, back = 0, frN = 0, prevShown = null, secs = 0;
  for (const f of fr) {
    const r = tracker.push(f.obs);
    const sid = r.song ? r.song.id + '|' + r.song.tr : null;
    if (sid !== lastSong) { if (sid && f.truth.id && r.song.id !== f.truth.id) falseSw++; lastSong = sid; }
    const t = f.truth;
    if (t.id !== curTruth) { curTruth = t.id; since = 0; found = false; }
    since += 0.05;
    if (!t.id) continue;
    if (!found && r.song && r.song.id === t.id) { found = true; idTimes.push(since); }
    if (since < warm) continue;
    songN++;
    if (r.song && r.song.id === t.id) {
      songOk++;
      if (r.pos) {
        blockN++;
        const m = MODELS.get(t.id);
        if (r.pos.block === t.block || m.blocks[r.pos.block].text === m.blocks[t.block].text) blockOk++;
        if (r.pos.line === t.line) lineOk++;
        if (Math.abs(r.pos.line - t.line) <= 1) lineNear++;
        frN++;
        if (r.pos.block === t.block) { if (r.pos.line > t.line) lead++; else if (r.pos.line < t.line) lag++; }
        // saltos hacia atrás dentro de la misma vez de una parte (lo que se ve como «se atrasa / tiembla»)
        // (solo cuenta si de verdad no se volvió atrás: los «(x2)» sí vuelven)
        if (prevShown && prevShown.id === r.song.id && prevShown.oi === r.pos.oi && r.pos.line < prevShown.line && !(prevShown.tb === t.block && t.line < prevShown.tl)) back++;
        prevShown = { id: r.song.id, oi: r.pos.oi, line: r.pos.line, tb: t.block, tl: t.line };
      }
    }
  }
  return { song: songOk / (songN || 1), block: blockOk / (blockN || 1), line: lineOk / (blockN || 1), lineNear: lineNear / (blockN || 1), idTimes, falseSw,
    lead: lead / (frN || 1), lag: lag / (frN || 1), backPerMin: back / Math.max(0.1, frN * 0.05 / 60) };
}
