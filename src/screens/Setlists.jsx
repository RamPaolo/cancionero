/* Misas y repertorios: la misa por partes (con los cantos sugeridos de cada parte y el tiempo litúrgico) y las
   reuniones o ensayos como lista ordenada. Desde aquí se dirige en vivo o se comparte por WhatsApp. */
import { useMemo, useState } from 'preact/hooks';
import { go, appUrl } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Field, Chip, Sheet, useConfirm, Empty, Stepper, Switch } from '../ui/kit.jsx';
import { setlists, saveSetlist, deleteSetlist, songs, songById, massParts, displayTitle, notify, modelOf, isAdmin, findSet, credits } from '../state/store.js';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { season, nextWeekday } from '../lib/liturgy.js';
import { fmtDate, todayISO, shareText } from '../lib/util.js';
import { keyName, mod12 } from '../lib/music.js';

function newMass(kind = 'dominical') {
  const date = kind === 'dominical' ? nextWeekday(0) : todayISO();
  return { name: 'Misa ' + (kind === 'dominical' ? 'dominical' : 'diaria'), kind: 'misa', misa: kind, date, items: suggestMass(kind, date) };
}
/** cantos sugeridos por parte (los del cancionero para esa parte; el primero de cada una) */
export function suggestMass(kind, date) {
  const s = season(date);
  const items = [];
  for (const p of massParts.value) {
    if (!p.misas.includes(kind)) continue;
    if (p.id === 'gloria' && !s.gloria) continue;
    if (p.id === 'aleluya' && !s.aleluya) continue;
    const cands = songs.value.filter((x) => (x.mass || []).includes(p.id) && !x.draft);
    items.push({ part: p.id, songId: cands[0] ? cands[0].id : null });
  }
  return items;
}

export function SetlistEditor({ id }) {
  return isAdmin.value ? <SetlistEdit id={id} /> : <SetlistView id={id} />;
}

/** compartir las letras de un repertorio por WhatsApp (enlace con las canciones en orden) */
export async function shareSet(sl) {
  const lines = [sl.name + (sl.date ? ' — ' + fmtDate(sl.date + 'T12:00') : '')];
  sl.items.forEach((it, k) => {
    const so = it.songId ? songById.value.get(it.songId) : null;
    const p = it.part ? (massParts.value.find((x) => x.id === it.part) || {}).name : null;
    lines.push((p ? p + ': ' : (k + 1) + '. ') + (so ? displayTitle(so) : '(por elegir)'));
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
    <Page env="crear" title={sl.name} sub={(sl.date ? fmtDate(sl.date + 'T12:00') + ' · ' : '') + items.length + ' canciones'} backTo="/crear/repertorios">
      <div class="list mb">
        {sl.items.map((it, k) => {
          const so = it.songId ? songById.value.get(it.songId) : null;
          const p = it.part ? (massParts.value.find((x) => x.id === it.part) || {}).name : null;
          return (
            <button type="button" class="song-row" disabled={!so} onClick={() => so && go('/cantar/' + so.id + '?de=' + de)}>
              <span class="sr-num">{sl.kind === 'misa' ? (p || '·').slice(0, 1) : k + 1}</span>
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
    if (id === 'nueva-misa') return newMass('dominical');
    if (id === 'nuevo-ensayo') return { name: 'Ensayo', kind: 'ensayo', date: todayISO(), items: [] };
    return { name: 'Reunión de oración', kind: 'reunion', date: nextWeekday(6), items: [] };
  });
  const [dirty, setDirty] = useState(isNew);
  const [adding, setAdding] = useState(null);   // índice donde agregar / parte a elegir
  const [q, setQ] = useState('');
  const found = useSongSearch(q);
  const [confirm, confirmUi] = useConfirm();
  const upd = (o) => { setSl((x) => ({ ...x, ...o })); setDirty(true); };
  const setItem = (k, o) => upd({ items: sl.items.map((it, j) => (j === k ? { ...it, ...o } : it)) });
  const s = sl.date ? season(sl.date) : null;
  if (!isNew && !saved) return <Page env="crear" title="Repertorio" backTo="/crear/repertorios"><Empty title="No encontré este repertorio" /></Page>;
  const save = () => { const nid = saveSetlist(sl); setDirty(false); notify(sl.group === false ? 'Guardado (solo para ti)' : 'Guardado: en un minuto le aparece a todos', { kind: 'ok' }); if (isNew) go('/crear/repertorio/' + nid, { replace: true }); return nid; };
  const lead = () => { const nid = dirty || isNew ? save() : sl.id; go('/vivo/dirigir/' + nid); };
  const play = () => { const nid = dirty || isNew ? save() : sl.id; go('/tocar/' + nid); };
  const share = () => shareSet(sl);
  const changeMisa = (kind) => upd({ misa: kind, name: sl.name.startsWith('Misa ') ? 'Misa ' + (kind === 'dominical' ? 'dominical' : 'diaria') : sl.name, items: mergeMass(sl.items, kind, sl.date) });
  const mergeMass = (items, kind, date) => {
    const sug = suggestMass(kind, date);
    return sug.map((x) => { const had = items.find((it) => it.part === x.part); return had ? had : x; });
  };
  const move = (k, d) => { const items = sl.items.slice(); const [x] = items.splice(k, 1); items.splice(Math.max(0, Math.min(items.length, k + d)), 0, x); upd({ items }); };
  const remove = (k) => upd({ items: sl.items.filter((_, j) => j !== k) });
  const pickSong = (song) => {
    if (adding && adding.part != null) setItem(adding.k, { songId: song.id });
    else { const items = sl.items.slice(); items.push({ songId: song.id }); upd({ items }); }
    setAdding(null); setQ('');
  };
  const doDelete = async () => { if (await confirm({ title: '¿Borrar este repertorio?', yes: 'Borrar', danger: true })) { deleteSetlist(sl.id); go('/crear/repertorios', { replace: true }); } };
  return (
    <Page env="crear" title={sl.kind === 'misa' ? 'Misa' : sl.kind === 'ensayo' ? 'Ensayo' : 'Reunión'} sub={dirty ? 'Sin guardar' : 'Guardado'} backTo="/crear/repertorios"
      actions={<Btn kind="primary" size="sm" icon="check" onClick={save}>Guardar</Btn>}>
      <div class="card mb">
        <Field label="Nombre"><input value={sl.name} onInput={(e) => upd({ name: e.currentTarget.value })} /></Field>
        <Field label="Fecha"><input type="date" value={sl.date || ''} onInput={(e) => upd({ date: e.currentTarget.value, items: sl.kind === 'misa' ? mergeMass(sl.items, sl.misa, e.currentTarget.value) : sl.items })} /></Field>
        {sl.kind === 'misa' && (
          <Field label="Tipo de misa">
            <Seg value={sl.misa} onChange={changeMisa} options={[{ v: 'dominical', label: 'Dominical' }, { v: 'diaria', label: 'Lunes a sábado' }]} label="Tipo de misa" />
          </Field>
        )}
        {s && <p class="muted small"><Chip color={s.color}>{s.name}</Chip> {s.hint}</p>}
        <Switch checked={sl.group !== false} onChange={(v) => upd({ group: v })} label="Que el grupo lo vea" hint="Aparece en el celular de todos (para leer las letras en orden o tocarlo). Si lo apagas, es solo para ti." />
      </div>
      {sl.kind === 'misa' ? (
        <div>
          {sl.items.map((it, k) => {
            const p = massParts.value.find((x) => x.id === it.part) || { name: it.part };
            const so = it.songId ? songById.value.get(it.songId) : null;
            const cands = songs.value.filter((x) => (x.mass || []).includes(it.part) && !x.draft);
            const info = sl.misa === 'dominical' && p.dominical ? { ...p, ...p.dominical } : p;
            return (
              <div class="mass-part">
                <h4><span class="n">{p.n || '·'}</span>{p.name}{p.optional && <Chip>opcional</Chip>}</h4>
                <p>{info.when}{info.words ? ' · Palabras: ' + info.words : ''}</p>
                <div class="mass-opts">
                  {cands.map((c) => <Chip active={it.songId === c.id} onClick={() => setItem(k, { songId: c.id })}>{displayTitle(c)}</Chip>)}
                  <Chip icon="search" onClick={() => setAdding({ k, part: it.part })}>{so && !cands.includes(so) ? displayTitle(so) : 'Otra…'}</Chip>
                  {it.songId && <Chip icon="close" onClick={() => setItem(k, { songId: null })}>Sin canto</Chip>}
                </div>
                {so && <KeyRow song={so} shift={it.shift || 0} onChange={(v) => setItem(k, { shift: v })} />}
              </div>
            );
          })}
        </div>
      ) : (
        <div class="list mb">
          {sl.items.length ? sl.items.map((it, k) => {
            const so = songById.value.get(it.songId);
            return (
              <div class="sl-item">
                <span class="sr-num">{k + 1}</span>
                <div class="grow"><b>{so ? displayTitle(so) : '¿?'}</b>{so && <KeyRow song={so} shift={it.shift || 0} onChange={(v) => setItem(k, { shift: v })} inline />}</div>
                <IconBtn icon="up" label="Subir" onClick={() => move(k, -1)} disabled={k === 0} />
                <IconBtn icon="down" label="Bajar" onClick={() => move(k, 1)} disabled={k === sl.items.length - 1} />
                <IconBtn icon="trash" label="Quitar" onClick={() => remove(k)} />
              </div>
            );
          }) : <p class="muted pad">Agrega las canciones en el orden en que las van a cantar.</p>}
        </div>
      )}
      {sl.kind !== 'misa' && <Btn kind="soft" icon="plus" onClick={() => setAdding({ k: sl.items.length })}>Agregar canción</Btn>}
      <div class="row gap wrap mt">
        <Btn kind="primary" icon="play" onClick={play}>Tocar</Btn>
        <Btn kind="primary" icon="radio" onClick={lead}>En vivo con el grupo</Btn>
        <Btn kind="soft" icon="share" onClick={share}>Compartir las letras</Btn>
        {!isNew && <Btn kind="danger" icon="trash" onClick={doDelete}>Borrar</Btn>}
      </div>
      <Sheet open={!!adding} onClose={() => setAdding(null)} title={adding && adding.part ? 'Canto para ' + ((massParts.value.find((x) => x.id === adding.part) || {}).name || '') : 'Agregar canción'} wide>
        <div class="search"><Icon name="search" /><input type="search" placeholder="Buscar canción" value={q} onInput={(e) => setQ(e.currentTarget.value)} autofocus aria-label="Buscar" /></div>
        <div class="list">{(found || songs.value.filter((x) => !x.draft)).slice(0, 100).map((so) => <SongRow s={so} onClick={() => pickSong(so)} />)}</div>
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
