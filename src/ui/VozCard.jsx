/* Tarjeta del oído de la voz: para que la app entienda la LETRA cantada (además de los acordes), sin internet.
   Se descarga una sola vez, en piezas que se guardan: si la conexión se corta, sigue desde donde quedó. */
import { bajada, bajar, borrar, oidoListo, oidoSupported } from '../oido/descarga.js';
import { soltarVoz } from '../oido/oido.js';
import { setting, setSetting, notify } from '../state/store.js';
import { Btn, Switch } from './kit.jsx';

const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',');
export function VozCard({ compact }) {
  const b = bajada.value;
  if (!oidoSupported()) return compact ? null : <p class="muted small">Este navegador no puede usar el oído de la voz. En Chrome (Android) sí funciona.</p>;
  const get = () => bajar().then(() => notify('Listo: la app ya entiende la letra cantada', { kind: 'ok' })).catch(() => {});
  if (b.status !== 'ready' && !oidoListo()) {
    const part = b.total ? Math.max(0, Math.min(1, b.got / b.total)) : 0;
    return (
      <div class={'voz-card' + (compact ? ' compact' : '')}>
        <p><b>Que entienda también la letra</b>{compact ? '' : ': con los acordes ya los sigue; con esto reconoce además qué están cantando (aunque empiecen por el medio, o canten sin instrumentos) y en qué canción están. Funciona sin internet.'}</p>
        {b.status === 'loading'
          ? <div class="voz-prog"><i style={{ width: Math.round(part * 100) + '%' }} /><span>{b.note || (b.total ? 'Descargando… ' + mb(b.got) + ' de ' + mb(b.total) + ' MB' : 'Conectando…')}</span></div>
          : <Btn kind="primary" size="sm" icon="download" onClick={get}>{b.status === 'error' && b.got > 0 ? 'Seguir descargando (faltan ' + mb(b.total - b.got) + ' MB)' : 'Descargar (' + OIDO_MB + ' MB, una sola vez)'}</Btn>}
        {b.status === 'error' && <p class="small bad">{b.error}. {b.got > 0 ? 'Lo que ya bajó quedó guardado.' : 'Revisa la conexión y vuelve a tocar.'}</p>}
      </div>
    );
  }
  return (
    <div class={'voz-card ok' + (compact ? ' compact' : '')}>
      <Switch checked={setting('vozOido') !== false} onChange={(x) => setSetting('vozOido', x)} label="Entender la letra cantada" hint={compact ? null : 'Con el micrófono, la app entiende lo que cantan y además los acordes. Sin internet.'} />
      {b.error && <p class="small bad">{b.error}</p>}
      {!compact && <button type="button" class="linkish small" onClick={() => { soltarVoz(); borrar().then(() => notify('Se borró el oído de la voz de este celular')); }}>Borrar el oído de la voz de este celular</button>}
    </div>
  );
}
// tamaño de la descarga (lo pone tools/build.mjs)
const OIDO_MB = typeof __OIDO_MB__ !== 'undefined' ? __OIDO_MB__ : 30;
