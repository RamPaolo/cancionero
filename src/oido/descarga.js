/* Baja el oído de la voz UNA vez y lo deja guardado en el celular.
   Antes era un solo archivo de 40 MB y, si la conexión parpadeaba, se perdía todo («Failed to fetch»). Ahora:
   - son piezas de ~2 MB; cada una que llega queda guardada, así que si se corta sigue desde donde quedó (aunque se cierre
     la app);
   - cada pieza se reintenta sola varias veces, y si la página no responde se pide a la copia que está en GitHub;
   - se comprueba que cada pieza llegó entera (su huella);
   - no se baja dos veces (antes el reconocedor la volvía a pedir por su cuenta). */
import { signal } from '@preact/signals';

export const VER = 'v9';                            // v9 (24 dic): también con eco de iglesia, la asamblea cantando detrás y gente que habla
const ANTES = ['v8', 'v7'];                           // versiones anteriores que siguen sirviendo mientras baja la nueva (sin que nadie haga nada)
const dirDe = (v) => 'oido/' + v + '/', cacheDe = (v) => 'fdp3-oido-' + v, DIR = dirDe(VER), CACHE = cacheDe(VER), FLAG = 'fdp3.oido7';
const RESPALDO = 'https://raw.githubusercontent.com/RamPaolo/cancionero/main/' + DIR;
const read = () => { try { return JSON.parse(localStorage.getItem(FLAG) || 'null') || {}; } catch (e) { return {}; } };
const save = (o) => { try { localStorage.setItem(FLAG, JSON.stringify(o)); } catch (e) { /* sin memoria */ } };
export const oidoListo = () => { const v = read().ok; return v === VER || ANTES.includes(v); };
export const oidoAlDia = () => read().ok === VER;
export const bajada = signal({ status: oidoListo() ? 'ready' : 'off', got: 0, total: read().total || 0, error: null, nuevo: null });      // nuevo: lo mismo, cuando ya hay uno andando y baja otro mejor
const patch0 = (o) => { bajada.value = { ...bajada.value, ...o }; }, patch = patch0;
export const oidoSupported = () => typeof window !== 'undefined' && typeof WebAssembly === 'object' && typeof Worker === 'function' && 'caches' in window && typeof DecompressionStream === 'function';

// si la otra vez quedó a medias (y cerraron la app), que el botón diga cuánto falta
if (oidoSupported() && !oidoListo() && read().total) caches.open(CACHE).then(async (c) => {
  let got = 0; for (const k of await c.keys()) { const m = await c.match(k); got += +(m && m.headers.get('x-n')) || 0; }
  if (got && bajada.value.status === 'off') patch({ got });
}).catch(() => {});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function sha(buf) { return crypto.subtle ? hex(await crypto.subtle.digest('SHA-256', buf)).slice(0, 16) : null; }

/** una pieza, con reintentos: si en 15 s no llega nada, se corta y se vuelve a pedir */
async function piece(p, onBytes, stop) {
  let err = null;
  for (let k = 0; k < 8; k++) {
    if (stop.v) throw new Error('detenido');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { patch({ note: 'Sin internet: sigue solo cuando vuelva' }); await Promise.race([new Promise((r) => window.addEventListener('online', r, { once: true })), wait(15000)]); patch({ note: null }); }
    const base = k % 3 === 2 ? RESPALDO : new URL(DIR, document.baseURI).href;
    const ctl = new AbortController(); let tm = setTimeout(() => ctl.abort(), 15000), got = 0;
    try {
      const r = await fetch(base + p.f, { signal: ctl.signal, cache: k ? 'reload' : 'default' });
      if (!r.ok) throw new Error('respuesta ' + r.status);
      const parts = []; const rd = r.body.getReader();
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        clearTimeout(tm); tm = setTimeout(() => ctl.abort(), 15000);
        parts.push(value); got += value.length; onBytes(value.length);
      }
      clearTimeout(tm);
      const buf = new Uint8Array(got); let o = 0; for (const x of parts) { buf.set(x, o); o += x.length; }
      if (got !== p.n) throw new Error('llegó incompleta');
      const h = await sha(buf); if (h && h !== p.h) throw new Error('llegó dañada');
      return buf;
    } catch (e) { clearTimeout(tm); err = e; onBytes(-got); await wait(Math.min(12000, 600 * 2 ** k)); }
  }
  throw new Error('La conexión se cortó varias veces (' + ((err && err.message) || 'sin respuesta') + ')');
}

let P = null, stop = { v: false };
/** descarga lo que falte. Devuelve cuando está todo guardado. Si ya hay una versión anterior andando, se sigue usando esa mientras tanto */
export function bajar() {
  if (P) return P;
  stop = { v: false }; const st = stop, vieja = oidoListo() && !oidoAlDia() ? read().ok : null, patch = vieja ? (o) => patch0({ nuevo: { ...(bajada.value.nuevo || {}), ...o } }) : patch0;
  P = (async () => {
    patch({ status: 'loading', error: null, note: null });
    try {
      let ix = null;
      for (let k = 0; k < 5 && !ix; k++) {
        const base = k % 2 ? RESPALDO : new URL(DIR, document.baseURI).href;
        try { const r = await fetch(base + 'indice.json', { cache: 'no-store' }); if (r.ok) ix = await r.json(); } catch (e) { /* otra vez */ }
        if (!ix) await wait(800 * 2 ** k);
      }
      if (!ix) throw new Error('No hay internet, o la página no responde');
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* nada */ }
      const c = await caches.open(CACHE); let got = 0;
      const left = [];
      for (const p of ix.piezas) {
        const m = await c.match(DIR + p.f); if (m && +m.headers.get('x-n') === p.n) { got += p.n; continue; }
        let igual = null; if (vieja) { const v = await (await caches.open(cacheDe(vieja))).match(dirDe(vieja) + p.f); if (v && +v.headers.get('x-n') === p.n) igual = v; }      // (el nombre lleva su huella: si no cambió, no se vuelve a bajar)
        if (igual) { await c.put(DIR + p.f, igual); got += p.n; } else left.push(p);
      }
      patch({ got, total: ix.total }); save({ ...(vieja ? { ok: vieja } : null), total: ix.total });
      const onBytes = (n) => { got += n; patch({ got: Math.max(0, got) }); };
      // dos a la vez: más rápido, y si una se corta la otra sigue
      const one = async () => { while (left.length) { const p = left.shift(); const b = await piece(p, onBytes, st); await c.put(DIR + p.f, new Response(b, { headers: { 'x-n': String(p.n), 'content-type': 'application/octet-stream' } })); } };
      await Promise.all([one(), one()]);
      await c.put(DIR + 'indice.json', new Response(JSON.stringify(ix), { headers: { 'content-type': 'application/json' } }));
      save({ ok: VER, total: ix.total, at: Date.now() });
      patch0({ status: 'ready', got: ix.total, total: ix.total, error: null, nuevo: null });
      // lo que guardaba el oído anterior (40 MB) ya no hace falta
      try { localStorage.removeItem('fdp3.voz'); indexedDB.deleteDatabase('/vosk'); caches.delete('fdp3-oido'); for (const v of ANTES) caches.delete(cacheDe(v)); } catch (e) { /* nada */ }
    } catch (e) {
      st.v = true;
      patch({ status: 'error', error: (e && e.message) || 'No se pudo descargar' });
      throw e;
    } finally { P = null; }
  })();
  return P;
}
/** con wifi (o en una computadora) se baja solo, sin que nadie se acuerde: es una sola vez. Con datos del celular, solo si lo piden */
/** ¿falta algo por bajar? 'primera' (no hay oído de la voz), 'mejor' (hay uno más nuevo) o null */
export const porBajar = () => (!oidoSupported() || (bajada.value, oidoAlDia()) ? null : oidoListo() ? 'mejor' : 'primera');
export function bajarSolo() {
  const c = typeof navigator !== 'undefined' && navigator.connection, movil = /Android|iPhone|iPad/i.test(navigator.userAgent || '');
  if (oidoAlDia() || P || !oidoSupported() || navigator.onLine === false || (c && c.saveData) || (movil && !(c && c.type === 'wifi')) || read().borrado) return false;
  bajar().catch(() => {}); return true;
}
/** lo guardado, ya armado: {nombre: ArrayBuffer} (descomprimido) */
export async function leer() {
  const ver = read().ok || VER, DIR = dirDe(ver), c = await caches.open(cacheDe(ver)), r = await c.match(DIR + 'indice.json');
  if (!r) { save({}); patch({ status: 'off' }); return null; }
  const ix = await r.json(), parts = [];
  for (const p of ix.piezas) { const m = await c.match(DIR + p.f); if (!m) { save({}); patch({ status: 'off' }); return null; } parts.push(await m.arrayBuffer()); }
  const all = new Blob(parts), out = {};
  for (const f of ix.archivos) out[f.nombre] = await new Response(all.slice(f.desde, f.desde + f.largo).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return out;
}
export async function borrar() { try { for (const v of [VER, ...ANTES]) await caches.delete(cacheDe(v)); } catch (e) { /* nada */ } save({ borrado: 1 }); patch({ status: 'off', got: 0, error: null }); }
