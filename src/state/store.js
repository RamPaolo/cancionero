/* Estado de la app (señales de Preact): ajustes, cancionero, repertorios y avance de práctica.
   Todo se guarda en este equipo (localStorage, claves «fdp3.»); el cancionero oficial viene de cancionero.json. */
import { signal, computed, effect, batch } from '@preact/signals';
import { buildModel, searchText, niceTitle } from '../lib/song.js';
import { hash32, uid } from '../lib/util.js';

const NS = 'fdp3.';
export function load(key, def) {
  try { const v = localStorage.getItem(NS + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
}
export function save(key, val) {
  try { localStorage.setItem(NS + key, JSON.stringify(val)); return true; } catch (e) { console.warn('no se pudo guardar', key, e); return false; }
}
const persisted = (key, def) => {
  const s = signal(load(key, def));
  let first = true;
  effect(() => { const v = s.value; if (first) { first = false; return; } save(key, v); });
  return s;
};

/* ---------------- Ajustes ---------------- */
export const DEFAULTS = {
  theme: 'auto', notation: 'en', instrument: 'guitarra', lyricScale: 1, sheetScale: 1, readerChords: false,
  name: '', role: null, leftHanded: false, appSound: true, midiIn: '', showDiagrams: true, pianoView: 'teclado',
  pianoPart: 'acordes', keepAwake: true, liveFollow: true, introSeen: false, brokerOverride: null,
};
export const settings = persisted('settings', DEFAULTS);
export const setting = (k) => (settings.value[k] === undefined ? DEFAULTS[k] : settings.value[k]);
export const setSetting = (k, v) => { settings.value = { ...settings.value, [k]: v }; };
effect(() => {
  const t = settings.value.theme || 'auto';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
});

/* ---------------- Quién manda: el encargado (Paolo) y los demás ----------------
   El encargado es el equipo que tiene la clave de GitHub del repositorio (comprobada). Solo él cambia el cancionero
   para todos; los demás leen, cantan, practican y proponen. */
export const admin = persisted('admin', null);             // {owner, repo, branch, token, login, ok, auto, at}
export const isAdmin = computed(() => !!(admin.value && admin.value.ok && admin.value.token));
export function deviceId() {
  let d = load('dev', null);
  if (!d) { d = 'd' + uid(10); save('dev', d); }
  return d;
}
/* ---------------- Cancionero ---------------- */
export const book = signal(load('book', null));          // cancionero oficial (copia guardada)
export const userSongs = persisted('songs', {});        // id → canción editada o nueva en este equipo ({deleted:true} = oculta)
export const bookMeta = computed(() => (book.value && book.value.book) || { name: 'Fuego de Pentecostés', subtitle: 'Renovación Carismática Católica' });
export const groupInfo = persisted('group', {});        // datos del grupo editados aquí (contacto, etc.)
export const credits = computed(() => ({ ...bookMeta.value, ...groupInfo.value, contact: { ...(bookMeta.value.contact || {}), ...(groupInfo.value.contact || {}) } }));
export const sections = computed(() => (book.value && book.value.sections) || []);
export const massParts = computed(() => (book.value && book.value.mass) || []);

export const songs = computed(() => {
  const base = (book.value && book.value.songs) || [];
  // solo el encargado tiene cambios propios; en los demás celulares se ve siempre el cancionero oficial
  const over = isAdmin.value ? userSongs.value : {};
  const out = [];
  const seen = new Set();
  for (const s of base) {
    seen.add(s.id);
    const o = over[s.id];
    if (o && o.deleted) continue;
    out.push(o ? { ...s, ...o, edited: true, official: true } : { ...s, official: true });
  }
  for (const id in over) if (!seen.has(id) && !over[id].deleted) out.push({ ...over[id], mine: true });
  return out;
});
export const songById = computed(() => {
  const m = new Map();
  for (const s of songs.value) m.set(s.id, s);
  return m;
});
const modelCache = new Map();
/** modelo de una canción (renglones, bloques, orden), con caché por versión del texto */
export function modelOf(song) {
  if (!song) return null;
  const k = song.id + ':' + hash32(String(song.src) + '|' + (song.key || ''));
  let m = modelCache.get(k);
  if (!m) { m = buildModel(song); modelCache.set(k, m); if (modelCache.size > 400) modelCache.delete(modelCache.keys().next().value); }
  return m;
}
export const searchIndex = computed(() => songs.value.map((s) => ({ s, t: searchText(s) })));
export const displayTitle = (s) => niceTitle(s.title);
/* El número de cada canción es el del cancionero impreso («15», «A»), NUNCA el puesto que ocupa en una lista: así se
   encuentra rápido en los cancioneros de papel. Las de la misa se numeran dentro de su parte («Entrada 1»). */
export const songNum = (s) => (s && s.num != null && String(s.num).trim() !== '' ? String(s.num).trim() : '');
export const numTitle = (s) => (songNum(s) ? songNum(s) + '. ' : '') + displayTitle(s);
export const songRef = (s) => {
  if (!s) return '';
  const p = s.mass && s.mass.length ? massParts.value.find((x) => x.id === s.mass[0]) : null;
  const n = songNum(s);
  return p ? p.name + (n ? ' ' + n : '') : n ? 'N.º ' + n : '';
};

export function saveSong(song) {
  const id = song.id || 'u' + uid(8);
  const clean = { ...song, id, updated: Date.now() };
  delete clean.official; delete clean.edited; delete clean.mine;
  userSongs.value = { ...userSongs.value, [id]: clean };
  return id;
}
export function deleteSong(id) {
  const s = songById.value.get(id);
  if (!s) return;
  const next = { ...userSongs.value };
  if (s.official) next[id] = { id, deleted: true, updated: Date.now() }; else delete next[id];
  userSongs.value = next;
}
export function revertSong(id) {
  const next = { ...userSongs.value };
  delete next[id];
  userSongs.value = next;
}

/** pone el cancionero oficial (de cancionero.json); no vuelve a una versión más vieja */
export function setBook(b, { force } = {}) {
  if (!b || !Array.isArray(b.songs)) return false;
  const cur = book.value;
  if (!force && cur && cur.version && b.version && b.version < cur.version) return false;
  if (cur && cur.version === b.version && cur.songs && cur.songs.length === b.songs.length) return false;
  batch(() => { book.value = b; });
  save('book', b);
  return true;
}

/* ---------------- Repertorios (misas, reuniones, ensayos) ---------------- */
export const setlists = persisted('setlists', []);
export function saveSetlist(sl) {
  const id = sl.id || 'r' + uid(8);
  const clean = { ...sl, id, updated: Date.now() };
  const list = setlists.value.filter((x) => x.id !== id);
  setlists.value = [clean, ...list];
  return id;
}
export function deleteSetlist(id) {
  setlists.value = setlists.value.filter((x) => x.id !== id);
  // para que tampoco vuelva desde otro equipo del encargado (se avisa en el cancionero publicado)
  setsGone.value = [{ id, at: Date.now() }, ...setsGone.value.filter((g) => g.id !== id)].slice(0, 80);
}
export const setsGone = persisted('setsGone', []);

/** repertorios del grupo (los que publicó el encargado) */
export const bookSets = computed(() => (book.value && book.value.sets) || []);
/** lo que se ve en «Misas y repertorios»: el encargado ve los suyos; los demás, los del grupo (y los que ya tenían) */
export const visibleSets = computed(() => {
  if (isAdmin.value) return setlists.value;
  const own = setlists.value.filter((x) => !bookSets.value.some((b) => b.id === x.id)).map((x) => ({ ...x, local: true }));
  return [...bookSets.value.map((x) => ({ ...x, official: true })), ...own];
});
export const findSet = (id) => visibleSets.value.find((x) => x.id === id) || setlists.value.find((x) => x.id === id) || null;

/* ---------------- Propuestas y lista del grupo ---------------- */
export const myProps = persisted('myprops', []);           // lo que este equipo propuso (con su estado)
export const inbox = persisted('inbox', {});              // encargado: propuestas recibidas (id → propuesta)
export const decisions = persisted('decisions', {});      // encargado: id → {ok, note, at, title, by, kind, songId}
export const members = persisted('members', {});          // encargado: equipo → {n, i, first, last, ver, inst, os}
export const pendingInbox = computed(() => Object.values(inbox.value).filter((p) => !decisions.value[p.id]).sort((a, b) => (b.at || 0) - (a.at || 0)));

/* ---------------- Quién practica (varias personas en un mismo equipo: cada una con su avance) ---------------- */
export const profiles = persisted('profiles', []);
export const whoId = persisted('who', null);
export const who = computed(() => profiles.value.find((p) => p.id === whoId.value) || null);
export function saveProfile(p) {
  const id = p.id || 'a' + uid(6);
  profiles.value = [...profiles.value.filter((x) => x.id !== id), { ...p, id }];
  return id;
}
export function deleteProfile(id) { profiles.value = profiles.value.filter((x) => x.id !== id); if (whoId.value === id) whoId.value = null; }
/** elegir quién practica: su instrumento, cómo ve las notas y su parte del piano */
export function chooseWho(id) {
  whoId.value = id;
  const p = profiles.value.find((x) => x.id === id);
  if (p) settings.value = { ...settings.value, instrument: p.inst || settings.value.instrument, notation: p.notation || settings.value.notation, pianoPart: p.part || settings.value.pianoPart };
}
const pk = (inst) => (whoId.value ? inst + '@' + whoId.value : inst);

/* ---------------- Avance de práctica ---------------- */
export const progress = persisted('progress', {});
export function progressOf(songId, inst) { return ((progress.value[songId] || {})[pk(inst)]) || { level: 0, plays: 0, ok: 0, miss: 0, mins: 0 }; }
export function progressFor(profileId) {
  // resumen de una persona (para su ficha): canciones practicadas, nivel y minutos
  const out = { songs: 0, learned: 0, plays: 0, mins: 0, last: 0, list: [] };
  for (const sid in progress.value) for (const k in progress.value[sid]) {
    if (!(profileId ? k.endsWith('@' + profileId) : !k.includes('@'))) continue;
    const p = progress.value[sid][k];
    out.songs++; out.plays += p.plays || 0; out.mins += p.mins || 0; if ((p.level || 0) >= 2) out.learned++; out.last = Math.max(out.last, p.last || 0);
    out.list.push({ songId: sid, inst: k.split('@')[0], ...p });
  }
  out.list.sort((a, b) => (b.last || 0) - (a.last || 0));
  return out;
}
export function updateProgress(songId, inst, fn) {
  const all = { ...progress.value };
  const s = { ...(all[songId] || {}) };
  s[pk(inst)] = { ...fn(progressOf(songId, inst)), last: Date.now() };
  all[songId] = s;
  progress.value = all;
}
export const favorites = persisted('favs', []);
export const toggleFav = (id) => { favorites.value = favorites.value.includes(id) ? favorites.value.filter((x) => x !== id) : [id, ...favorites.value]; };
export const recent = persisted('recent', []);
export const pushRecent = (id) => { recent.value = [id, ...recent.value.filter((x) => x !== id)].slice(0, 12); };

/* ---------------- Mensajes (toast) ---------------- */
export const toast = signal(null);
let toastT = 0;
export function notify(text, opts = {}) {
  toast.value = { text, kind: opts.kind || 'info', action: opts.action || null, id: Date.now() };
  clearTimeout(toastT);
  toastT = setTimeout(() => { toast.value = null; }, opts.ms || 3200);
}

/* ---------------- Preferencias por canción (tono, cejilla) ---------------- */
export const songPrefs = persisted('songprefs', {});
export const prefOf = (id) => songPrefs.value[id] || {};
export function setPref(id, k, v) { songPrefs.value = { ...songPrefs.value, [id]: { ...prefOf(id), [k]: v } }; }
