// Pruebas del oído: el seguidor (que no salte de una estrofa a otra), los acordes, los sonidos de la letra y la descarga
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildModel } from '../src/lib/song.js';
import { Seguidor, HZ } from '../src/engine/seguidor.js';
import { Moldes } from '../src/engine/acordes.js';
import { textPhones, FON, IGUAL } from '../src/engine/fonemas.js';

const book = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url)));
const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));

/** «canta» una canción cuadro por cuadro: qué acorde suena y qué sonido de la letra, según la propia hoja */
function canta(S, id, { de = 0, hasta = 99, seg = 4, letra = false, acordes = true, oye = 0.7, rnd = azar(1), raro = null, cada = null } = {}) {
  const c = S.song(id).c, T = S.moldes.T, out = [], qs = [];
  for (let q = 0; q < c.inst.length; q++) if (!c.inst[q].instr) qs.push(q);
  let n = 0;
  for (const q of qs.slice(de, hasta)) {
    const I = c.inst[q], F = Math.round(seg * HZ); let was = -1;
    for (let f = 0; f < F; f++) {
      const u = f / F, i = u < 0.8 ? I.a + Math.floor((u / 0.8) * I.np) : I.rest, kc = raro && raro(q, f) != null ? raro(q, f) : c.ch[i];
      const v = new Float32Array(12); let s = 0;
      for (let p = 0; p < 12; p++) { v[p] = (kc >= 0 ? T[kc][p] : 0.3) + 0.25 * rnd(); s += v[p] * v[p]; }
      s = Math.sqrt(s); for (let p = 0; p < 12; p++) v[p] /= s;
      let P = null;
      if (letra) { P = new Float32Array(36).fill(0.0003); P[0] = 0.99; if (i !== was && c.kind[i] === 0 && rnd() < oye) { P.fill(0.002); P[c.ph[i]] = 0.85; P[0] = 0.1; } was = i; }
      S.hearFrame({ P, C: acordes ? S.moldes.score(v).slice() : null, hay: letra ? (u < 0.8 ? 0.95 : 0.2) : -1, level: -30 });
      n++; if (n % 3 === 0) { const r = S.view([], 0); out.push({ q, line: I.line, r }); if (cada) cada(q, f, r); }
    }
  }
  return out;
}
function azar(a) { return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; }
const bien = (R, id) => R.filter((x) => x.r.song && x.r.song.id === id && x.r.pos && x.r.pos.line === x.line).length / R.length;

test('acordes: cada molde se reconoce a sí mismo', () => {
  const M = new Moldes();
  for (const [tok, pcs] of [['Am', [9, 0, 4]], ['G', [7, 11, 2]], ['F#m', [6, 9, 1]], ['Bb', [10, 2, 5]]]) {
    const i = M.tok(tok), c = new Float32Array(12); for (const p of pcs) c[p] = 1 / Math.sqrt(3);
    const s = M.score(c); let b = 0; for (let k = 0; k < M.T.length; k++) if (s[k] > s[b]) b = k;
    assert.equal(b, i, tok);
  }
});

test('letra → sonidos: la h no suena, «que/qui», «ñ», y la z suena como s', () => {
  assert.equal(textPhones('hoy').length, 1);
  assert.ok(textPhones('niño').some((x) => FON[x.p] === 'ɲ'));
  assert.equal(textPhones('que').length, 2);
  assert.equal(textPhones('quién')[0].p, textPhones('casa')[0].p);
  assert.equal(IGUAL[textPhones('luz')[2].p], IGUAL[textPhones('los')[2].p]);
  for (const x of textPhones('corazón, ¡niño! (x2)')) assert.ok(x.p > 0 && x.p < 36 && x.i >= 0);
});

test('solo con acordes: sigue la canción completa, renglón por renglón', () => {
  for (const id of ['s15', 's16', 's07', 's20']) {
    const S = new Seguidor({ library: lib, setlist: [id] }); S.setCurrent(id, 0);
    const R = canta(S, id, { hasta: 14 });
    assert.ok(bien(R, id) > 0.8, id + ': ' + Math.round(100 * bien(R, id)) + ' %');
  }
});

test('no salta de una estrofa a otra porque un ratito suenen otros acordes', () => {
  const S = new Seguidor({ library: lib, setlist: ['s15'] }); S.setCurrent('s15', 0);
  const c = S.song('s15').c, far = c.ch[c.inst[c.inst.length - 2].a + 3]; let saltos = 0, last = null;
  canta(S, 's15', { hasta: 12, raro: (q, f) => (q % 4 === 2 && f > 30 && f < 70 ? far : null), cada: (q, f, r) => { if (r.pos) { if (last != null && r.pos.q !== last && r.pos.q !== last + 1) saltos++; last = r.pos.q; } } });
  assert.equal(saltos, 0);
});

test('si empiezan por otra estrofa, la letra lo lleva ahí', () => {
  const S = new Seguidor({ library: lib, setlist: ['s15'] }); S.setCurrent('s15', 0);
  const R = canta(S, 's15', { de: 8, hasta: 14, letra: true });
  assert.ok(bien(R.slice(Math.round(R.length / 3)), 's15') > 0.75, 'después de dos renglones ya está ahí (' + Math.round(100 * bien(R.slice(Math.round(R.length / 3)), 's15')) + ' %)');
});

test('sin elegir canción: la reconoce por la letra y los acordes', () => {
  const S = new Seguidor({ library: lib, setlist: [] });
  const R = canta(S, 's10', { hasta: 6, letra: true }), end = R[R.length - 1].r;
  assert.equal(end.song && end.song.id, 's10');
  const A = new Seguidor({ library: lib, setlist: [] });
  const Z = canta(A, 's10', { hasta: 6, letra: true, acordes: false });               // a capela
  assert.equal(Z[Z.length - 1].r.song && Z[Z.length - 1].r.song.id, 's10');
});

test('en el repertorio pasa solo a la canción que sigue, y no se adelanta', () => {
  const S = new Seguidor({ library: lib, setlist: ['s15', 's16', 's07'] }); S.setCurrent('s15', 0);
  const A = canta(S, 's15', { letra: true });
  assert.ok(A.slice(0, Math.round(A.length * 0.9)).every((x) => x.r.song.id === 's15'), 'no se va antes de terminar');
  const B = canta(S, 's16', { hasta: 5, letra: true });
  assert.equal(B[B.length - 1].r.song.id, 's16');
  const C = new Seguidor({ library: lib, setlist: ['s15', 's16', 's07'] }); C.setCurrent('s15', 0); C.lock(true);
  canta(C, 's15', { letra: true }); const F = canta(C, 's16', { hasta: 5, letra: true });
  assert.equal(F[F.length - 1].r.song.id, 's15', 'con el seguro puesto no cambia de canción');
});

test('tocar un renglón lo lleva ahí al instante', () => {
  const S = new Seguidor({ library: lib, setlist: ['s15'] }); S.setCurrent('s15', 0);
  canta(S, 's15', { hasta: 3 });
  const I = S.song('s15').c.inst[9]; S.anchor(I.block, I.line, I.oi);
  const r = S.view([], 0); assert.equal(r.pos.line, I.line);
});

test('aprende cuánto dura cada renglón', () => {
  const S = new Seguidor({ library: lib, setlist: ['s16'] }); S.setCurrent('s16', 0);
  canta(S, 's16', { hasta: 8, seg: 5.2 });
  const r = S.ritmo(); assert.ok(r && r.id === 's16');
  const v = Object.values(r.d); v.sort((a, b) => a - b); assert.ok(v.length >= 4 && Math.abs(v[v.length >> 1] - 5.2) < 0.6, JSON.stringify(r.d));
});

/* ---------- la descarga: como en el celular, con la conexión cortándose ---------- */
test('descarga: sigue desde donde quedó, reintenta lo que llega cortado o dañado, y no baja dos veces', async () => {
  const { webcrypto } = await import('node:crypto');
  const datos = new Uint8Array(1000).map((_, i) => (i * 7) % 251), piezas = [];
  const sha = async (b) => [...new Uint8Array(await webcrypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);
  for (let i = 0; i < 10; i++) { const b = datos.slice(i * 100, (i + 1) * 100); piezas.push({ f: 'p' + i, n: 100, h: await sha(b) }); }
  const ix = { ver: 'x', total: 1000, piezas, archivos: [] }, mem = new Map(), ls = new Map(), pedidos = [];
  const cache = { match: async (k) => { const r = mem.get(k); return r ? r.clone() : undefined; }, put: async (k, r) => { mem.set(k, r); } };
  globalThis.caches = { open: async () => cache, delete: async () => { mem.clear(); return true; } };
  globalThis.localStorage = { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: (k) => ls.delete(k) };
  globalThis.document = { baseURI: 'https://ejemplo.pe/cancionero/' };
  globalThis.window = globalThis.window || { addEventListener() {} };
  const st = globalThis.setTimeout; globalThis.setTimeout = (f, ms, ...a) => st(f, ms >= 15000 ? ms : Math.min(ms, 2), ...a);       // sin esperar de verdad entre intentos
  let modo = 'corta';
  globalThis.fetch = async (u) => {
    const f = String(u).split('/').pop(); pedidos.push(f);
    if (f === 'indice.json') return new Response(JSON.stringify(ix));
    const i = +f.slice(1), b = datos.slice(i * 100, (i + 1) * 100), k = pedidos.filter((x) => x === f).length;
    if (modo === 'corta' && i >= 4) throw new TypeError('Failed to fetch');
    if (modo === 'bien' && i === 6 && k % 9 < 2) return new Response(b.slice(0, 40));                // llega a medias
    if (modo === 'bien' && i === 8 && k % 9 === 1) { const c = b.slice(); c[3] ^= 1; return new Response(c); }      // llega dañada
    return new Response(b);
  };
  const d = await import('../src/oido/descarga.js');
  await assert.rejects(d.bajar());
  assert.equal(d.bajada.value.status, 'error'); assert.equal(d.oidoListo(), false);
  assert.ok(d.bajada.value.got >= 400 && d.bajada.value.got <= 1000, 'lo que llegó queda guardado (' + d.bajada.value.got + ')');
  modo = 'bien'; pedidos.length = 0;
  const a = d.bajar(), b = d.bajar(); assert.equal(a, b, 'una sola descarga a la vez'); await a;
  assert.equal(d.bajada.value.status, 'ready'); assert.equal(d.oidoListo(), true); assert.equal(d.bajada.value.got, 1000);
  assert.ok(!pedidos.some((x) => ['p0', 'p1', 'p2', 'p3'].includes(x)), 'no vuelve a pedir lo que ya tenía');
  for (let i = 0; i < 10; i++) { const r = await cache.match('oido/' + d.VER + '/p' + i); assert.deepEqual(new Uint8Array(await r.arrayBuffer()), datos.slice(i * 100, (i + 1) * 100)); }
  globalThis.setTimeout = st;
});
