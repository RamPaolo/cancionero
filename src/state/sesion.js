/* El en vivo que estoy dirigiendo. Queda anotado en el celular (qué lista, en qué canción voy) para que cambiar de pantalla, una
   llamada o cerrar la app sin querer no lo pierda: desde cualquier pantalla se puede volver o terminar. */
import { signal, effect } from '@preact/signals';
import { load, save, notify } from './store.js';
import { live, dirigiendo, stopLeading, apagaSala } from '../sync/room.js';

const VENCE = 3 * 3600e3;                     // un en vivo olvidado hace más de 3 horas se cierra solo
/** {setId, set: {id, name, kind, date, items}, idx, ini, ts} o null */
export const sesion = signal(load('enVivo', null));
effect(() => { const v = sesion.value; save('enVivo', v); });
export const guardaSesion = (o) => { const a = sesion.value; sesion.value = { ini: Date.now(), ...(a || null), ...o, ts: Date.now() }; };

let cerrando = null;
/** termina el en vivo: lo ve todo el grupo, y aquí se olvida la lista de hoy */
export function terminaVivo() {
  sesion.value = null;
  if (!cerrando) cerrando = (dirigiendo() ? stopLeading() : apagaSala()).catch(() => {}).finally(() => { cerrando = null; });
  return cerrando;
}
export const terminando = () => cerrando;
// si quedó abierto de otro día (se cerró la app sin terminar), se cierra solo
export function revisaSesion() { const v = sesion.value; if (v && !dirigiendo() && Date.now() - (v.ts || 0) > VENCE) terminaVivo(); }
// mientras se dirige, se anota cada tanto que sigue vivo
if (typeof window !== 'undefined') setInterval(() => { if (sesion.value && dirigiendo()) sesion.value = { ...sesion.value, ts: Date.now() }; }, 60000);
/** se empezó a dirigir desde otro equipo con la misma clave: aquí se suelta */
export function otroEquipo() { sesion.value = null; notify('Empezaste a dirigir desde otro equipo: aquí se soltó', { ms: 6000 }); }
export { live };
