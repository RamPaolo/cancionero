/* Tarjeta del «oído de la voz»: para que la app siga la LETRA cantada (también a capela), sin internet. Se descarga una
   sola vez (40 MB) y queda en el celular. */
import { voz, loadVoz, forgetVoz, hasModel, vozSupported, MODEL_MB } from '../engine/voz.js';
import { setting, setSetting, notify } from '../state/store.js';
import { Btn, Switch } from './kit.jsx';

export function VozCard({ compact }) {
  const v = voz.value;
  if (!vozSupported()) return compact ? null : <p class="muted small">Este navegador no puede usar el oído de la voz. En Chrome (Android) sí funciona.</p>;
  const ready = v.ready || hasModel();
  const busy = v.status === 'loading' || v.status === 'preparing';
  const get = () => loadVoz().then(() => notify('Listo: la app ya sigue la letra cantada', { kind: 'ok' })).catch((e) => notify(e.message || 'No se pudo descargar', { kind: 'bad' }));
  if (!ready) {
    return (
      <div class={'voz-card' + (compact ? ' compact' : '')}>
        <p><b>Que siga también la letra cantada</b>{compact ? '' : ': así reconoce en qué parte van aunque canten sin instrumentos (a capela), con guitarra o con todo el grupo, y en qué canción están. Funciona sin internet.'}</p>
        {busy
          ? <div class="voz-prog"><i style={{ width: Math.round((v.progress || 0) * 100) + '%' }} /><span>{v.status === 'preparing' ? 'Preparando…' : 'Descargando… ' + Math.round((v.progress || 0) * 100) + ' %'}</span></div>
          : <Btn kind="primary" size="sm" icon="download" onClick={get}>Descargar ({MODEL_MB} MB, una sola vez)</Btn>}
        {v.error && <p class="small bad">{v.error}</p>}
      </div>
    );
  }
  return (
    <div class={'voz-card ok' + (compact ? ' compact' : '')}>
      <Switch checked={setting('vozOido') !== false} onChange={(x) => setSetting('vozOido', x)} label="Seguir la letra cantada" hint={compact ? null : 'Con el micrófono, la app escucha las palabras que cantan (también a capela) y además los acordes. Sin internet.'} />
      {!compact && <button type="button" class="linkish small" onClick={() => forgetVoz().then(() => notify('Se borró el oído de la voz de este celular'))}>Borrar el oído de la voz de este celular ({MODEL_MB} MB)</button>}
    </div>
  );
}
