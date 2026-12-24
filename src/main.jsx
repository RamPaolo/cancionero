/* Arranque: cancionero guardado → pantalla → canciones nuevas por internet → service worker */
import { render } from 'preact';
import { App } from './app.jsx';
import { book, setBook, notify } from './state/store.js';
import { startUpdates } from './lib/update.js';
import { effect, untracked } from '@preact/signals';
import { isAdmin } from './state/store.js';
import { startCloud } from './state/admin.js';
import { announce, applyDecisions, syncInbox } from './sync/buzon.js';
import { revisaSesion } from './state/sesion.js';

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
  // el encargado: publicar solo y revisar el buzón; los demás: avisar que tienen la app y ver las respuestas
  startCloud();
  revisaSesion();                    // un en vivo olvidado de hace horas se cierra solo
  effect(() => { const b = book.value, boss = isAdmin.value; if (b && !boss) untracked(() => applyDecisions(b)); });
  setTimeout(() => { if (isAdmin.value) syncInbox(); else announce(); }, 2500);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (isAdmin.value) syncInbox(); else announce(); } });
})();
