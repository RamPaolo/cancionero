/* Buzón del encargado: cada celular avisa que tiene la app (con el nombre que puso) y manda sus propuestas
   (canciones nuevas o correcciones). Viaja por los mismos servidores públicos de «En vivo», CIFRADO para el
   encargado: solo su equipo (que tiene la llave del buzón) puede leerlo. Cada mensaje queda guardado en el servidor
   hasta que el celular lo cambia; si el servidor lo pierde, el celular lo vuelve a mandar la próxima vez que abre la app.
   Las respuestas del encargado (aprobada / no por ahora) llegan dentro del cancionero publicado (GitHub). */
import { signal } from '@preact/signals';
import { MqttLink } from './mqtt.js';
import { BROKERS } from './room.js';
import {
  load, save, book, setting, isAdmin, deviceId, myProps, members, inbox, decisions, notify, displayTitle, songById,
} from '../state/store.js';
import { hash32, uid } from '../lib/util.js';

const te = new TextEncoder(), td = new TextDecoder();
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const EC = { name: 'ECDH', namedCurve: 'P-256' };

/** llave del buzón (solo en el equipo del encargado; la pública va en el cancionero) */
export async function buzonKeys() {
  let k = load('buzon', null);
  if (k && k.priv && k.pub) return k;
  const kp = await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  k = { priv: b64(await crypto.subtle.exportKey('pkcs8', kp.privateKey)), pub: b64(await crypto.subtle.exportKey('raw', kp.publicKey)), at: Date.now() };
  save('buzon', k);
  return k;
}
async function aesFrom(bits) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...new Uint8Array(bits), ...te.encode('fdp3-buzon')])));
  return crypto.subtle.importKey('raw', d, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
/** cifra para el encargado (solo su llave lo abre) */
export async function sealFor(pubB64, obj) {
  const pub = await crypto.subtle.importKey('raw', unb64(pubB64), EC, false, []);
  const eph = await crypto.subtle.generateKey(EC, true, ['deriveBits']);
  const key = await aesFrom(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, eph.privateKey, 256));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, e: b64(await crypto.subtle.exportKey('raw', eph.publicKey)), iv: b64(iv), c: b64(c) });
}
export async function openSealed(privB64, text) {
  try {
    const m = JSON.parse(text);
    const priv = await crypto.subtle.importKey('pkcs8', unb64(privB64), EC, false, ['deriveBits']);
    const pub = await crypto.subtle.importKey('raw', unb64(m.e), EC, false, []);
    const key = await aesFrom(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, priv, 256));
    const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, key, unb64(m.c));
    return JSON.parse(td.decode(p));
  } catch (e) { return null; }
}
async function gidOf(pubB64) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('fdp3-grupo:' + pubB64)));
  return Array.from(h.slice(0, 6), (x) => x.toString(16).padStart(2, '0')).join('');
}
const brokers = () => setting('brokerOverride') || BROKERS;

/** abre conexión con los servidores, hace lo suyo y cierra (o queda abierta mientras se mira el buzón) */
function linkAll(onMessage, subs) {
  const links = brokers().map((url) => { const l = new MqttLink(url, { onMessage }); for (const t of subs) l.subscribe(t); return l; });
  return { links, publish: (t, p, r) => links.forEach((l) => l.publish(t, p, r)), close: () => links.forEach((l) => l.close()), open: () => links.some((l) => l.state === 'open') };
}

/* ---------- los demás: «tengo la app» y sus propuestas ---------- */
const standalone = () => (typeof matchMedia !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches)) || navigator.standalone === true;
function osName() {
  const u = navigator.userAgent || '';
  if (/android/i.test(u)) return 'Android';
  if (/iphone|ipad|ipod/i.test(u)) return 'iPhone';
  if (/windows/i.test(u)) return 'Windows';
  if (/mac os/i.test(u)) return 'Mac';
  return 'otro';
}
export const announceState = signal({ at: load('annAt', 0), ok: false });
let annBusy = false;
/** avisa al encargado (cifrado) que este celular tiene la app, y le deja sus propuestas pendientes */
export async function announce({ force } = {}) {
  const b = book.value;
  const pub = b && b.admin && b.admin.pub;
  if (!pub || isAdmin.value || annBusy || (typeof navigator !== 'undefined' && navigator.onLine === false)) return false;
  const dev = deviceId();
  if (!load('firstSeen', 0)) save('firstSeen', Date.now());
  const pend = myProps.value.filter((p) => p.status === 'pending');
  const me = { dev, n: (setting('name') || '').slice(0, 40), i: setting('role') || '', inst: standalone(), os: osName(), ver: typeof __APPV__ !== 'undefined' ? __APPV__ : '', first: load('firstSeen', Date.now()), last: Date.now(), props: pend.length };
  const sig = hash32(pub + '|' + me.n + '|' + me.i + '|' + me.inst + '|' + me.ver + '|' + JSON.stringify(pend.map((p) => p.id + p.at)));
  const last = load('annSig', '');
  if (!force && last === sig && Date.now() - load('annAt', 0) < 12 * 3600e3) return true;
  annBusy = true;
  try {
    const gid = await gidOf(pub);
    const mMsg = await sealFor(pub, me);
    const pMsg = pend.length ? await sealFor(pub, { dev, by: me.n, items: pend }) : '';
    const con = linkAll(() => {}, []);
    con.publish('fdp3/g/' + gid + '/m/' + dev, mMsg, true);
    con.publish('fdp3/g/' + gid + '/p/' + dev, pMsg, true);
    await new Promise((r) => setTimeout(r, 2500));
    const sent = con.open();
    setTimeout(() => con.close(), 1500);
    if (sent) { save('annSig', sig); save('annAt', Date.now()); announceState.value = { at: Date.now(), ok: true }; }
    return sent;
  } catch (e) { console.warn('buzón', e); return false; } finally { annBusy = false; }
}

/** una propuesta nueva (canción nueva o corrección) */
export function propose({ kind, songId, song, note }) {
  const base = songId ? songById.value.get(songId) : null;
  const p = {
    id: 'p' + uid(9), kind, songId: songId || null, at: Date.now(), by: (setting('name') || '').trim(), dev: deviceId(), note: (note || '').trim(), status: 'pending',
    song: { title: song.title || '', author: song.author || '', src: song.src || '', key: song.key || '', section: song.section || '', mass: song.mass || null, refs: song.refs || [] },
    base: base ? hash32(String(base.src || '')) : null, baseTitle: base ? displayTitle(base) : null,
  };
  myProps.value = [p, ...myProps.value];
  announce({ force: true });
  return p;
}
/** las respuestas del encargado llegan en el cancionero publicado */
export function applyDecisions(b) {
  const dec = (b && b.decisions) || {};
  let changed = false;
  const next = myProps.peek().map((p) => {
    const d = dec[p.id];
    if (!d || p.status !== 'pending') return p;
    changed = true;
    return { ...p, status: d.ok ? 'ok' : 'no', dnote: d.note || '', dat: d.at || Date.now(), songId: d.songId || p.songId };
  });
  if (changed) {
    myProps.value = next;
    notify('Paolo respondió a tus propuestas', { kind: 'ok', ms: 5000 });
    announce({ force: true });                  // para quitarlas del buzón
  }
}
export function withdraw(id) {
  myProps.value = myProps.value.filter((p) => p.id !== id);
  announce({ force: true });
}

/* ---------- el encargado: leer el buzón ---------- */
export const inboxState = signal({ status: 'off', at: 0 });
let inboxCon = null, inboxT = 0;
/** se conecta un rato (o mientras se mira) y trae lo que dejaron los celulares */
export async function syncInbox({ keep } = {}) {
  if (!isAdmin.value) return;
  const k = await buzonKeys();
  const gid = await gidOf(k.pub);
  clearTimeout(inboxT);
  if (!inboxCon) {
    inboxState.value = { ...inboxState.value, status: 'connecting' };
    inboxCon = linkAll(async (topic, text) => {
      if (!text) return;
      const parts = topic.split('/');
      const obj = await openSealed(k.priv, text);
      if (!obj) return;
      if (parts[3] === 'm') receiveMember(obj);
      else if (parts[3] === 'p') receiveProps(obj);
      inboxState.value = { status: 'on', at: Date.now() };
    }, ['fdp3/g/' + gid + '/m/+', 'fdp3/g/' + gid + '/p/+']);
  }
  if (!keep) inboxT = setTimeout(stopInbox, 20000);
}
export function stopInbox() { clearTimeout(inboxT); if (inboxCon) { inboxCon.close(); inboxCon = null; } inboxState.value = { ...inboxState.value, status: 'off' }; }
function receiveMember(m) {
  if (!m || !m.dev) return;
  const cur = members.value[m.dev];
  if (cur && (cur.last || 0) >= (m.last || 0)) return;
  members.value = { ...members.value, [m.dev]: { ...cur, ...m, seen: Date.now() } };
}
function receiveProps(bundle) {
  if (!bundle || !Array.isArray(bundle.items)) return;
  let add = 0;
  const next = { ...inbox.value };
  for (const p of bundle.items) {
    if (!p || !p.id || decisions.value[p.id] || next[p.id]) continue;
    next[p.id] = { ...p, dev: bundle.dev || p.dev, got: Date.now() };
    add++;
  }
  if (add) { inbox.value = next; notify(add === 1 ? 'Llegó una propuesta nueva' : 'Llegaron ' + add + ' propuestas nuevas', { kind: 'ok' }); }
}
