/* Misas y repertorios: la misa por momentos (uno o varios cantos en cada uno, con los sugeridos y el tiempo litúrgico) y las
   reuniones o ensayos como lista que se ordena arrastrando. Todo se guarda solo. Desde aquí se dirige en vivo o se comparte por WhatsApp. */
import { useRef, useState } from 'preact/hooks';
import { go, back, appUrl } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Field, Chip, Sheet, useConfirm, Empty, Stepper, Switch } from '../ui/kit.jsx';
import { setlists, saveSetlist, deleteSetlist, songs, songById, massParts, displayTitle, numTitle, songNum, notify, modelOf, isAdmin, findSet, credits, prefOf } from '../state/store.js';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { misaDe, nextWeekday } from '../lib/liturgy.js';
import { cantosDe, nombreMomento } from '../state/misa.js';
import { EligeCanto } from './tocar/Misa.jsx';
import { Ordenable, mueve } from '../ui/Ordenable.jsx';
import { fmtDate, todayISO, shareText, nCanciones } from '../lib/util.js';
import { keyName, mod12 } from '../lib/music.js';

/** la misa de ese día: si es sábado o 24 de diciembre, la de la tarde (que ya es la del domingo, o la de Navidad) */
const misaDel = (date) => { const d = date || todayISO(); return misaDe(d, { tarde: new Date(d + 'T12:00').getDay() === 6 || /-12-(24|31)$/.test(d) }); };
/** ¿va este momento ese día? */
const va = (p, kind, m) => !(p.id === 'gloria' && (kind !== 'dominical' || !m.gloria)) && !(p.id === 'aleluya' && !m.aleluya);
function newMass() {
  const date = nextWeekday(0), m = misaDel(date);
  return { name: 'Misa dominical', kind: 'misa', misa: m.kind, date, items: suggestMass(m.kind, date) };
}
/** cantos sugeridos por momento (el que más se usa en cada uno, o el primero del cancionero) */
export function suggestMass(kind, date) {
  const m = misaDel(date);
  return massParts.value.map((p) => { const c = va(p, kind, m) ? cantosDe(p.id)[0] : null; return { part: p.id, songId: c ? c.id : null }; });
}

export function SetlistEditor({ id }) {
  return isAdmin.value ? <SetlistEdit id={id} /> : <SetlistView id={id} />;
}

/** compartir las letras de un repertorio por WhatsApp (enlace con las canciones en orden) */
export async function shareSet(sl) {
  const lines = [sl.name + (sl.date ? ' — ' + fmtDate(sl.date + 'T12:00') : '')];
  sl.items.forEach((it) => {
    const so = it.songId ? songById.value.get(it.songId) : null;
    const p = it.part ? (massParts.value.find((x) => x.id === it.part) || {}).name : null;
    lines.push((p ? p + ': ' : '') + (so ? numTitle(so) : '(por elegir)'));
  });
  const ids = sl.items.map((it) => it.songId).filter(Boolean);
  const r = await shareText({ title: sl.name, text: lines.join('\n') + '\n\nLas letras, en orden:', url: appUrl('/lista/' + encodeURIComponent(sl.name) + '/' + ids.join('.')) });
  if (r === 'copied') notify('Copiado: pégalo en WhatsApp', { kind: 'ok' });
}

/** los demás: ver un repertorio del grupo (sin editar) y cantarlo o tocarlo */
function SetlistView({ id }) {
  const sl = findSet(id);
  const who = (credits.value.contact && credits.value.contact.name) || 'Paolo';
  if (!sl) return <Page env="crear" title="Repertorio" backTo="/crear/repertorios"><Empty title="No encontré este repertorio" text={'Puede que ' + who + ' lo haya quitado.'} /></Page>;
  const items = sl.items.filter((it) => it.songId);
  const de = 'l.' + items.map((it) => it.songId).join('.');
  return (
    <Page env="crear" title={sl.name} sub={(sl.date ? fmtDate(sl.date + 'T12:00') + ' · ' : '') + nCanciones(items.length)} backTo="/crear/repertorios">
      <div class="list mb">
        {sl.items.map((it, k) => {
          const so = it.songId ? songById.value.get(it.songId) : null;
          const p = it.part ? (massParts.value.find((x) => x.id === it.part) || {}).name : null;
          return (
            <button type="button" class="song-row" disabled={!so} onClick={() => so && go('/cantar/' + so.id + '?de=' + de)}>
              <span class="sr-num">{songNum(so) || '·'}</span>
              <span class="sr-t"><b>{so ? displayTitle(so) : '(sin canto)'}</b><small>{p || ''}{it.shift && so ? (p ? ' · ' : '') + 'tono ' + (it.shift > 0 ? '+' : '') + it.shift : ''}</small></span>
              {so && <Icon name="next" size={18} class="mi-go" />}
            </button>
          );
        })}
      </div>
      <div class="row gap wrap">
        {items.length > 0 && <Btn kind="primary" icon="music" onClick={() => go('/cantar/' + items[0].songId + '?de=' + de)}>Cantar (solo letra)</Btn>}
        {items.length > 0 && <Btn kind="soft" icon="play" onClick={() => go('/tocar/' + sl.id)}>Tocar con acordes</Btn>}
        <Btn kind="ghost" icon="share" onClick={() => shareSet(sl)}>Compartir</Btn>
      </div>
      {sl.local && <p class="muted small mt">Este repertorio está solo en este celular (lo hiciste antes, en la versión anterior).</p>}
    </Page>
  );
}

function SetlistEdit({ id }) {
  const isNew = !id || id.startsWith('nuev');
  const saved = isNew ? null : setlists.value.find((x) => x.id === id);
  const [sl, setSl] = useState(() => {
    if (saved) return { ...saved, items: saved.items.map((x) => ({ ...x })) };
    if (id === 'nueva-misa') return newMass();
    if (id === 'nuevo-ensayo') return { name: 'Ensayo', kind: 'ensayo', date: todayISO(), items: [] };
    return { name: 'Reunión de oración', kind: 'reunion', date: nextWeekday(6), items: [] };
  });
  const ref = useRef(sl); ref.current = sl;
  const [adding, setAdding] = useState(null);   // {part} o {}: dónde va lo que se elija
  const [q, setQ] = useState('');
  const found = useSongSearch(q);
  const [confirm, confirmUi] = useConfirm();
  if (!isNew && !saved && !sl.id) return <Page env="crear" title="Repertorio" backTo="/crear/repertorios"><Empty title="No encontré este repertorio" /></Page>;
  // se guarda solo, con cada cambio (uno nuevo, desde el primero): no hay nada que olvidar
  const guarda = (x) => { const nid = saveSetlist(x), y = { ...x, id: nid }; ref.current = y; setSl(y); return nid; };
  const upd = (o) => guarda({ ...ref.current, ...o });
  const asegura = () => ref.current.id || guarda(ref.current);
  const quita = (k) => {
    const antes = ref.current.items, it = antes[k], so = it.songId && songById.value.get(it.songId), solo = sl.kind === 'misa' && antes.filter((x) => x.part === it.part).length === 1;
    upd({ items: solo ? antes.map((x, j) => (j === k ? { part: x.part, songId: null } : x)) : antes.filter((_, j) => j !== k) });
    notify('Quitaste «' + (so ? displayTitle(so) : 'esa canción') + '»', { ms: 7000, action: { label: 'Deshacer', run: () => upd({ items: antes }) } });
  };
  const setItem = (k, o) => upd({ items: ref.current.items.map((it, j) => (j === k ? { ...it, ...o } : it)) });
  /** agrega un canto: en la misa, en su momento (si estaba vacío, lo llena; si ya había, va después) */
  const pone = (song, part) => {
    const I = ref.current.items.slice(), nuevo = { ...(part ? { part } : null), songId: song.id, shift: prefOf(song.id).shift || 0 };
    if (part) { const v = I.findIndex((x) => x.part === part && !x.songId); if (v >= 0) I[v] = nuevo; else { let k = -1; I.forEach((x, j) => { if (x.part === part) k = j; }); if (k < 0) { const o = massParts.value.map((p) => p.id); k = I.filter((x) => o.indexOf(x.part) < o.indexOf(part)).length - 1; } I.splice(k + 1, 0, nuevo); } }
    else I.push(nuevo);
    upd({ items: I });
  };
  const doDelete = async () => { if (await confirm({ title: '¿Borrar este repertorio?', text: 'También desaparece del celular del grupo.', yes: 'Borrar', danger: true })) { deleteSetlist(sl.id); back('/crear/repertorios'); } };
  const misa = sl.kind === 'misa', md = misa ? misaDel(sl.date) : null;
  const fila = (it, k, asa) => {
    const so = songById.value.get(it.songId);
    return (
      <div class="sl-item">
        {asa}
        <span class="sr-num">{songNum(so) || '·'}</span>
        <div class="grow"><b>{so ? displayTitle(so) : '¿?'}</b>{so && <KeyRow song={so} shift={it.shift || 0} onChange={(v) => setItem(k, { shift: v })} inline />}</div>
        <IconBtn icon="trash" size={19} label={'Quitar ' + (so ? displayTitle(so) : '')} onClick={() => quita(k)} />
      </div>
    );
  };
  return (
    <Page env="crear" title={misa ? 'Misa' : sl.kind === 'ensayo' ? 'Ensayo' : 'Reunión'} sub={sl.id ? 'Guardado · se guarda solo' : 'Nuevo'} backTo="/crear/repertorios"
      actions={sl.id ? <Btn kind="soft" size="sm" icon="check" onClick={() => back('/crear/repertorios')}>Listo</Btn> : <Btn kind="primary" size="sm" icon="check" onClick={() => { asegura(); notify('Guardado', { kind: 'ok' }); }}>Guardar</Btn>}>
      <div class="card mb">
        <Field label="Nombre"><input value={sl.name} onInput={(e) => upd({ name: e.currentTarget.value })} /></Field>
        <Field label="Fecha"><input type="date" value={sl.date || ''} onInput={(e) => { const d = e.currentTarget.value; upd({ date: d, ...(misa && d ? { misa: misaDel(d).kind } : null) }); }} /></Field>
        {misa && (
          <Field label="Tipo de misa">
            <Seg value={sl.misa} onChange={(k) => upd({ misa: k, name: /^Misa (dominical|diaria)$/.test(sl.name) ? 'Misa ' + (k === 'dominical' ? 'dominical' : 'diaria') : sl.name })} options={[{ v: 'dominical', label: 'Domingo o fiesta' }, { v: 'diaria', label: 'Día de semana' }]} label="Tipo de misa" />
          </Field>
        )}
        {md && <p class="muted small"><Chip color={md.color}>{md.name}</Chip> {md.dia && md.dia !== 'Domingo' ? md.dia + ': ' : ''}{va({ id: 'gloria' }, sl.misa, md) ? 'va el Gloria' : 'no va el Gloria'}{md.aleluya ? '' : ' ni el Aleluya'}.</p>}
        <Switch checked={sl.group !== false} onChange={(v) => upd({ group: v })} label="Que el grupo lo vea" hint="Aparece en el celular de todos (para leer las letras en orden o tocarlo). Si lo apagas, es solo para ti." />
      </div>
      {misa ? (
        <div>
          {massParts.value.map((p) => {
            const L = sl.items.map((it, k) => [it, k]).filter(([it]) => it.part === p.id && it.songId), puestos = new Set(L.map(([it]) => it.songId));
            const cands = cantosDe(p.id).filter((c) => !puestos.has(c.id)), info = sl.misa === 'dominical' && p.dominical ? { ...p, ...p.dominical } : p, no = !va(p, sl.misa, md);
            return (
              <div class={'mass-part' + (no && !L.length ? ' no' : '')} key={p.id}>
                <h4><span class="n">{p.n || '·'}</span>{p.name}{no && <Chip>ese día no va</Chip>}</h4>
                <p>{info.when}{info.words ? ' · Palabras: ' + info.words : ''}</p>
                {L.length > 0 && <Ordenable class="mb-s" items={L} clave={([it, k]) => it.songId + k} onMove={(de, a) => { const I = sl.items.slice(), M = mueve(L.map(([it]) => it), de, a); L.forEach(([, k], j) => { I[k] = M[j]; }); upd({ items: I }); }} fila={([it, k], j, asa) => fila(it, k, L.length > 1 ? asa : <span class="asa-no" />)} />}
                <div class="mass-opts">
                  {cands.slice(0, 8).map((c) => <Chip icon="plus" onClick={() => pone(c, p.id)} key={c.id}>{numTitle(c)}</Chip>)}
                  <Chip icon="search" onClick={() => setAdding({ part: p.id })}>{L.length ? 'Agregar otra…' : 'Buscar otra…'}</Chip>
                </div>
              </div>
            );
          })}
          <p class="muted small mb">Lo que dejes sin elegir, lo eliges en la misma misa: al tocarla, cada momento te muestra sus cantos.</p>
        </div>
      ) : sl.items.length ? (
        <>
          <Ordenable class="mb-s" items={sl.items} clave={(it, k) => it.songId + ':' + sl.items.slice(0, k).filter((x) => x.songId === it.songId).length} onMove={(de, a) => upd({ items: mueve(sl.items, de, a) })} fila={fila} />
          <p class="muted small mb">Arrastra <b>≡</b> para cambiar el orden.</p>
        </>
      ) : <p class="muted pad">Agrega las canciones en el orden en que las van a cantar. También puedes empezar sin lista y elegirlas en el momento.</p>}
      {!misa && <Btn kind="soft" icon="plus" onClick={() => setAdding({})}>Agregar canción</Btn>}
      <div class="row gap wrap mt">
        <Btn kind="primary" icon="play" onClick={() => go('/tocar/' + asegura())}>Tocar</Btn>
        <Btn kind="primary" icon="radio" onClick={() => go('/vivo/dirigir/' + asegura())}>En vivo con el grupo</Btn>
        <Btn kind="soft" icon="share" onClick={() => shareSet(sl)}>Compartir las letras</Btn>
        {sl.id && <Btn kind="danger" icon="trash" onClick={doDelete}>Borrar</Btn>}
      </div>
      <Sheet open={!!adding} onClose={() => { setAdding(null); setQ(''); }} title={adding && adding.part ? 'Canto para ' + nombreMomento(adding.part) : 'Agregar canciones'} wide
        footer={adding && !adding.part ? <Btn kind="primary" icon="check" onClick={() => { setAdding(null); setQ(''); }}>Listo</Btn> : null}>
        {adding && adding.part ? <EligeCanto part={adding.part} misa={sl.misa} usados={new Set()} onPick={(so) => { pone(so, adding.part); setAdding(null); }} /> : <>
          <div class="search"><Icon name="search" /><input type="search" placeholder="Buscar canción" value={q} onInput={(e) => setQ(e.currentTarget.value)} autofocus aria-label="Buscar" /></div>
          <p class="muted small mb">Toca todas las que quieras: van quedando en ese orden ({nCanciones(sl.items.length)}).</p>
          <div class="list">{(found || songs.value.filter((x) => !x.draft)).slice(0, 120).map((so) => { const n = sl.items.findIndex((x) => x.songId === so.id); return <SongRow s={so} key={so.id} onClick={() => { pone(so); setQ(''); }} right={n >= 0 ? <span class="elige-r"><i>{n + 1}.ª</i></span> : null} />; })}</div>
        </>}
      </Sheet>
      {confirmUi}
    </Page>
  );
}
function KeyRow({ song, shift, onChange, inline }) {
  const m = modelOf(song);
  if (!m.hasChords) return null;
  const k = { pc: mod12(m.key.pc + shift), minor: m.key.minor };
  return (
    <div class={'row gap' + (inline ? '' : ' mt-s')}>
      <small class="muted">Tono</small>
      <Stepper small value={shift} min={-6} max={6} onChange={onChange} format={() => keyName(k, 'en') + (shift ? ' (' + (shift > 0 ? '+' : '') + shift + ')' : '')} label="tono" />
    </div>
  );
}
