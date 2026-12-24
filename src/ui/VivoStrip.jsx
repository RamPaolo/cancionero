/* La franja «En vivo»: mientras dirijo, se ve arriba en toda la app, con lo único que importa: volver y TERMINAR.
   En la pantalla de tocar dice además cuántos siguen y abre el enlace y el QR. */
import { useEffect, useState } from 'preact/hooks';
import { go } from './router.js';
import { Icon } from './icons.jsx';
import { useConfirm } from './kit.jsx';
import { sesion, terminaVivo } from '../state/sesion.js';
import { live, peersCount } from '../sync/room.js';
import { songById, numTitle, notify } from '../state/store.js';

/** pregunta y termina. Devuelve [función, lo que se dibuja] */
export function useTerminar(luego) {
  const [ask, ui] = useConfirm();
  const f = async () => {
    if (!(await ask({ title: '¿Terminar el en vivo?', text: 'Las pantallas del grupo dejarán de seguirte. Puedes volver a empezar cuando quieras.', no: 'Seguir en vivo', yes: 'Terminar', danger: true }))) return false;
    luego && luego();
    const p = terminaVivo(); notify('Terminaste el en vivo', { kind: 'ok' }); await p; return true;
  };
  return [f, ui];
}
const siguen = (n) => (n ? n + (n === 1 ? ' te sigue' : ' te siguen') : 'nadie te sigue todavía');

export function VivoStrip({ aqui, onQR, onFin }) {
  const s = sesion.value, v = live.value, on = v.role === 'lead';
  const [terminar, ui] = useTerminar(onFin);
  // sin internet: se dice recién a los 4 s (una conexión que parpadea no es noticia)
  const [corte, setCorte] = useState(false), mal = on && v.status !== 'on';
  useEffect(() => { if (!mal) { setCorte(false); return; } const t = setTimeout(() => setCorte(true), 4000); return () => clearTimeout(t); }, [mal]);
  if (!s && !aqui) return null;
  const it = s && s.set && s.set.items[s.idx], so = it && songById.value.get(it.songId);
  const volver = () => go('/vivo/dirigir/' + ((s && s.setId) || 'libre'));
  return (
    <div class={'vivo-strip' + (corte ? ' corte' : '')} role="status">
      <button type="button" class="vs-t" onClick={aqui ? onQR : volver}>
        {corte ? <Icon name="wifiOff" size={16} /> : <span class={'live-dot' + (on ? '' : ' off')} />}
        <b>{aqui ? 'En vivo' : on ? 'Estás en vivo' : 'Tu en vivo quedó abierto'}</b>
        <small>{corte ? 'sin internet: el grupo no ve los cambios' : aqui ? siguen(peersCount.value) : [so ? numTitle(so) : s && s.set && s.set.name, on && peersCount.value ? siguen(peersCount.value) : null].filter(Boolean).join(' · ')}</small>
        {aqui && <Icon name="qr" size={16} />}
      </button>
      {!aqui && <button type="button" class="vs-b" onClick={volver}>Volver</button>}
      <button type="button" class="vs-b fin" onClick={terminar}>Terminar</button>
      {ui}
    </div>
  );
}
