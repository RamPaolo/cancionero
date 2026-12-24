// Pruebas rápidas de las piezas del cancionero (node --test test/)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { transposeTok, chordOf, chordPcs, detectKey, suggestCapo, closeVoicing, noteName, spellForKey } from '../src/lib/music.js';
import { buildModel, lineText, firstLine, segsOf, parseLine, deVuelta, enOrden } from '../src/lib/song.js';
import { practiceSteps } from '../src/engine/steps.js';
import { targetOf, judgeNotes } from '../src/engine/judge.js';
import { guitarShape } from '../src/lib/voicings.js';
import { easter, season } from '../src/lib/liturgy.js';
import { Oyente } from '../src/engine/oyente.js';

const book = JSON.parse(fs.readFileSync(new URL('../data/canciones.json', import.meta.url)));
const byId = new Map(book.songs.map((s) => [s.id, s]));

test('el cancionero tiene todas sus canciones (67 o más) y las partes de la misa', () => {
  assert.ok(book.songs.length >= 67);
  assert.ok(book.mass.length >= 10);
  for (const s of book.songs) {
    assert.ok(s.id && s.title && typeof s.src === 'string', s.id);
    const m = buildModel(s);
    assert.ok(m.blocks.length > 0, s.id + ' sin partes');
  }
});

test('transponer: cambia el tono sin mover el acorde de su sílaba', () => {
  assert.equal(transposeTok('Am', { shift: 2, spell: 'sharp', notation: 'en' }), 'Bm');
  assert.equal(transposeTok('F#m7', { shift: -1, spell: 'sharp', notation: 'en' }), 'Fm7');
  assert.equal(transposeTok('Bb', { shift: 0, spell: 'flat', notation: 'es' }), 'Sib');
  assert.equal(transposeTok('G7', { shift: 0, spell: 'sharp', notation: 'num' }), '5⁷');   // números de Diego (Do = 1)
  assert.equal(transposeTok('(D/F#)', { shift: 2, spell: 'sharp', notation: 'en' }), '(E/G#)');
  assert.equal(spellForKey(5, false), 'flat');          // Fa mayor se escribe con bemoles
  assert.equal(noteName(10, 'flat', 'en'), 'Bb');
});

test('acordes: notas, tonalidad y cejilla', () => {
  assert.deepEqual(chordPcs(chordOf('C7')).sort((a, b) => a - b), [0, 4, 7, 10]);
  const k = detectKey(['G', 'C', 'D', 'Em', 'G'].map(chordOf));
  assert.equal(k.pc, 7); assert.equal(k.minor, false);
  assert.equal(suggestCapo(['Eb', 'Ab', 'Bb'].map(chordOf)) > 0, true);
  const v = closeVoicing('Am');
  assert.ok(v.right.length >= 3 && v.left < v.right[0]);
  const g = guitarShape('D');
  assert.deepEqual(g.frets, [-1, -1, 0, 2, 3, 2]);
});

test('canción: partes, repeticiones y orden («DE NUEVO CORO»)', () => {
  const m = buildModel(byId.get('s54'));                 // Danos un corazón
  assert.ok(m.blocks.some((b) => /coro/i.test(b.name)));
  assert.ok(m.order.length > m.blocks.length - 1, 'el coro se repite en el orden');
  const steps = practiceSteps(m);
  assert.ok(steps.length > 40);
  assert.equal(steps[0].tok, 'Am');
  assert.ok(lineText(m.lines[firstLine(m, m.order[0])] || { text: '' }).length >= 0);
});

test('juez de práctica: acepta el acorde aunque falte la quinta, rechaza una tecla equivocada', () => {
  const T = targetOf('C');
  assert.equal(judgeNotes([48, 60, 64, 67], T).verdict, 'ok');
  assert.equal(judgeNotes([48, 60, 64], T).verdict, 'ok');
  assert.equal(judgeNotes([48, 60], T).verdict, 'partial');
  assert.equal(judgeNotes([48, 60, 64, 61], T).verdict, 'bad');
});

test('tiempos de la Iglesia: Pascua y Adviento', () => {
  const e = easter(2027);
  assert.equal(e.getUTCMonth(), 2); assert.equal(e.getUTCDate(), 28);   // 28 de marzo de 2027
  assert.equal(season('2026-12-13').id, 'adviento');
  assert.equal(season('2026-12-25').id, 'navidad');
});

test('por cable (solo acordes): se da cuenta de qué canción de la lista tocan y avanza de parte', () => {
  const lib = book.songs.filter((s) => !s.draft).map((s) => ({ id: s.id, model: buildModel(s) })), O = new Oyente({ library: lib, setlist: ['s60', 's54', 's05'] }); O.actual('s60', 0, null, true);
  let n = 0, r = null; const seen = new Set();
  for (const st of practiceSteps(buildModel(byId.get('s54'))).slice(0, 40)) {
    const v = closeVoicing(st.tok), c = new Float32Array(12); for (const x of [v.left, ...v.right]) c[x % 12] = 1; let q = 0; for (const x of c) q += x; for (let i = 0; i < 12; i++) c[i] /= Math.sqrt(q);
    const C = O.moldes.score(c).slice();
    for (let f = 0; f < Math.max(1.2, st.syl * 0.3) / 0.04; f++) { O.oye({ C, level: -20 }); if (++n % 2 === 0) { r = O.ver([], 1, false); if (O.cur === 's54' && r.pos) seen.add(r.pos.block); } }
  }
  assert.equal(O.cur, 's54'); assert.ok(seen.size >= 2, 'pasó por más de una parte');
});

test('acordes en la misma sílaba: «E (A)» = E la primera vuelta, A la segunda', () => {
  const l = parseLine('Bajando en [E (A)]ti, cayendo en [A (E)]ti,');
  assert.deepEqual(l.segs.filter((s) => s.c).map((s) => [s.c, s.g, s.alt]), [['E', 0, 0], ['(A)', 0, 1], ['A', 1, 0], ['(E)', 1, 1]]);
  assert.equal(lineText(l), 'Bajando en ti, cayendo en ti,');
  const toca = (li, v, n) => li.segs.map((s, k) => [s.c, deVuelta(li, v, n)[k]]).filter((x) => x[1] === 'si').map((x) => x[0].replace(/[()]/g, ''));
  assert.deepEqual(toca(l, 0, 2), ['E', 'A']); assert.deepEqual(toca(l, 1, 2), ['A', 'E']);
  // la salida de cada vuelta, sobre el «(x2)»
  const c = parseLine('A[F#m]laba[B7]ré a mi Se[E]ñor. [(A B7) (A)](x2)');
  assert.deepEqual(toca(c, 0, 2), ['F#m', 'B7', 'E', 'A', 'B7']); assert.deepEqual(toca(c, 1, 2), ['F#m', 'B7', 'E', 'A']);
  // una sola salida: es la de la última vuelta; sin repetir, es un adorno
  const d = parseLine('pro[Gm]clama[A]ré su salva[Dm]ción. [(D7)](x2)');
  assert.deepEqual(toca(d, 0, 2), ['Gm', 'A', 'Dm']); assert.deepEqual(toca(d, 1, 2), ['Gm', 'A', 'Dm', 'D7']);
  const e = parseLine('Y todos alababan al Se[E]ñor.[(A E)]'); assert.deepEqual(deVuelta(e, 0, 1).filter(Boolean), ['si', 'ad', 'ad']);
  // como se escribía antes (en corchetes seguidos) se lee igual
  assert.deepEqual(segsOf('Se[E]ñor.[(A][E)]').map((s) => s.alt), segsOf('Se[E]ñor.[(A E)]').map((s) => s.alt));
});
test('«#» solo cierra la parte: el coro no se come la estrofa que sigue', () => {
  const m = buildModel({ id: 'x', src: '# CORO 1\nuno\ndos\n#\ntres\n\ncuatro\n> (DE NUEVO CORO 1)' });
  assert.deepEqual(m.order.map((b) => m.blocks[b].lines.length), [2, 1, 1, 2]);
  const s = buildModel({ id: 'y', src: '# SECCIÓN 1\nuno\n\ndos\n#\ntres' }); assert.equal(s.blocks[0].lines.length, 2); assert.equal(s.blocks[0].gaps.length, 1);
  // en su cancionero: «Ten piedad» = coro, estrofa, coro
  const t = buildModel(byId.get('s50')); assert.deepEqual(t.order.map((b) => t.blocks[b].kind), ['coro', 'verso', 'coro']);
  assert.ok(enOrden(t).length > 6);
});

test('editar: varios acordes por lugar, correrlos, cambiar la letra y copiarlos a otra estrofa', async () => {
  const E = await import('../src/lib/editar.js'), { silabasDe } = await import('../src/lib/silabas.js');
  const S = (w) => { const p = silabasDe(w); return p.map((a, i) => w.slice(a, p[i + 1])).join('-'); };
  assert.equal(['importa', 'traído', 'guiar', 'abrirán', 'instrumento', 'María', 'ahora', 'qespirichiwayku'].map(S).join(' '), 'im-por-ta tra-í-do guiar a-bri-rán ins-tru-men-to Ma-rí-a a-ho-ra qes-pi-ri-chi-way-ku');
  assert.deepEqual(E.leeLugar('E (A) (B7)'), [['E'], ['A'], ['B7']]);
  assert.deepEqual(E.leeLugar('(A B7) (A)'), [[], ['A', 'B7'], ['A']]);
  assert.equal(E.escribeLugar([['E'], ['A']]), 'E (A)');
  assert.equal(E.ponEn('ha tra[C]ido', 6, 'C (Am)'), 'ha tra[C (Am)]ido');
  assert.equal(E.cambiaLetra('ha tra[C]ido la espe[F]ranza', 'nos ha traído la esperanza'), 'nos ha tra[C]ído la espe[F]ranza');
  assert.equal(E.copiaAcordes('[Dm]Desde el cielo ha ba[C]jado', 'A un rey han esperado'), '[Dm]A un rey han espe[C]rado');
  assert.deepEqual(E.corre('a[E]b[A]c', 2, -1), ['a[E A]bc', 1]);
  assert.equal(E.sueltosA('Intro: Dm C (Bb)'), '! Intro: [Dm] [C] ([Bb])');
});
test('la misa de cada día: Gloria y Aleluya', async () => {
  const { misaDe } = await import('../src/lib/liturgy.js'), g = (d, tarde) => { const m = misaDe(d, { tarde }); return (m.gloria ? 'G' : '-') + (m.aleluya ? 'A' : '-') + (m.dia ? ' ' + m.dia : ''); };
  assert.equal(g('2026-12-24'), '-A'); assert.equal(g('2026-12-24', true), 'GA Nochebuena'); assert.equal(g('2026-12-20'), '-A Domingo'); assert.equal(g('2027-02-14'), '-- Domingo');
  assert.equal(g('2027-06-19', true), 'GA Domingo'); assert.equal(g('2027-06-18'), '-A'); assert.equal(g('2027-08-30'), 'GA Santa Rosa de Lima'); assert.equal(g('2027-03-25'), 'G- Jueves Santo'); assert.equal(g('2027-03-28'), 'GA Domingo de Resurrección');
});
test('una nota a la vez: el bajo aunque el celular no deje pasar los graves, la voz con vibrato, y nada con puro ruido', async () => {
  const { Tono, Notas, hzDe } = await import('../src/engine/tono.js'), SR = 48000;
  let sem = 7; const azar = () => { sem = (sem * 16807) % 2147483647; return sem / 2147483647 - 0.5; };
  const onda = (n, f, arm, ruido = 0) => { const x = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; arm.forEach((a, k) => { if (a) s += a * Math.sin((2 * Math.PI * f * (k + 1) * i) / SR); }); x[i] = 0.2 * s + ruido * azar(); } return x; };
  const b = new Tono(SR, 'bajo'); for (const m of [28, 31, 33, 36, 40, 43, 48, 55]) { const r = b.mide(onda(b.n + 512, hzDe(m), [0, 0.15, 0.6, 0.5, 0.35, 0.2], 0.05)); assert.ok(Math.abs(r.m - m) < 0.06, 'bajo ' + m + ' → ' + r.m); }
  const v = new Tono(SR, 'voz'); for (const m of [45, 52, 57.3, 64, 72]) { const r = v.mide(onda(v.n + 512, hzDe(m), [0.5, 0.7, 0.4, 0.2], 0.03)); assert.ok(Math.abs(r.m - m) < 0.06, 'voz ' + m + ' → ' + r.m); }
  let falsos = 0; for (let k = 0; k < 60; k++) if (v.mide(onda(v.n + 512, 100, [], 0.4)).f) falsos++; assert.ok(falsos <= 1, falsos + ' notas en puro ruido');
  // de mediciones a notas: Do, Re, y otra vez Re (vuelta a tocar)
  const N = new Notas(), L = []; const pon = (m, db, t) => { const n = N.pon({ f: m ? 1 : 0, m, db }, t); if (n && n.nueva) L.push(n.m); };
  for (let t = 0; t < 1500; t += 16) pon(t < 480 ? 36.05 : 38, t < 480 ? -20 - t / 40 : t < 1000 ? -20 - (t - 480) / 30 : -20 - (t - 1000) / 30, t); assert.deepEqual(L, [36, 38, 38]);
});
test('líneas del bajo y voz de apoyo: siempre notas del acorde (o de paso), cerca en el mástil', async () => {
  const { lineaBajo, lineaVoz, LINEAS, PARTES_VOZ } = await import('../src/engine/linea.js'), cuerdas = [28, 33, 38, 43];
  for (const s of book.songs) {
    const m = buildModel(s); if (!m.hasChords) continue; const st = practiceSteps(m);
    for (const { v } of LINEAS) lineaBajo(st, 0, v).forEach((L, i) => {
      const c = chordOf(st[i].tok); if (!c) return; const pcs = chordPcs(c); assert.ok(L.length >= 1, s.id);
      for (const q of L) { assert.equal(q.m, cuerdas[q.s] + q.f); assert.ok(q.f >= 0 && q.f <= 12, `${s.id} traste ${q.f}`); if (q.g !== 'paso') assert.ok(pcs.includes(q.m % 12) || (c.bass != null && q.m % 12 === c.bass), `${s.id} ${st[i].tok} → ${q.m}`); }
      const tr = L.map((q) => q.f).filter(Boolean); if (tr.length > 1) assert.ok(Math.max(...tr) - Math.min(...tr) <= 5, `${s.id} ${st[i].tok}: la mano salta ${tr}`);
    });
    for (const { v } of PARTES_VOZ) { const L = lineaVoz(st, 0, v, 57); L.forEach((n, i) => { if (n != null) { assert.ok(chordPcs(chordOf(st[i].tok)).includes(n % 12), `${s.id} ${st[i].tok} voz ${n}`); assert.ok(n >= 45 && n <= 72, 'fuera de rango ' + n); } }); }
  }
});
test('ejercicios: caben en la voz de quien canta y en el mástil', async () => {
  const E = await import('../src/engine/ejercicios.js');
  for (const e of E.EJERCICIOS.filter((x) => x.pat)) for (const r of [{ lo: 45, hi: 64 }, { lo: 55, hi: 74 }, { lo: 50, hi: 60 }]) { const B = E.vueltas(e, r); assert.ok(B.length >= 1, e.id); assert.ok(B[0] >= r.lo, e.id); if (r.hi - r.lo > 16) assert.ok(Math.max(...B) + Math.max(...e.pat) <= r.hi, `${e.id} llega a ${Math.max(...B) + Math.max(...e.pat)}`); }
  for (let k = 0; k < 200; k++) { const M = E.inventa(3 + (k % 6), 50); assert.ok(M.every((m) => m >= 50 && m <= 62)); for (let i = 1; i < M.length; i++) assert.notEqual(M[i], M[i - 1]); }
  for (const id of ['b-mayor', 'b-158', 'b-camino']) for (const [pc] of E.TONOS_BAJO) for (const q of E.notasBajo(id, pc)) { assert.equal(q.m, [28, 33, 38, 43][q.s] + q.f); assert.ok(q.f >= 0 && q.f <= 9, id); }
});
