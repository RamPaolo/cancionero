/* El encargado (Paolo) y la nube.
   - Su equipo guarda la clave de GitHub del repositorio (solo ahí, nunca viaja). Con ella el cancionero se publica
     para todos: canciones, repertorios del grupo, datos del grupo y las respuestas a las propuestas.
   - «Publicar solo»: un minuto después de cada cambio se sube cancionero.json. Eso es también la copia en la nube:
     si pierde el celular, en otro equipo vuelve a estar todo al poner su clave.
   - Copia privada (opcional, con una clave que él elige): favoritas, quién practica, su sala en vivo, su buzón y la
     lista del grupo, cifradas (nadie más puede leerlas) en respaldo/encargado.json del mismo repositorio.
   Si otro equipo del encargado publicó antes, primero se trae lo de GitHub y los cambios de este equipo van encima. */
import { signal, computed, effect, untracked } from '@preact/signals';
import {
  load, save, book, setBook, userSongs, setlists, groupInfo, admin, isAdmin, deviceId, decisions, setsGone, settings,
  favorites, profiles, whoId, progress, songPrefs, members, inbox, notify, setting,
} from './store.js';
import { hash32 } from '../lib/util.js';

const API = 'https://api.github.com';
/** dónde está publicada la app (usuario y repositorio de GitHub Pages) */
export function siteRepo() {
  const b = book.value && book.value.admin && book.value.admin.repo;
  if (b && b.owner && b.repo) return { owner: b.owner, repo: b.repo };
  const h = location.hostname;
  if (/\.github\.io$/i.test(h)) return { owner: h.split('.')[0], repo: location.pathname.split('/').filter(Boolean)[0] || h };
  return { owner: 'RamPaolo', repo: 'cancionero' };
}
/** enlace para crear la clave en GitHub con todo ya puesto (solo falta elegir el repositorio) */
export function tokenUrl() {
  const { owner } = siteRepo();
  const q = new URLSearchParams({ name: 'Cancionero (encargado)', description: 'Para publicar el cancionero desde la app', target_name: owner, expires_in: 'none', contents: 'write' });
  return 'https://github.com/settings/personal-access-tokens/new?' + q.toString();
}

/* ---------- GitHub ---------- */
const b64enc = (str) => { const b = new TextEncoder().encode(str); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const b64dec = (b64) => new TextDecoder().decode(Uint8Array.from(atob(String(b64).replace(/\s+/g, '')), (c) => c.charCodeAt(0)));
class GhError extends Error { constructor(msg, status, offline) { super(msg); this.status = status; this.offline = offline; } }
function errText(st) {
  if (st === 401) return 'La clave no sirve (venció o se copió mal). Crea otra en GitHub y pégala aquí.';
  if (st === 403) return 'La clave no tiene permiso para escribir. Al crearla, en «Repository permissions → Contents» elige «Read and write».';
  if (st === 404) return 'La clave no tiene acceso al repositorio «' + siteRepo().repo + '». Al crearla, en «Repository access» márcalo.';
  if (st === 409 || st === 422) return 'GitHub cambió mientras se subía. Se vuelve a intentar.';
  return 'GitHub respondió con un error (' + st + '). Se vuelve a intentar en un rato.';
}
async function gh(cfg, path, { method = 'GET', body } = {}) {
  let r;
  try {
    r = await fetch(API + path, {
      method, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) { throw new GhError('Sin internet: se publicará cuando vuelva.', 0, true); }
  if (!r.ok && r.status !== 404) throw new GhError(errText(r.status), r.status);
  if (r.status === 404 && method !== 'GET') throw new GhError(errText(404), 404);
  return r.status === 404 ? null : r.json();
}
const repoPath = (cfg) => '/repos/' + encodeURIComponent(cfg.owner) + '/' + encodeURIComponent(cfg.repo);
async function getFile(cfg, path) {
  const j = await gh(cfg, repoPath(cfg) + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + encodeURIComponent(cfg.branch || 'main'));
  if (!j) return null;
  let text = j.content ? b64dec(j.content) : null;
  if (text == null && j.download_url) { try { text = await (await fetch(j.download_url, { cache: 'no-store' })).text(); } catch (e) { text = null; } }
  return { sha: j.sha, text };
}
async function putFile(cfg, path, text, sha, message) {
  const j = await gh(cfg, repoPath(cfg) + '/contents/' + path.split('/').map(encodeURIComponent).join('/'), {
    method: 'PUT', body: { message, content: b64enc(text), branch: cfg.branch || 'main', ...(sha ? { sha } : {}) },
  });
  return j && j.content ? j.content.sha : null;
}
/** comprueba la clave: que lea el repositorio y que pueda escribir (crea un trocito suelto, que no cambia nada) */
export async function verifyToken(token) {
  const { owner, repo } = siteRepo();
  const cfg = { owner, repo, branch: 'main', token: String(token || '').trim() };
  if (!/^(github_pat_|ghp_|gho_)[A-Za-z0-9_]{20,}$/.test(cfg.token)) throw new GhError('Eso no parece una clave de GitHub. Debe empezar con «github_pat_». Cópiala entera.', 0);
  const info = await gh(cfg, repoPath(cfg));
  if (!info) throw new GhError(errText(404), 404);
  await gh(cfg, repoPath(cfg) + '/git/blobs', { method: 'POST', body: { content: 'cancionero', encoding: 'utf-8' } });
  let login = '';
  try { const u = await gh(cfg, '/user'); login = (u && u.login) || ''; } catch (e) { /* no hace falta */ }
  return { ...cfg, branch: info.default_branch || 'main', login };
}

/* ---------- lo que se publica ---------- */
const clean = (s) => { const x = { ...s }; delete x.updated; delete x.official; delete x.edited; delete x.mine; delete x.fromLeader; return x; };
const cleanSet = (s) => ({ id: s.id, name: s.name, kind: s.kind || 'reunion', misa: s.misa || undefined, date: s.date || '', items: (s.items || []).map((it) => ({ songId: it.songId || null, part: it.part || undefined, shift: it.shift || 0 })), updated: s.updated || 0 });
/** el cancionero que verían todos: el oficial con los cambios de este equipo, sus repertorios, el grupo y las respuestas */
export function buildBook(buzonPub) {
  const base = book.value || { songs: [] };
  const b = JSON.parse(JSON.stringify(base));
  const over = userSongs.value;
  const out = [], seen = new Set();
  for (const s of b.songs || []) {
    seen.add(s.id);
    const o = over[s.id];
    if (o && o.deleted) continue;
    out.push(o ? clean({ ...s, ...o }) : s);
  }
  for (const id in over) if (!seen.has(id) && !over[id].deleted) out.push(clean({ ...over[id] }));
  b.songs = out;
  b.book = { ...(b.book || {}), ...groupInfo.value, contact: { ...((b.book || {}).contact || {}), ...(groupInfo.value.contact || {}) } };
  const cut = Date.now() - 120 * 864e5;
  b.sets = setlists.value.filter((x) => x.group !== false).map(cleanSet);
  b.gone = setsGone.value.filter((g) => g.at > cut).map((g) => g.id);
  const dec = {};
  for (const id in decisions.value) { const d = decisions.value[id]; if ((d.at || 0) > cut) dec[id] = { ok: !!d.ok, note: d.note || '', at: d.at, songId: d.songId || null }; }
  b.decisions = dec;
  const pub = buzonPub || (base.admin && base.admin.pub) || '';
  b.admin = { ...(base.admin || {}), pub, repo: { owner: (admin.value && admin.value.owner) || siteRepo().owner, repo: (admin.value && admin.value.repo) || siteRepo().repo }, name: (b.book.contact && b.book.contact.name) || 'Paolo' };
  delete b.version; delete b.pubBy;
  return b;
}
/** texto canónico (claves en orden) para comparar sin que importe el orden */
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
const strip = (b) => { if (!b) return ''; const x = { ...b }; delete x.version; delete x.pubBy; if (Array.isArray(x.sets)) x.sets = x.sets.slice().sort((a, c) => String(a.id).localeCompare(String(c.id))); return canon(x); };

/* ---------- estado de la nube ---------- */
export const cloud = signal({ status: 'idle', at: load('cloudAt', 0), msg: '' });
const setCloud = (o) => { cloud.value = { ...cloud.peek(), ...o }; if (o.at) save('cloudAt', o.at); };
/** ¿hay algo en este equipo que los demás todavía no tienen? */
export const unpublished = computed(() => {
  if (!isAdmin.value) return false;
  void userSongs.value; void setlists.value; void groupInfo.value; void decisions.value; void setsGone.value;
  const k = load('buzon', null);
  return strip(buildBook(k && k.pub)) !== strip(book.value);
});
let timer = 0, busy = false, again = false;
const DELAY = () => +setting('publishDelay') || 60000;     // (en las pruebas se acorta)
export function schedulePublish(ms = DELAY()) {
  if (!isAdmin.value || admin.value.auto === false) return;
  clearTimeout(timer);
  timer = setTimeout(() => publishNow(), ms);
  if (!busy) setCloud({ status: 'waiting', next: Date.now() + ms });
}

/** publica ya (y guarda la copia privada si tiene clave) */
export async function publishNow({ quiet } = {}) {
  if (!isAdmin.value) return false;
  if (busy) { again = true; return false; }
  busy = true; clearTimeout(timer);
  setCloud({ status: 'publishing', msg: '' });
  const cfg = admin.value;
  let ok = false;
  try {
    const { buzonKeys } = await import('../sync/buzon.js');
    const keys = await buzonKeys();
    const cur = await getFile(cfg, 'cancionero.json');
    let remote = null;
    try { remote = cur && cur.text ? JSON.parse(cur.text) : null; } catch (e) { remote = null; }
    const base = book.value;
    if (remote && remote.songs && remote.version && (!base || !base.version || remote.version > base.version) && remote.pubBy !== deviceId()) {
      // otro equipo publicó (o se subió a mano): primero se trae; lo de este equipo queda encima
      setBook(remote, { force: true });
      mergeSetsFromBook(remote);
    }
    const snapSongs = userSongs.value;
    const nb = buildBook(keys.pub);
    nb.version = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    nb.pubBy = deviceId();
    if (remote && strip(remote) === strip(nb)) {
      // ya estaba igual en GitHub
      setBook(remote, { force: true });
    } else {
      await putFile(cfg, 'cancionero.json', JSON.stringify(nb), cur && cur.sha, 'Cancionero actualizado desde la app');
      setBook(nb, { force: true });
    }
    // lo publicado ya es lo oficial: se quitan de «cambios en este equipo» (si no cambiaron mientras se subía)
    const now = userSongs.value, rest = {};
    for (const id in now) if (now[id] !== snapSongs[id]) rest[id] = now[id];
    userSongs.value = rest;
    setCloud({ status: 'ok', at: Date.now(), msg: '' });
    ok = true;
    try { await backupNow(); } catch (e) { console.warn('copia privada', e); }
  } catch (e) {
    setCloud({ status: e.offline ? 'offline' : 'error', msg: e.message || String(e) });
    if (!quiet && !e.offline) notify('No se pudo publicar: ' + (e.message || e), { kind: 'bad', ms: 6000 });
    clearTimeout(timer);
    timer = setTimeout(() => publishNow({ quiet: true }), e.offline ? 90000 : 300000);
  }
  busy = false;
  if (again) { again = false; schedulePublish(15000); }
  return ok;
}
/** repertorios que vienen del cancionero publicado (por si se editaron en otro equipo del encargado) */
export function mergeSetsFromBook(b) {
  if (!b || !Array.isArray(b.sets)) return;
  const gone = new Set(b.gone || []);
  const local = setlists.peek();
  let changed = false;
  const byId = new Map(local.map((x) => [x.id, x]));
  for (const s of b.sets) {
    if (setsGone.peek().some((g) => g.id === s.id)) continue;
    const l = byId.get(s.id);
    if (!l || (s.updated || 0) > (l.updated || 0)) { byId.set(s.id, { ...s, group: true }); changed = true; }
  }
  for (const id of gone) if (byId.has(id)) { byId.delete(id); changed = true; }
  if (changed) setlists.value = [...byId.values()].sort((a, c) => (c.updated || 0) - (a.updated || 0));
}

/* ---------- copia privada (cifrada con la clave que él elige) ---------- */
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, 256);
  return new Uint8Array(bits);
}
const aesKey = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, use);
export const backupInfo = signal(load('respaldo', null) ? { on: true, at: load('respaldoAt', 0) } : { on: false });
/** lo que va en la copia privada */
function privateData() {
  return {
    v: 1, at: Date.now(),
    favorites: favorites.value, profiles: profiles.value, who: whoId.value, progress: progress.value, songPrefs: songPrefs.value,
    settings: (() => { const s = { ...settings.value }; delete s.brokerOverride; return s; })(),
    leaderKey: load('leaderKey', null), buzon: load('buzon', null), members: members.value, inbox: inbox.value,
    decisions: decisions.value, setlists: setlists.value.filter((x) => x.group === false),
  };
}
/** pone (o cambia) la clave de la copia privada y la guarda ya */
export async function setBackupPass(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const raw = await deriveKey(pass, salt);
  save('respaldo', { salt: b64(salt), key: b64(raw) });
  save('respaldoHash', '');
  backupInfo.value = { on: true, at: 0 };
  return backupNow(true);
}
export async function backupNow(force) {
  const r = load('respaldo', null);
  if (!r || !isAdmin.value) return false;
  const data = JSON.stringify(privateData());
  const h = hash32(data.replace(/"at":\d+,/, ''));
  if (!force && load('respaldoHash', '') === h) return true;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(unb64(r.key), ['encrypt']);
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(data));
  const file = JSON.stringify({ app: 'cancionero-respaldo', v: 1, kdf: 'PBKDF2-SHA256-250000', salt: r.salt, iv: b64(iv), data: b64(c), at: new Date().toISOString() });
  const cfg = admin.value;
  const cur = await getFile(cfg, 'respaldo/encargado.json');
  await putFile(cfg, 'respaldo/encargado.json', file, cur && cur.sha, 'Copia privada del encargado (cifrada)');
  save('respaldoHash', h); save('respaldoAt', Date.now());
  backupInfo.value = { on: true, at: Date.now() };
  return true;
}
/** ¿hay copia privada en GitHub? (para ofrecer recuperarla en un equipo nuevo) */
export async function remoteBackup(cfg) {
  try { const f = await getFile(cfg, 'respaldo/encargado.json'); return f && f.text ? JSON.parse(f.text) : null; } catch (e) { return null; }
}
/** recupera la copia privada con su clave (devuelve false si la clave no es) */
export async function restoreBackup(file, pass) {
  const salt = unb64(file.salt);
  const raw = await deriveKey(pass, salt);
  let data;
  try {
    const key = await aesKey(raw, ['decrypt']);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, key, unb64(file.data));
    data = JSON.parse(new TextDecoder().decode(plain));
  } catch (e) { return false; }
  if (data.leaderKey) save('leaderKey', data.leaderKey);
  if (data.buzon) save('buzon', data.buzon);
  if (Array.isArray(data.favorites)) favorites.value = [...new Set([...favorites.value, ...data.favorites])];
  if (Array.isArray(data.profiles)) profiles.value = [...profiles.value.filter((p) => !data.profiles.some((q) => q.id === p.id)), ...data.profiles];
  if (data.who && !whoId.value) whoId.value = data.who;
  if (data.progress) progress.value = { ...data.progress, ...progress.value };
  if (data.songPrefs) songPrefs.value = { ...data.songPrefs, ...songPrefs.value };
  if (data.settings) settings.value = { ...data.settings, ...settings.value, name: settings.value.name || data.settings.name || '' };
  if (data.members) members.value = { ...data.members, ...members.value };
  if (data.inbox) inbox.value = { ...data.inbox, ...inbox.value };
  if (data.decisions) decisions.value = { ...data.decisions, ...decisions.value };
  if (Array.isArray(data.setlists)) setlists.value = [...setlists.value, ...data.setlists.filter((x) => !setlists.value.some((y) => y.id === x.id))];
  save('respaldo', { salt: file.salt, key: b64(raw) });
  backupInfo.value = { on: true, at: Date.parse(file.at) || Date.now() };
  return true;
}

/* ---------- activar / quitar el modo encargado en este equipo ---------- */
export async function becomeAdmin(cfg) {
  admin.value = { ...cfg, ok: true, auto: true, at: Date.now() };
  const { buzonKeys } = await import('../sync/buzon.js');
  await buzonKeys();
  if (book.value) mergeSetsFromBook(book.value);
  schedulePublish(4000);
}
export function leaveAdmin() {
  admin.value = null;
  clearTimeout(timer);
  setCloud({ status: 'idle', msg: '' });
}
/** clave guardada por versiones anteriores de la app (para no pedirla de nuevo) */
export function oldToken() {
  const g = load('gh', null);
  if (g && g.token) return g.token;
  try { const v2 = JSON.parse(localStorage.getItem('ghpub.v1') || 'null'); if (v2 && v2.token) return v2.token; } catch (e) { /* nada */ }
  return '';
}

/* ---------- vigilar cambios: publicar solo ---------- */
let started = false;
export function startCloud() {
  if (started) return;
  started = true;
  effect(() => {
    // cuando cambia algo del encargado (o llega el cancionero), se ve si hay algo que publicar
    const dirty = unpublished.value, boss = isAdmin.value;
    if (dirty && boss) untracked(() => schedulePublish(DELAY()));
  });
  effect(() => { const b = book.value, boss = isAdmin.value; if (boss && b) untracked(() => mergeSetsFromBook(b)); });
  window.addEventListener('online', () => { if (isAdmin.value && unpublished.value) schedulePublish(5000); });
}
