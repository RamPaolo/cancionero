/* Tocar la misa eligiendo en el momento: la tira de momentos (Entrada, Perdón, …) y la lista para elegir el canto de cada uno */
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../ui/icons.jsx';
import { Btn, Chip, IconBtn } from '../../ui/kit.jsx';
import { modelOf, prefOf, displayTitle } from '../../state/store.js';
import { filtros, momento, nombreMomento } from '../../state/misa.js';
import { useSongSearch, SongRow } from '../Cantar.jsx';
import { keyName, mod12 } from '../../lib/music.js';

/** nombre de cada lugar de la lista: «Comunión», y si hay dos cantos ahí, «Comunión 2» */
export function nombreDe(items, k) {
  const it = items[k]; if (!it) return ''; const n = nombreMomento(it.part) || 'Canto'; let v = 1;
  for (let j = 0; j < k; j++) if (items[j].part === it.part) v++;
  return v > 1 ? n + ' ' + v : n;
}
/** la tira de momentos: tocar uno va ahí; tocar el de ahora, cambia su canto */
export function Momentos({ items, idx, onGo, onMas }) {
  const caja = useRef(null);
  useEffect(() => { const b = caja.current, e = b && b.children[idx]; if (e) b.scrollTo({ left: e.offsetLeft - (b.clientWidth - e.clientWidth) / 2, behavior: 'smooth' }); }, [idx, items.length]);
  return (
    <div class="momentos" ref={caja} aria-label="Momentos de la misa">
      {items.map((it, k) => (
        <button type="button" key={it.u || k} class={'mom' + (k === idx ? ' on' : '') + (it.songId ? ' lleno' : '') + (it.no && !it.songId ? ' no' : '')} aria-current={k === idx ? 'step' : undefined} onClick={() => onGo(k)}
          title={it.no && !it.songId ? 'Hoy no va (igual puedes elegir uno)' : undefined}>
          {it.songId && k !== idx && <Icon name="check" size={13} />}{nombreDe(items, k)}{k === idx && it.songId && <Icon name="down" size={14} />}
        </button>
      ))}
      <button type="button" class="mom mas" onClick={onMas} aria-label="Agregar otro canto"><Icon name="plus" size={16} /></button>
    </div>
  );
}
const tono = (s) => { const m = modelOf(s); return m.hasChords && m.key ? keyName({ pc: mod12(m.key.pc + (prefOf(s.id).shift || 0)), minor: m.key.minor }, 'en') : ''; };

/** un renglón para elegir: tocarlo la pone ya; el «+», la deja para después (si onDespues) */
export function FilaElige({ s, onPick, onDespues, right }) {
  const fila = <SongRow s={s} onClick={() => onPick(s)} right={right} />;
  return onDespues ? <div class="fila-2">{fila}<IconBtn icon="plus" size={20} label={'Dejarla para después: ' + displayTitle(s)} onClick={() => onDespues(s)} /></div> : fila;
}
/** elegir un canto: los de ese momento primero (los que más usas arriba), y si no, cualquiera. usados: los que ya se cantaron hoy */
export function EligeCanto({ part, misa, usados, actual, onPick, onDespues, onNada, nada }) {
  const F = filtros(part), [v, setV] = useState(null), [q, setQ] = useState(''), found = useSongSearch(q);
  useEffect(() => { setV(null); setQ(''); }, [part]);
  const f = F.find((x) => x.v === v) || F[0], L = found || f.lista, p = part && momento(part), info = p && misa === 'dominical' && p.dominical ? { ...p, ...p.dominical } : p;
  return (
    <div class="elige">
      {info && info.when && <p class="elige-cuando"><Icon name="info" size={15} /><span>{info.when}{info.words && !/^Ninguna/.test(info.words) ? <> <em>{info.words}</em></> : null}</span></p>}
      <div class="search"><Icon name="search" /><input type="search" placeholder="Buscar en todas (nombre o una frase)" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Buscar canción" /></div>
      {!found && F.length > 1 && <div class="elige-f">{F.map((x) => <Chip active={x === f} onClick={() => setV(x.v)} key={x.v}>{x.label} <small>{x.lista.length}</small></Chip>)}</div>}
      <div class="list">
        {L.length ? L.slice(0, 150).map((s) => <FilaElige s={s} key={s.id} onPick={onPick} onDespues={onDespues}
          right={<span class="elige-r">{actual === s.id ? <i>puesta</i> : usados && usados.has(s.id) ? <i>ya se cantó</i> : null}<b>{tono(s)}</b></span>} />)
          : <p class="muted small pad">No encontré esa canción.</p>}
      </div>
      {onNada && <Btn kind="ghost" block class="mt" onClick={onNada}>{nada || 'Sin canto en este momento'}</Btn>}
    </div>
  );
}
