/* La lista de lo que se está tocando: ir a otra, cambiar el orden (≡) y quitar (con «Deshacer») */
import { IconBtn, Btn, Sheet } from '../../ui/kit.jsx';
import { Ordenable } from '../../ui/Ordenable.jsx';
import { songById, displayTitle, songNum } from '../../state/store.js';
import { nombreDe } from './Misa.jsx';

export function ListaHoy({ open, onClose, set, idx, onGo, onMove, onQuita, onMas, guardada }) {
  const misa = set.kind === 'misa';
  return (
    <Sheet open={open} onClose={onClose} title={set.name} wide>
      {set.items.length > 0 ? (
        <Ordenable class="mb" items={set.items} clave={(it, k) => it.u || k} onMove={onMove} fila={(it, k, asa) => {
          const so = it.songId ? songById.value.get(it.songId) : null;
          return (
            <div class={'hoy-row' + (k === idx ? ' cur' : '')}>
              {asa}
              <button type="button" class="hoy-t" onClick={() => onGo(k)}>
                <span class="sr-num">{songNum(so) || '·'}</span>
                <span class="sr-t">{misa && <small>{nombreDe(set.items, k)}</small>}<b class={so ? '' : 'falta'}>{so ? displayTitle(so) : it.songId ? '¿?' : 'por elegir'}</b>{!misa && k === idx && <small>Ahora</small>}</span>
              </button>
              <IconBtn icon="trash" size={19} label={'Quitar ' + (so ? displayTitle(so) : nombreDe(set.items, k))} onClick={() => onQuita(k)} />
            </div>
          );
        }} />
      ) : <p class="muted pad">Todavía no hay canciones.</p>}
      <Btn kind="soft" icon="plus" onClick={onMas}>{misa ? 'Agregar otro canto' : 'Agregar canción'}</Btn>
      <p class="muted small mt">Arrastra <b>≡</b> para cambiar el orden.{guardada ? ' Lo que cambies aquí queda guardado en el repertorio.' : ''}</p>
    </Sheet>
  );
}
