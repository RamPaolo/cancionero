import { SONGS, MODELS, perform, frames, silence, makeTracker, run, setSeed } from './sim.mjs';
const T0 = Date.now();
export const OPTS = JSON.parse(process.env.OPTS || '{}');
function scene(name, items, setlist, opts = {}) {
  const tr = makeTracker(setlist, { ...OPTS, ...(opts.tracker || {}) });
  if (opts.start) tr.setCurrent(opts.start, 0);
  let fr = [];
  for (const it of items) {
    if (it.sil) fr = fr.concat(silence(it.sil, it.talk));
    else fr = fr.concat(frames(perform(it.id, it), { id: it.id, ...(opts.frames || {}) }));
  }
  const t = Date.now();
  const r = run(tr, fr);
  const ms = (Date.now() - t) / fr.length;
  console.log(name.padEnd(34), 'canción', (r.song * 100).toFixed(0).padStart(3) + '%', '| parte', (r.block * 100).toFixed(0).padStart(3) + '%', '| renglón', (r.line * 100).toFixed(0).padStart(3) + '% (±1:', (r.lineNear * 100).toFixed(0) + '%)', '| adelanta', (r.lead * 100).toFixed(0) + '% atrasa', (r.lag * 100).toFixed(0) + '% retrocede', r.backPerMin.toFixed(1) + '/min', '| reconoce en', r.idTimes.map((x) => x.toFixed(1)).join(', '), 's | falsos', r.falseSw, '|', ms.toFixed(2), 'ms');
  return r;
}
setSeed(7);
const misa = ['s54', 's53', 's55', 's57', 's59', 's60', 's62', 's63', 's64'].filter((id) => MODELS.has(id));
// 1) misa en orden, quien dirige elige la primera
scene('Misa en orden (elige la 1.ª)', [{ id: misa[0] }, { sil: 3, talk: true }, { id: misa[1] }, { sil: 4 }, { id: misa[2] }, { sil: 3 }, { id: misa[3] }], misa, { start: misa[0] });
// 2) misa sin elegir nada: que reconozca todo solo
scene('Misa sin elegir nada', [{ id: misa[0] }, { sil: 3 }, { id: misa[1] }, { sil: 3, talk: true }, { id: misa[2] }], misa);
// 3) reunión: popurrí con orden cambiado y partes saltadas
const pop = ['s05', 's06', 's07', 's08'];
scene('Popurrí 1 en desorden', [{ id: 's07' }, { id: 's05', skipBlock: 2 }, { id: 's08', extraChorus: 2 }, { id: 's06' }], pop);
// 4) canción que no está en el repertorio
scene('Canción fuera del repertorio', [{ id: 's01' }, { sil: 2 }, { id: 's13' }, { sil: 2 }, { id: 's30' }], ['s01', 's02']);
// 5) en otro tono
scene('Misma canción 2 tonos arriba', [{ id: 's05', tr: 2 }, { sil: 2 }, { id: 's01', tr: -1 }], ['s05', 's01']);
// 6) por cable MIDI (más limpio)
scene('Piano por cable (MIDI)', [{ id: 's55' }, { sil: 2 }, { id: 's62' }], misa, { start: 's55', frames: { noise: 0.03, miss: 0.05, voice: 0, src: 'midi' } });
// 7) mucho ruido (bombo, voces, eco)
scene('Mucho ruido', [{ id: 's01' }, { id: 's02' }], ['s01', 's02', 's03'], { frames: { noise: 0.4, miss: 0.3, voice: 0.8 } });
// 8) todas las canciones, una tras otra, sin repertorio (lo más difícil)
setSeed(3);
const all = SONGS.filter((s) => MODELS.get(s.id).hasChords).slice(0, 24);
const items = []; for (const s of all) { items.push({ id: s.id, tempo: 0.8 + Math.random() * 0.5 }); items.push({ sil: 2.5 }); }
scene('24 canciones sin repertorio', items, []);
console.log('total', ((Date.now() - T0) / 1000).toFixed(1), 's');
