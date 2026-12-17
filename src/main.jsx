/* Arranque: cancionero guardado → pantalla → canciones nuevas por internet → service worker */
import { render } from 'preact';
import { App } from './app.jsx';
import { book, setBook, notify } from './state/store.js';
import { startUpdates } from './lib/update.js';

async function loadBook() {
  try {
    const r = await fetch('cancionero.json', { cache: 'no-store' });
    if (r.ok) {
      const b = await r.json();
      const had = !!book.value;
      if (setBook(b) && had) notify('Cancionero actualizado', { kind: 'ok' });
    }
  } catch (e) { /* sin internet: se usa la copia guardada */ }
}
(async () => {
  const first = loadBook();
  if (!book.value) await first;      // la primera vez hay que esperar las canciones
  render(<App />, document.getElementById('app'));
  window.__appOk = true;
  startUpdates();
})();
