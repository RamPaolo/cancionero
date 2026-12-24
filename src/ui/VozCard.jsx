/* Tarjeta del oído de la voz: para que la app entienda la LETRA cantada (además de los acordes), sin internet.
   Se descarga una sola vez, en piezas que se guardan: si la conexión se corta, sigue desde donde quedó. */
import { useState } from 'preact/hooks';
import { bajada, bajar, borrar, oidoListo, oidoSupported, porBajar } from '../oido/descarga.js';
import { soltarVoz } from '../oido/oido.js';
import { setting, setSetting, notify } from '../state/store.js';
import { Btn, IconBtn, Switch } from './kit.jsx';
import { Icon } from './icons.jsx';

const mb = (n) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0).replace('.', ',');
const Barra = ({ b }) => { const p = b.total ? Math.max(0, Math.min(1, b.got / b.total)) : 0; return <div class="voz-prog"><i style={{ width: Math.round(p * 100) + '%' }} /><span>{b.note || (b.total ? 'Descargando… ' + mb(b.got) + ' de ' + mb(b.total) + ' MB' : 'Conectando…')}</span></div>; };
const LUEGO = 'fdp3.oidoLuego';
/** Aviso corto con su botón, donde se toca en vivo: falta bajar el oído de la voz, o ya hay uno mejor. (Con wifi se baja solo; con los datos
    del celular, solo si la persona lo pide aquí.) */
export function OidoAviso() {
  const [luego, setLuego] = useState(() => { try { return Date.now() - (+localStorage.getItem(LUEGO) || 0) < 3 * 864e5; } catch (e) { return false; } });
  const que = porBajar(), b = que === 'mejor' ? bajada.value.nuevo || {} : bajada.value; if (!que || setting('vozOido') === false || (luego && b.status !== 'loading')) return null;
  const get = () => bajar().then(() => notify(que === 'mejor' ? 'Listo: el oído quedó actualizado' : 'Listo: la app ya entiende la letra cantada', { kind: 'ok' })).catch(() => {}), faltan = b.got > 0 && b.total ? Math.max(0, b.total - b.got) : 0;
  return (
    <div class="oido-aviso" role="status">
      <Icon name="mic" size={20} />
      <div class="grow"><b>{que === 'mejor' ? 'Hay un oído mejor para la letra' : 'Falta el oído de la letra'}</b>
        <small>{que === 'mejor' ? 'El que tienes sigue funcionando; el nuevo reconoce mejor.' : 'Sin él, la app solo se guía por los acordes. Con él entiende lo que cantan.'}</small>
        {b.status === 'loading' ? <Barra b={b} /> : <div class="row gap mt-s"><Btn kind="primary" size="sm" icon="download" onClick={get}>{faltan ? 'Seguir (faltan ' + mb(faltan) + ' MB)' : 'Bajar ahora (' + OIDO_MB + ' MB)'}</Btn><small class="muted">Una sola vez. Con wifi se baja solo.</small></div>}
        {b.status === 'error' && <small class="bad">{b.error}. Lo que ya bajó quedó guardado.</small>}</div>
      {b.status !== 'loading' && <IconBtn icon="close" size={16} label="Después" onClick={() => { try { localStorage.setItem(LUEGO, String(Date.now())); } catch (e) { /* nada */ } setLuego(true); }} />}
    </div>
  );
}
export function VozCard({ compact }) {
  const b = bajada.value;
  if (!oidoSupported()) return compact ? null : <p class="muted small">Este navegador no puede usar el oído de la voz. En Chrome (Android) sí funciona.</p>;
  const get = () => bajar().then(() => notify('Listo: la app ya entiende la letra cantada', { kind: 'ok' })).catch(() => {});
  if (b.status !== 'ready' && !oidoListo()) {
    return (
      <div class={'voz-card' + (compact ? ' compact' : '')}>
        <p><b>Que entienda también la letra</b>{compact ? '' : ': con los acordes ya los sigue; con esto reconoce además qué están cantando (aunque empiecen por el medio, o canten sin instrumentos) y en qué canción están. Funciona sin internet.'}</p>
        {b.status === 'loading'
          ? <Barra b={b} />
          : <Btn kind="primary" size="sm" icon="download" onClick={get}>{b.got > 0 && b.total ? 'Seguir descargando (faltan ' + mb(Math.max(0, b.total - b.got)) + ' MB)' : 'Descargar (' + OIDO_MB + ' MB, una sola vez)'}</Btn>}
        {b.status === 'error' && <p class="small bad">{b.error}. {b.got > 0 ? 'Lo que ya bajó quedó guardado.' : 'Revisa la conexión y vuelve a tocar.'}</p>}
      </div>
    );
  }
  return (
    <div class={'voz-card ok' + (compact ? ' compact' : '')}>
      <Switch checked={setting('vozOido') !== false} onChange={(x) => setSetting('vozOido', x)} label="Entender la letra cantada" hint={compact ? null : 'Con el micrófono, la app entiende lo que cantan y además los acordes. Sin internet.'} />
      {b.error && <p class="small bad">{b.error}</p>}
      {porBajar() === 'mejor' && (b.nuevo && b.nuevo.status === 'loading' ? <Barra b={b.nuevo} /> : <Btn kind="soft" size="sm" icon="download" onClick={get}>Actualizar el oído ({OIDO_MB} MB)</Btn>)}
      {b.nuevo && b.nuevo.error && <p class="small bad">{b.nuevo.error}. Lo que ya bajó quedó guardado.</p>}
      {!compact && <button type="button" class="linkish small" onClick={() => { soltarVoz(); borrar().then(() => notify('Se borró el oído de la voz de este celular')); }}>Borrar el oído de la voz de este celular</button>}
    </div>
  );
}
// tamaño de la descarga (lo pone tools/build.mjs)
const OIDO_MB = typeof __OIDO_MB__ !== 'undefined' ? __OIDO_MB__ : 30;
