/* Sala en vivo: quien dirige manda la canción, el tono y la parte que se está cantando; los demás la siguen.
   Va por dos servidores públicos de mensajes a la vez (si uno falla, sigue el otro). Los mensajes de quien dirige
   van firmados: nadie más puede mover las pantallas del grupo. Solo viaja lo que se está tocando. */
import { signal, computed } from '@preact/signals';
import { MqttLink } from './mqtt.js';
import { load, save, setting } from '../state/store.js';
import { uid, hash32 } from '../lib/util.js';

export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const BACKUP = ['wss://test.mosquitto.org:8081/mqtt'];
const BASE = 'fdp3/r/';
const B32 = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin letras que se confunden (i, l, o, 0, 1)

export const live = signal({ role: null, room: null, status: 'off', links: 0, peers: [], state: null, song: null, set: null, leader: null, at: 0 });
export const peersCount = computed(() => live.value.peers.length);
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

/* ---------- conexión ---------- */
let links = [], backupT = 0;
function brokers() { return setting('brokerOverride') || BROKERS; }
function connect(room, onMessage, subTopics) {
  disconnect();
  const onState = (e, l) => {
    // quien dirige volvió a conectarse: manda otra vez lo último (lo que mandó con la conexión pegada se perdió)
    if (e === 'open' && lead && l) for (const [t, x] of lead.ret) l.publish(t, x, true);
    const open = links.filter((l) => l.state === 'open').length;
    patch({ links: open, status: open ? 'on' : (links.some((l) => l.state === 'connecting') ? 'connecting' : 'error') });
  };
  const mk = (url) => {
    const l = new MqttLink(url, { onMessage, onState });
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
let lead = null;   // { key, sid, seq, state, songHash, setHash, presence: Map }
async function signed(obj) {
  const p = JSON.stringify(obj);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, lead.key.priv, new TextEncoder().encode(p));
  return JSON.stringify({ p, s: b64(sig) });
}
export async function startLeading({ name, mode } = {}) {
  const key = await leaderKey();
  lead = { key, sid: uid(6), seq: 0, state: { live: true, mode: mode || 'misa' }, songHash: '', setHash: '', presence: new Map(), pend: null, last: 0, ret: new Map() };
  const t = BASE + key.room + '/';
  connect(key.room, (topic, text) => {
    if (topic === t + 'hi') {
      try {
        const m = JSON.parse(text);
        if (m && m.id) { lead.presence.set(m.id, { ...m, at: Date.now() }); refreshPeers(); }
      } catch (e) { /* nada */ }
    }
  }, [t + 'hi']);
  publish(t + 'hello', JSON.stringify({ v: 3, pub: key.pub, name: name || '', at: Date.now() }), true);
  patch({ role: 'lead', room: key.room, leader: name || '' });
  clearInterval(lead.pt); lead.pt = setInterval(refreshPeers, 15000);
  clearInterval(lead.kt); lead.kt = setInterval(() => leadState({}, true), 25000);    // recordatorio (por si alguien se perdió un mensaje)
  return key.room;
}
function refreshPeers() {
  if (!lead) return;
  const now = Date.now();
  for (const [id, p] of lead.presence) if (now - p.at > 75000) lead.presence.delete(id);
  patch({ peers: [...lead.presence.values()] });
}
/** cambia lo que ven los demás: {songId, shift, block, line, part, ...} (se juntan los cambios seguidos) */
export function leadState(changes, force) {
  if (!lead) return;
  lead.state = { ...lead.state, ...changes };
  const now = Date.now();
  const send = async () => {
    lead.pend = null; lead.last = Date.now();
    const st = { ...lead.state, sid: lead.sid, seq: ++lead.seq, ts: Date.now() };
    publish(BASE + lead.key.room + '/state', await signed(st), true);
  };
  if (force || now - lead.last > 220) { clearTimeout(lead.pend); send(); }
  else if (!lead.pend) lead.pend = setTimeout(send, 220 - (now - lead.last));
}
export async function leadSong(song) {
  if (!lead || !song) return;
  const s = { id: song.id, title: song.title, author: song.author || '', src: song.src, key: song.key || '', section: song.section || '', mass: song.mass || null, num: song.num || '' };
  const h = hash32(JSON.stringify(s));
  if (h === lead.songHash) return;
  lead.songHash = h;
  publish(BASE + lead.key.room + '/song', await signed({ song: s, h, sid: lead.sid, ts: Date.now() }), true);
  leadState({ songId: song.id, songHash: h }, true);
}
export async function leadSet(set) {
  if (!lead) return;
  const items = (set && set.items || []).map((it) => ({ songId: it.songId, title: it.title || '', part: it.part || '', shift: it.shift || 0 }));
  const s = { name: set ? set.name : '', kind: set ? set.kind : '', date: set ? set.date : '', items };
  const h = hash32(JSON.stringify(s));
  if (h === lead.setHash) return;
  lead.setHash = h;
  publish(BASE + lead.key.room + '/set', await signed({ set: s, h, sid: lead.sid, ts: Date.now() }), true);
}
export async function stopLeading() {
  if (!lead) return;
  try {
    lead.state = { ...lead.state, live: false };
    const st = { ...lead.state, sid: lead.sid, seq: ++lead.seq, ts: Date.now() };
    publish(BASE + lead.key.room + '/state', await signed(st), true);
  } catch (e) { /* nada */ }
  clearInterval(lead.pt); clearInterval(lead.kt); clearTimeout(lead.pend);
  const l = links; links = [];
  setTimeout(() => l.forEach((x) => x.close()), 600);
  lead = null;
  patch({ role: null, status: 'off', peers: [], links: 0 });
}

/* ---------- quien sigue ---------- */
let fol = null;   // { room, pub, me, last }
export function follow(room, { role = 'cantar', instrument = '', name = '' } = {}) {
  room = normRoom(room);
  if (!room) return;
  if (fol && fol.room === room && links.length) { fol.role = role; sayHi(); return; }
  fol = { room, pub: null, key: null, me: load('me', null) || uid(8), role, instrument, name, best: { sid: '', seq: -1, ts: 0 } };
  save('me', fol.me);
  const t = BASE + room + '/';
  patch({ role: 'follow', room, state: null, song: null, set: null, verified: false });
  connect(room, onFollowMsg, [t + '#']);
  clearInterval(fol.hi); fol.hi = setInterval(sayHi, 30000);
  setTimeout(sayHi, 1200);
}
export function setFollowRole(role, instrument) { if (fol) { fol.role = role; if (instrument != null) fol.instrument = instrument; sayHi(); } }
function sayHi() {
  if (!fol) return;
  publish(BASE + fol.room + '/hi', JSON.stringify({ id: fol.me, r: fol.role, i: fol.instrument || '', n: (setting('name') || '').slice(0, 24), at: Date.now() }), false);
}
export function unfollow() {
  if (fol) clearInterval(fol.hi);
  fol = null; disconnect();
  patch({ role: null, status: 'off', state: null, song: null, set: null, room: null });
}
async function verify(text) {
  if (!fol || !fol.key) return null;
  try {
    const m = JSON.parse(text);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, fol.key, unb64(m.s), new TextEncoder().encode(m.p));
    return ok ? JSON.parse(m.p) : null;
  } catch (e) { return null; }
}
const pending = [];
async function onFollowMsg(topic, text) {
  if (!fol) return;
  const t = BASE + fol.room + '/';
  if (topic === t + 'hello') {
    try {
      const h = JSON.parse(text);
      const raw = unb64(h.pub);
      if ((await roomIdOf(raw)) !== fol.room) return;                 // no es la clave de esta sala
      fol.key = await crypto.subtle.importKey('raw', raw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      patch({ leader: h.name || '', verified: true });
      const q = pending.splice(0); for (const [tp, tx] of q) onFollowMsg(tp, tx);
    } catch (e) { /* nada */ }
    return;
  }
  if (!fol.key) { if (topic !== t + 'hi') { pending.push([topic, text]); if (pending.length > 10) pending.shift(); } return; }
  if (topic === t + 'state') {
    const st = await verify(text);
    if (!st) return;
    const b = fol.best;
    if (st.sid === b.sid && st.seq <= b.seq) return;               // viejo o repetido (llega por los dos servidores)
    if (st.sid !== b.sid && st.ts < b.ts) return;
    fol.best = { sid: st.sid, seq: st.seq, ts: st.ts };
    patch({ state: st, at: Date.now(), delay: Math.max(0, Date.now() - st.ts) });
  } else if (topic === t + 'song') {
    const m = await verify(text);
    if (m && m.song && (!live.value.song || live.value.song.h !== m.h)) patch({ song: { ...m.song, h: m.h } });
  } else if (topic === t + 'set') {
    const m = await verify(text);
    if (m && m.set && (!live.value.set || live.value.set.h !== m.h)) patch({ set: { ...m.set, h: m.h } });
  }
}
/** ¿hay alguien dirigiendo ahora? (para el aviso «El grupo está en vivo») */
export const isLiveNow = computed(() => {
  const v = live.value;
  return v.role === 'follow' && v.state && v.state.live && Date.now() - (v.state.ts || 0) < 6 * 3600e3;
});
