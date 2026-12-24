/* Sala en vivo: quien dirige manda la canción, el tono y la parte que se está cantando; los demás la siguen.
   Va por tres servidores públicos de mensajes a la vez (si uno falla, siguen los otros). Los mensajes de quien dirige
   van firmados: nadie más puede mover las pantallas del grupo. Solo viaja lo que se está tocando.

   Desde la v8:
   - quien entra tarde pide lo último («hi» con p:1) y quien dirige se lo manda en el acto: no depende de que el servidor
     guarde los mensajes (uno dejó de guardarlos el 24 dic 2026);
   - un en vivo que quedó abierto sin nadie dirigiendo («fantasma») se reconoce por la hora: no se muestra como si siguiera;
   - el celular que dirige puede mirar su propia sala sin cortarla (eco);
   - los celulares del grupo pueden avisar «están cantando otra» (voto): si coinciden dos, cambia para todos. */
import { signal, computed } from '@preact/signals';
import { MqttLink } from './mqtt.js';
import { load, save, setting } from '../state/store.js';
import { uid, hash32 } from '../lib/util.js';

export const BROKERS = [
  'wss://broker.hivemq.com:8884/mqtt',                                              // guarda lo último que se mandó
  { url: 'wss://public.cloud.shiftr.io/', user: 'public', pass: 'public' },          // por el puerto de las páginas web: pasa por casi cualquier red
  'wss://broker.emqx.io:8084/mqtt',
];
const BACKUP = ['wss://test.mosquitto.org:8081/mqtt'];
const BASE = 'fdp3/r/';
const B32 = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin letras que se confunden (i, l, o, 0, 1)
/** quien dirige manda algo al menos cada 15 s: con tres faltas ya no hay señal; a los 6 minutos se da por terminado */
export const LATIDO = 15000, SIN_SENAL = 40000, TERMINADO = 6 * 60000;

/** role: 'lead' | 'follow' | null. state/song/set: lo último de quien dirige. at: cuándo llegó algo de verdad suyo (no guardado).
    visto: la hora que decía el último mensaje. pedido: desde cuándo se está esperando que conteste */
export const live = signal({ role: null, room: null, status: 'off', links: 0, peers: [], state: null, song: null, set: null, leader: null, at: 0, visto: 0, pedido: 0 });
/** cuántos están mirando la sala (los que solo tienen la app abierta en el inicio no cuentan) */
export const peersCount = computed(() => live.value.peers.filter((p) => p.r !== 'app').length);
/** lo que estoy mandando (para que quien dirige pueda ver la pantalla del grupo sin conectarse como uno más) */
export const eco = signal(null);
/** lo que avisan los celulares del grupo: [{id, s: canción, at}] */
export const votos = signal([]);
const patch = (o) => { live.value = { ...live.value, ...o }; };

/* ---------- claves de quien dirige ---------- */
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(t + '==='.slice((t.length + 3) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
async function roomIdOf(rawPub) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', rawPub));
  let bits = 0, val = 0, out = '';
  for (const byte of h) { val = ((val << 8) | byte) & 0xffff; bits += 8; while (bits >= 5 && out.length < 8) { out += B32[((val >> (bits - 5)) & 31) % 31]; bits -= 5; } if (out.length >= 8) break; }
  return out;
}
export const prettyRoom = (r) => (r ? r.slice(0, 4).toUpperCase() + '-' + r.slice(4).toUpperCase() : '');
export const normRoom = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);

let keyCache = null;
export async function leaderKey() {
  if (keyCache) return keyCache;
  const saved = load('leaderKey', null);
  try {
    if (saved && saved.priv && saved.pub) {
      const priv = await crypto.subtle.importKey('pkcs8', unb64(saved.priv), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      keyCache = { priv, pub: saved.pub, room: saved.room };
      return keyCache;
    }
  } catch (e) { console.warn('clave guardada dañada; se crea otra', e); }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const raw = await crypto.subtle.exportKey('raw', kp.publicKey);
  const pk8 = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
  const room = await roomIdOf(raw);
  save('leaderKey', { priv: b64(pk8), pub: b64(raw), room, created: Date.now() });
  keyCache = { priv: kp.privateKey, pub: b64(raw), room };
  return keyCache;
}
/** para dirigir la misma sala desde otro equipo: se exporta la clave (solo para quien dirige) */
export const exportLeaderKey = () => load('leaderKey', null);
export function importLeaderKey(obj) { if (obj && obj.priv && obj.pub && obj.room) { save('leaderKey', obj); keyCache = null; return true; } return false; }
/** ¿esta sala es mía? (este celular tiene su clave) */
export const esMiSala = (room) => { const k = load('leaderKey', null); return !!(k && k.priv && k.room === normRoom(room)); };

/* ---------- conexión ---------- */
let links = [], backupT = 0;
function brokers() { return setting('brokerOverride') || BROKERS; }
function connect(room, onMessage, subTopics) {
  disconnect();
  const onState = (e, l) => {
    if (e === 'open' && l) {
      // quien dirige volvió a conectarse: manda otra vez lo último (lo que mandó con la conexión pegada se perdió)
      if (lead) { for (const [t, x] of lead.ret) l.publish(t, x, true); clearTimeout(lead.sal); lead.sal = setTimeout(saluda, 400); }
      else if (fol) setTimeout(() => sayHi(l), 60);                                   // y quien sigue avisa que llegó (y pide lo que le falta)
    }
    const open = links.filter((x) => x.state === 'open').length;
    patch({ links: open, status: open ? 'on' : (links.some((x) => x.state === 'connecting') ? 'connecting' : 'error') });
  };
  const mk = (b) => {
    const o = typeof b === 'string' ? { url: b } : b, l = new MqttLink(o.url, { user: o.user, pass: o.pass, onMessage, onState });
    for (const t of subTopics) l.subscribe(t);
    links.push(l);
  };
  brokers().forEach(mk);
  // si en 10 s ninguno conectó, se prueba el de respaldo
  clearTimeout(backupT);
  if (!setting('brokerOverride')) backupT = setTimeout(() => { if (!links.some((l) => l.state === 'open')) BACKUP.forEach(mk); }, 10000);
  patch({ status: 'connecting', room });
}
function disconnect() { clearTimeout(backupT); for (const l of links) l.close(); links = []; }
function publish(topic, payload, retain) { if (retain && lead) lead.ret.set(topic, payload); for (const l of links) l.publish(topic, payload, retain); }

/* ---------- quien dirige ---------- */
let lead = null;   // { key, sid, seq, ini, state, songHash, setHash, presence: Map, ret: Map(tema → último mensaje) }
export const dirigiendo = () => !!lead;
async function signed(obj) {
  const p = JSON.stringify(obj);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, lead.key.priv, new TextEncoder().encode(p));
  return JSON.stringify({ p, s: b64(sig) });
}
/** Empieza a dirigir (o sigue: si ya estaba dirigiendo, no corta nada). otro(): avisa si se empezó a dirigir la sala desde otro equipo */
export async function startLeading({ name, mode, otro } = {}) {
  if (lead) { if (otro) lead.otro = otro; if (mode) lead.state.mode = mode; patch({ role: 'lead', room: lead.key.room }); return lead.key.room; }
  const key = await leaderKey();
  if (lead) return lead.key.room;
  if (fol) { clearInterval(fol.hi); fol = null; }
  const L = lead = { key, sid: uid(6), seq: 0, ini: Date.now(), state: { live: true, mode: mode || 'misa' }, songHash: '', setHash: '', presence: new Map(), votos: new Map(), pend: null, last: 0, ret: new Map(), otro };
  const t = BASE + key.room + '/';
  votos.value = []; eco.value = { state: { ...L.state }, song: null, set: null };
  connect(key.room, (topic, text, guardado) => {
    if (lead !== L) return;
    if (topic === t + 'mando') { if (!guardado) otroDirige(text); return; }
    let m; try { m = JSON.parse(text); } catch (e) { return; }
    if (!m || !m.id) return;
    if (topic === t + 'hi') {
      const nuevo = !L.presence.has(m.id);
      L.presence.set(m.id, { ...m, at: Date.now() }); refreshPeers();
      if (nuevo || m.p) repite();                                                       // recién llega (o le falta algo): se le manda todo
    } else if (topic === t + 'voto' && typeof m.s === 'string') {
      const v = L.votos.get(m.id); if (v && v.k === m.k) return;                        // el mismo aviso, por otro servidor
      L.votos.set(m.id, { id: m.id, s: m.s, k: m.k, at: Date.now() }); limpiaVotos();
    }
  }, [t + 'hi', t + 'voto', t + 'mando']);
  L.name = name || '';
  patch({ role: 'lead', room: key.room, leader: name || '', state: null, song: null, set: null });
  saluda();
  L.pt = setInterval(() => { refreshPeers(); limpiaVotos(); }, 5000);
  let n = 0; L.kt = setInterval(() => { if (++n % 4 === 0) saluda(); leadState({}, true); }, LATIDO);    // late: así el grupo sabe que sigue ahí
  return key.room;
}
async function saluda() {
  const L = lead; if (!L) return; const t = BASE + L.key.room + '/';
  publish(t + 'hello', JSON.stringify({ v: 3, pub: L.key.pub, name: L.name || '', at: Date.now() }), true);
  const x = await signed({ sid: L.sid, ini: L.ini, live: true }); if (lead === L) publish(t + 'mando', x, false);        // «aquí mando yo», para otro equipo con la misma clave
}
/** manda todo de nuevo (alguien recién llega), sin repetirlo más de una vez por segundo */
function repite() {
  if (!lead || lead.rep) return; const L = lead;
  const ya = () => { L.rep = null; if (lead !== L) return; L.repAt = Date.now(); const s = BASE + L.key.room + '/state'; for (const [t, x] of L.ret) if (t !== s) for (const l of links) l.publish(t, x, true); leadState({}, true); };
  const falta = 1000 - (Date.now() - (L.repAt || 0)); if (falta <= 0) ya(); else L.rep = setTimeout(ya, falta);
}
/** si con la misma clave se empezó a dirigir desde otro equipo después que aquí, este se aparta (si no, se pelean) */
async function otroDirige(text) {
  const L = lead;
  try {
    const m = JSON.parse(text);
    if (!L.ver) L.ver = await crypto.subtle.importKey('raw', unb64(L.key.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, L.ver, unb64(m.s), new TextEncoder().encode(m.p)))) return;
    const st = JSON.parse(m.p);
    if (lead !== L || st.sid === L.sid || !st.live || !(st.ini > L.ini)) return;
    const f = L.otro; cierra(); f && f();
  } catch (e) { /* no era un mensaje válido */ }
}
function refreshPeers() {
  if (!lead) return;
  const now = Date.now(), antes = live.value.peers;
  for (const [id, p] of lead.presence) if (now - p.at > 75000) lead.presence.delete(id);
  const L = [...lead.presence.values()];
  if (L.length !== antes.length || L.some((p, k) => p.id !== antes[k].id || p.r !== antes[k].r || p.n !== antes[k].n)) patch({ peers: L });
}
function limpiaVotos() {
  const now = Date.now(); for (const [id, v] of lead.votos) if (now - v.at > 30000) lead.votos.delete(id);
  if (lead.votos.size || votos.value.length) votos.value = [...lead.votos.values()];
}
export function olvidaVotos() { if (lead) lead.votos.clear(); votos.value = []; }
/** cambia lo que ven los demás: {songId, shift, block, line, part, ...} (se juntan los cambios seguidos) */
export function leadState(changes, force) {
  if (!lead) return;
  const L = lead;
  L.state = { ...L.state, ...changes };
  const now = Date.now();
  const send = async () => {
    L.pend = null; L.last = Date.now();
    const st = { ...L.state, sid: L.sid, ini: L.ini, seq: ++L.seq, ts: Date.now() };
    eco.value = { ...eco.value, state: st };
    const x = await signed(st); if (lead === L) publish(BASE + L.key.room + '/state', x, true);
  };
  if (force || now - L.last > 220) { clearTimeout(L.pend); send(); }
  else if (!L.pend) L.pend = setTimeout(send, 220 - (now - L.last));
}
export async function leadSong(song) {
  if (!lead || !song) return;
  const s = { id: song.id, title: song.title, author: song.author || '', src: song.src, key: song.key || '', section: song.section || '', mass: song.mass || null, num: song.num || '' };
  const h = hash32(JSON.stringify(s));
  if (h === lead.songHash) return;
  lead.songHash = h; eco.value = { ...eco.value, song: { ...s, h } };
  publish(BASE + lead.key.room + '/song', await signed({ song: s, h, sid: lead.sid, ts: Date.now() }), true);
  leadState({ songId: song.id, songHash: h }, true);
}
export async function leadSet(set) {
  if (!lead) return;
  const items = (set && set.items || []).map((it) => ({ songId: it.songId, title: it.title || '', part: it.part || '', shift: it.shift || 0 }));
  const s = { name: set ? set.name : '', kind: set ? set.kind : '', date: set ? set.date : '', items };
  const h = hash32(JSON.stringify(s));
  if (h === lead.setHash) return;
  lead.setHash = h; eco.value = { ...eco.value, set: { ...s, h } };
  publish(BASE + lead.key.room + '/set', await signed({ set: s, h, sid: lead.sid, ts: Date.now() }), true);
}
/** deja de dirigir en este equipo (sin avisar que terminó) */
function cierra() {
  const L = lead; if (!L) return;
  clearInterval(L.pt); clearInterval(L.kt); clearTimeout(L.pend); clearTimeout(L.rep); clearTimeout(L.sal);
  const l = links; links = []; clearTimeout(backupT);
  setTimeout(() => l.forEach((x) => x.close()), 1200);
  lead = null; votos.value = []; eco.value = null;
  patch({ role: null, status: 'off', peers: [], links: 0, room: null });
}
/** termina el en vivo: el grupo ve «ya no están en vivo» */
export async function stopLeading() {
  if (!lead) return;
  const L = lead;
  try {
    clearInterval(L.kt); clearTimeout(L.pend);
    const st = { ...L.state, live: false, sid: L.sid, ini: L.ini, seq: ++L.seq, ts: Date.now() };
    publish(BASE + L.key.room + '/state', await signed(st), true);
    // si justo no hay señal, se espera un poco a que vuelva para poder avisar
    for (let k = 0; k < 20 && lead === L && !links.some((l) => l.state === 'open'); k++) await new Promise((r) => setTimeout(r, 250));
  } catch (e) { /* nada */ }
  if (lead === L) cierra();
}
/** cierra un en vivo que quedó abierto (se cerró la app sin terminarlo) */
export async function apagaSala() { if (!lead) await startLeading({}); await stopLeading(); }

/* ---------- quien sigue ---------- */
let fol = null;   // { room, key, me, best }
const claves = () => load('salas', {});           // sala → clave pública ya comprobada (para no esperar el saludo la próxima vez)
export function follow(room, { role = 'cantar', instrument = '', name = '' } = {}) {
  room = normRoom(room);
  if (!room || lead) return;                       // quien dirige no se conecta como uno más: mira su eco
  if (fol && fol.room === room && links.length) { fol.role = role; sayHi(); return; }
  if (fol) clearInterval(fol.hi);
  fol = { room, key: null, me: load('me', null) || uid(8), role, instrument, name, best: { sid: '', seq: -1, ts: 0 }, pend: [] };
  save('me', fol.me);
  const t = BASE + room + '/', c = claves()[room];
  patch({ role: 'follow', room, state: null, song: null, set: null, verified: false, at: 0, visto: 0, pedido: Date.now(), leader: c ? c.name : null });
  connect(room, onFollowMsg, ['hello', 'state', 'song', 'set'].map((x) => t + x));
  if (c) ponClave(c.pub, c.name);
  fol.hi = setInterval(sayHi, 30000);
}
export function setFollowRole(role, instrument) { if (fol && (fol.role !== role || (instrument != null && fol.instrument !== instrument))) { fol.role = role; if (instrument != null) fol.instrument = instrument; sayHi(); } }
/** «aquí estoy». Con p:1 pide lo último: si no tiene nada, o lo que tiene ya está viejo */
function sayHi(l) {
  if (!fol) return;
  const v = live.value, falta = !fol.key || !v.state || !v.at || Date.now() - v.at > SIN_SENAL || (v.state.live && v.state.songHash && (!v.song || v.song.h !== v.state.songHash));
  const x = JSON.stringify({ id: fol.me, r: fol.role, i: fol.instrument || '', n: (setting('name') || '').slice(0, 24), at: Date.now(), ...(falta ? { p: 1 } : null) }), t = BASE + fol.room + '/hi';
  if (l && l.publish) l.publish(t, x, false); else publish(t, x, false);
}
/** «están cantando esta»: si lo dicen dos celulares, a quien dirige le cambia sola para todos */
export function votar(songId) { if (fol) publish(BASE + fol.room + '/voto', JSON.stringify({ id: fol.me, s: songId, k: uid(5) }), false); }
export function unfollow() {
  if (!fol) return;
  clearInterval(fol.hi);
  fol = null; disconnect();
  patch({ role: null, status: 'off', state: null, song: null, set: null, room: null });
}
async function ponClave(pub, name) {
  const f = fol, raw = unb64(pub);
  if ((await roomIdOf(raw)) !== f.room) return;                                       // no es la clave de esta sala
  const key = await crypto.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  if (fol !== f) return;
  f.key = key; patch({ leader: name || '', verified: true });
  const c = claves(); if (!c[f.room] || c[f.room].pub !== pub || c[f.room].name !== (name || '')) save('salas', { ...c, [f.room]: { pub, name: name || '' } });
  const q = f.pend.splice(0); for (const x of q) await onFollowMsg(...x);
}
async function verify(text) {
  if (!fol || !fol.key) return null;
  try {
    const m = JSON.parse(text);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, fol.key, unb64(m.s), new TextEncoder().encode(m.p));
    return ok ? JSON.parse(m.p) : null;
  } catch (e) { return null; }
}
async function onFollowMsg(topic, text, guardado) {
  const f = fol;
  if (!f) return;
  const t = BASE + f.room + '/';
  if (topic === t + 'hello') {
    try { const h = JSON.parse(text); if (!f.key || h.name !== live.value.leader) await ponClave(h.pub, h.name); } catch (e) { /* nada */ }
    return;
  }
  if (!f.key) { f.pend.push([topic, text, guardado]); if (f.pend.length > 12) f.pend.shift(); return; }
  if (topic === t + 'state') {
    const st = await verify(text);
    if (!st || fol !== f) return;
    const now = Date.now(), edad = now - st.ts, fresco = !guardado || Math.abs(edad) < SIN_SENAL, b = f.best;
    if (st.sid === b.sid && st.seq <= b.seq) { if (st.seq === b.seq && fresco && !live.value.at) patch({ at: now }); return; }     // viejo o repetido (llega por varios servidores)
    if (st.sid !== b.sid && st.ts < b.ts) return;
    f.best = { sid: st.sid, seq: st.seq, ts: st.ts };
    patch({ state: st, visto: st.ts, ...(fresco ? { at: now, delay: Math.max(0, edad) } : null) });
  } else if (topic === t + 'song') {
    const m = await verify(text);
    if (m && m.song && fol === f && (!live.value.song || live.value.song.h !== m.h)) patch({ song: { ...m.song, h: m.h } });
  } else if (topic === t + 'set') {
    const m = await verify(text);
    if (m && m.set && fol === f && (!live.value.set || live.value.set.h !== m.h)) patch({ set: { ...m.set, h: m.h } });
  }
}
/**
 * Cómo está la señal, para decirlo con palabras y sin inventar:
 *  'busca'  conectando, o esperando que conteste quien dirige · 'red' este celular no tiene internet
 *  'vivo'   están en vivo y al día · 'mudo' quien dirige se quedó sin señal (se ve lo último) · 'fin' no están en vivo
 */
export function senal(v, now = Date.now()) {
  const st = v.state;
  if (v.status !== 'on') return !st ? (v.status === 'error' ? 'red' : 'busca') : v.at && st.live && now - v.at < SIN_SENAL && v.status === 'connecting' ? 'vivo' : 'red';
  if (!st) return 'busca';
  if (!st.live) return 'fin';
  if (v.at && now - v.at < SIN_SENAL) return 'vivo';
  const calla = now - Math.max(v.at || 0, Math.min(now, v.visto || 0));
  if (!v.at && now - (v.pedido || 0) < 6000) return 'busca';                             // lo guardado es viejo: se espera a ver si contesta
  return calla < TERMINADO ? 'mudo' : 'fin';
}
