/* Crear y organizar: canciones (editar, nuevas), misas y repertorios, componer y ajustes del cancionero */
import { useMemo, useState } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Chip, Empty, MenuItem } from '../ui/kit.jsx';
import { songs, sections, setlists, massParts, displayTitle, songById, userSongs } from '../state/store.js';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { fmtDate, todayISO } from '../lib/util.js';
import { season } from '../lib/liturgy.js';

export function CrearHome({ tab }) {
  const t = tab || 'canciones';
  const [q, setQ] = useState('');
  const [sec, setSec] = useState('');
  const found = useSongSearch(q);
  const edits = Object.values(userSongs.value).length;
  const list = useMemo(() => {
    let l = songs.value;
    if (sec === 'mias') l = l.filter((s) => s.mine || s.edited);
    else if (sec) l = l.filter((s) => s.section === sec);
    return l;
  }, [songs.value, sec]);
  const today = todayISO();
  const sets = setlists.value.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.updated || 0) - (a.updated || 0));
  return (
    <Page env="crear" title="Crear y organizar" sub="Canciones, misas, repertorios y componer" backTo="/"
      actions={<IconBtn icon="settings" label="Ajustes y publicar" onClick={() => go('/crear/ajustes')} />}>
      <Seg class="crear-tabs" value={t} onChange={(v) => go(v === 'componer' ? '/crear/componer' : '/crear/' + v, { replace: true })}
        options={[{ v: 'canciones', label: 'Canciones' }, { v: 'repertorios', label: 'Misas y repertorios' }, { v: 'componer', label: 'Componer' }]} label="Secciones" />
      {t === 'canciones' && (
        <>
          <div class="toolbar">
            <Btn kind="primary" icon="plus" onClick={() => go('/crear/cancion/nueva')}>Nueva canción</Btn>
            {edits > 0 && <Chip icon="pencil" active={sec === 'mias'} onClick={() => setSec(sec === 'mias' ? '' : 'mias')}>Cambios en este equipo ({edits})</Chip>}
          </div>
          <div class="search">
            <Icon name="search" />
            <input type="search" placeholder="Buscar para editar" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Buscar" />
          </div>
          {!found && (
            <div class="chips-wrap mb">
              <Chip active={!sec} onClick={() => setSec('')}>Todas</Chip>
              {sections.value.map((x) => <Chip active={sec === x.id} onClick={() => setSec(x.id)} color={x.color}>{x.name}</Chip>)}
            </div>
          )}
          <div class="list">
            {(found || list).map((s) => <SongRow s={s} onClick={() => go('/crear/cancion/' + s.id)} right={s.mine ? <Chip>nueva</Chip> : s.edited ? <Chip>editada</Chip> : s.draft ? <Chip>borrador</Chip> : null} />)}
          </div>
        </>
      )}
      {t === 'repertorios' && (
        <>
          <div class="tip"><Icon name="church" /><span>Hoy: <b>{season(today).name}</b>. {season(today).hint}</span></div>
          <div class="toolbar">
            <Btn kind="primary" icon="church" onClick={() => go('/crear/repertorio/nueva-misa')}>Nueva misa</Btn>
            <Btn kind="soft" icon="list" onClick={() => go('/crear/repertorio/nuevo')}>Nueva reunión</Btn>
            <Btn kind="ghost" icon="guitar" onClick={() => go('/crear/repertorio/nuevo-ensayo')}>Nuevo ensayo</Btn>
          </div>
          {sets.length ? (
            <div class="list">
              {sets.map((sl) => (
                <button type="button" class="song-row" onClick={() => go('/crear/repertorio/' + sl.id)}>
                  <span class="sr-num"><Icon name={sl.kind === 'misa' ? 'church' : sl.kind === 'ensayo' ? 'guitar' : 'music'} size={18} /></span>
                  <span class="sr-t"><b>{sl.name}</b><small>{sl.date ? fmtDate(sl.date + 'T12:00') + ' · ' : ''}{sl.items.length} canciones{sl.date && sl.date < today ? ' · ya pasó' : ''}</small></span>
                  <Icon name="next" size={18} class="mi-go" />
                </button>
              ))}
            </div>
          ) : <Empty icon="calendar" title="Todavía no hay repertorios" text="Prepara la misa del domingo o la reunión del sábado: la app te sugiere los cantos de cada parte." />}
        </>
      )}
    </Page>
  );
}
