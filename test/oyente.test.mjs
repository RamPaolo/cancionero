// El oyente (src/engine/oyente.js): cambia de canción rápido y sin equivocarse, y solo señala lo que sabe
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildModel } from '../src/lib/song.js';
import { Oyente } from '../src/engine/oyente.js';
import { HZ } from '../src/engine/seguidor.js';
const book = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url)));
const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) }));
function azar(a) { return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; }
/** «canta» renglones de una canción (por número de renglón): acordes y sonidos de la letra; mal: no se entiende nada de la letra */
function canta(O, id, lines, { seg = 4, letra = true, oye = 0.6, rnd = azar(3), mal = false } = {}) {
  const c = O.D.song(id).c, T = O.moldes.T, out = [];
  for (const li of lines) {
    const I = c.inst.find((x) => x.line === li), F = Math.round(seg * HZ); let was = -1;
    for (let f = 0; f < F; f++) {
      const u = f / F, i = u < 0.8 ? I.a + Math.floor((u / 0.8) * I.np) : I.rest, v = new Float32Array(12); let s = 0;
      for (let p = 0; p < 12; p++) { v[p] = (c.ch[i] >= 0 ? T[c.ch[i]][p] : 0.3) + 0.25 * rnd(); s += v[p] * v[p]; } s = Math.sqrt(s); for (let p = 0; p < 12; p++) v[p] /= s;
      let P = null; if (letra) { P = new Float32Array(36).fill(0.0003); P[0] = 0.99; if (i !== was && c.kind[i] === 0 && rnd() < oye) { P.fill(0.002); P[mal ? 2 + Math.floor(rnd() * 34) : c.ph[i]] = 0.85; P[0] = 0.1; } was = i; }
      O.oye({ P, C: O.moldes.score(v).slice(), hay: letra ? (u < 0.8 ? 0.95 : 0.2) : -1, level: -30 });
      if (f % 2 === 0) out.push({ li, id, u, r: O.ver([], 0, letra), cur: O.cur, t: O.t });
    }
  }
  return out;
}
const nuevo = (lista, id, x = {}) => { const O = new Oyente({ library: lib, setlist: lista, ...x }); O.actual(id, 0, null, true); return O; };

test('cambian a una canción que NO está en la lista: pasa sola en menos de 4 s, en el renglón que cantan', () => {
  const O = nuevo(['s07'], 's07'); canta(O, 's07', [0, 1, 0, 1, 2, 3]); const t0 = O.t, R = canta(O, 's09', [0, 1, 3, 4, 5]);
  const k = R.find((x) => x.cur === 's09'); assert.ok(k, 'pasó'); assert.ok(k.t - t0 < 4, (k.t - t0).toFixed(1) + ' s');
  assert.ok(R.slice(-60).filter((x) => x.r.pos && x.r.pos.line === x.li).length > 40, 'queda en el renglón');
});
test('entran por el coro o por otra estrofa: también la reconoce', () => {
  const O = nuevo(['s07', 's16'], 's07'); canta(O, 's07', [0, 1, 2, 3]); const t0 = O.t, R = canta(O, 's16', [9, 11, 14]); const k = R.find((x) => x.cur === 's16'); assert.ok(k && k.t - t0 < 7, k ? (k.t - t0).toFixed(1) + ' s' : 'nunca');
});
test('no se va a otra canción por un renglón que también está en la de ahora («Lo siento en mis manos…»)', () => {
  const O = nuevo(['s16'], 's16'); const R = [...canta(O, 's16', [0, 1, 2, 3, 4, 5, 6]), ...canta(O, 's04', [1, 2], { seg: 5 })]; assert.ok(R.every((x) => x.cur === 's16'));
});
test('solo con acordes nunca salta a una canción que no está en la lista', () => {
  const O = nuevo(['s07'], 's07'); canta(O, 's07', [0, 1, 2, 3], { letra: false }); const R = canta(O, 's10', [0, 1, 0, 1, 2, 3, 4], { letra: false }); assert.ok(R.every((x) => x.cur === 's07'));
});
test('si no se entiende la letra o no calza, deja de señalar el renglón (y no salta)', () => {
  const O = nuevo(['s15'], 's15'); canta(O, 's15', [1, 2, 3]); const R = canta(O, 's15', [4, 6, 7, 10, 11, 12], { mal: true, rnd: azar(9) }), fin = R.slice(Math.round(R.length / 2));
  assert.ok(fin.filter((x) => x.r.nivel >= 3).length < fin.length * 0.5, 'señala ' + Math.round((100 * fin.filter((x) => x.r.nivel >= 3).length) / fin.length) + ' %'); assert.ok(R.every((x) => x.cur === 's15'));
});
test('cantando en orden señala el renglón casi siempre', () => {
  const O = nuevo(['s15'], 's15'), R = canta(O, 's15', [1, 2, 3, 4, 6, 7, 6, 7, 10, 11, 12, 13]); assert.ok(R.filter((x) => x.r.nivel === 3 && Math.abs(x.r.pos.line - x.li) <= 2).length > R.length * 0.8);
});
test('si quien dirige cambia a mano, no vuelve sola a la anterior aunque sigan cantándola un ratito', () => {
  const O = nuevo(['s07', 's15'], 's07'); canta(O, 's07', [0, 1, 0, 1]); O.actual('s15', 0, null); const R = canta(O, 's07', [2, 3]); assert.ok(R.every((x) => x.cur === 's15'));
});
test('repiten la canción entera desde el comienzo: vuelve al comienzo', () => {
  const O = nuevo(['s09'], 's09'); canta(O, 's09', [0, 1, 3, 4, 5, 6, 7, 9, 10, 11, 9, 10, 11], { seg: 3 }); const R = canta(O, 's09', [0, 1, 0, 1], { seg: 4 }); assert.ok(R.slice(-50).filter((x) => x.r.pos && x.r.pos.line <= 1 || (x.r.pos && [6, 7].includes(x.r.pos.line))).length > 30);
});
