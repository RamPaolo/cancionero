// Qué pedazo de la canción queda a la vista (src/ui/vista.js): se mueve lo menos posible y lo que cantan siempre se ve
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vista } from '../src/ui/vista.js';
const hoja = (n, h = 40, de = 60) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i, [de + i * h, de + (i + 1) * h - 4]]));
const M = (L, y, alto = 700) => ({ L, y, alto, arriba: 50, abajo: 60, max: Math.max(0, Object.values(L).at(-1)[1] + 200 - alto) });
const visible = (m, l) => m.L[l][0] >= m.y + m.arriba - 2 && m.L[l][1] <= m.y + m.alto - m.abajo + 2;
/** deja pasar s segundos y mueve la pantalla donde diga */
function pasa(V, m, e, t0, s) { let n = 0; for (let t = t0; t < t0 + s; t += 0.25) { const y = V.mira(t, m, e); if (y != null) { m.y = y; n++; } } return n; }

test('si la letra entra en la pantalla, se ve entera y no se mueve, cante lo que cante', () => {
  const V = new Vista(), m = M(hoja(12), 0); let n = 0;
  for (let k = 0; k < 20; k++) n += pasa(V, m, { nivel: 3, line: (k * 7) % 12 }, k * 4, 4);
  assert.equal(n, 0); for (let l = 0; l < 12; l++) assert.ok(visible(m, l));
});
test('si entra justa (tapada por el dibujo de arriba), se acomoda una sola vez', () => {
  const V = new Vista(), m = M(hoja(14, 40, 190), 0); const n = pasa(V, m, { nivel: 1, z: [] }, 0, 6) + pasa(V, m, { nivel: 3, line: 13 }, 6, 6) + pasa(V, m, { nivel: 3, line: 0 }, 12, 6);
  assert.equal(n, 1); for (let l = 0; l < 14; l++) assert.ok(visible(m, l), 'renglón ' + l);
});
test('larga: sigue el renglón y deja ver lo que viene', () => {
  const V = new Vista(), m = M(hoja(45), 0); let n = 0;
  for (let l = 0; l < 45; l++) { n += pasa(V, m, { nivel: 3, line: l }, l * 4, 4); assert.ok(visible(m, l), 'renglón ' + l); if (l < 43) assert.ok(visible(m, l + 1) && visible(m, l + 2)); }
  assert.ok(n <= 5, 'pocos movimientos: ' + n);
});
test('larga y solo se sabe la parte: muestra la parte entera', () => {
  const V = new Vista(), m = M(hoja(45), 0); pasa(V, m, { nivel: 2, lines: [26, 27, 28, 29, 30] }, 0, 2); for (let l = 26; l <= 30; l++) assert.ok(visible(m, l));
});
test('larga y sin saber el lugar: se queda quieta si lo más probable ya se ve; si no, va a donde se vea más', () => {
  const V = new Vista(), m = M(hoja(45), 0); assert.equal(pasa(V, m, { nivel: 1, z: [[3, 0.4], [30, 0.35], [8, 0.2]] }, 0, 5), 0);
  assert.equal(pasa(V, m, { nivel: 1, z: [[30, 0.5], [33, 0.3], [3, 0.1]] }, 5, 5), 1); assert.ok(visible(m, 30) && visible(m, 33));
});
test('duda de la canción: no se mueve nada', () => { const V = new Vista(), m = M(hoja(45), 400); assert.equal(pasa(V, m, { nivel: 0, z: [[0, 0.9]] }, 0, 5), 0); });
