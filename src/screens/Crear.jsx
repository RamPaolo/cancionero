/* Crear y organizar.
   - El encargado: canciones (editar, nuevas), misas y repertorios, componer, el grupo (propuestas, quién tiene la app)
     y la nube. Todo lo que cambia le llega a todos (se publica solo).
   - Los demás: los repertorios del grupo (para leer, cantar o tocar) y proponer canciones o correcciones. */
import { useMemo, useState } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Chip, Empty } from '../ui/kit.jsx';
import { songs, sections, massParts, displayTitle, songById, userSongs, isAdmin, visibleSets, pendingInbox, members, credits, myProps } from '../state/store.js';
import { useSongSearch, SongRow } from './Cantar.jsx';
import { fmtDate, todayISO, nCanciones } from '../lib/util.js';
import { season } from '../lib/liturgy.js';
import { CloudStatus, MisPropuestas } from './Grupo.jsx';

export function SetRows({ sets, onOpen }) {
  const today = todayISO();
  return (
    <div class="list">
      {sets.map((sl) => (
        <button type="button" class="song-row" onClick={() => onOpen(sl)}>
          <span class="sr-num"><Icon name={sl.kind === 'misa' ? 'church' : sl.kind === 'ensayo' ? 'guitar' : 'music'} size={18} /></span>
          <span class="sr-t"><b>{sl.name}</b><small>{sl.date ? fmtDate(sl.date + 'T12:00') + ' · ' : ''}{nCanciones(sl.items.filter((it) => it.songId).length)}{sl.date && sl.date < today ? ' · ya pasó' : ''}{sl.local ? ' · solo en este celular' : ''}{isAdmin.value && sl.group === false ? ' · solo para ti' : ''}</small></span>
          <Icon name="next" size={18} class="mi-go" />
        </button>
      ))}
    </div>
  );
}
const sortSets = (list) => {
  const today = todayISO();
  return list.slice().sort((a, b) => {
    const fa = a.date && a.date >= today, fb = b.date && b.date >= today;
    if (fa !== fb) return fa ? -1 : 1;
    return fa ? a.date.localeCompare(b.date) : (b.date || '').localeCompare(a.date || '') || (b.updated || 0) - (a.updated || 0);
  });
};

export function CrearHome({ tab }) {
  return isAdmin.value ? <AdminCrear tab={tab} /> : <LectorHome tab={tab} />;
}
function AdminCrear({ tab }) {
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
  const sets = sortSets(visibleSets.value);
  const np = pendingInbox.value.length;
  return (
    <Page env="crear" title="Crear y organizar" sub="Lo que cambias aquí le llega a todos" backTo="/"
      actions={<>
        <IconBtn icon="users" label="Grupo: propuestas y quién tiene la app" onClick={() => go('/grupo')} badge={np || null} />
        <IconBtn icon="settings" label="Ajustes" onClick={() => go('/crear/ajustes')} />
      </>}>
      <CloudStatus compact />
      {np > 0 && (
        <button type="button" class="inbox-banner" onClick={() => go('/grupo')}>
          <Icon name="bell" /><span><b>{np === 1 ? '1 propuesta' : np + ' propuestas'}</b> para revisar</span><Icon name="next" size={18} />
        </button>
      )}
      <Seg class="crear-tabs" value={t} onChange={(v) => go(v === 'componer' ? '/crear/componer' : '/crear/' + v, { replace: true })}
        options={[{ v: 'canciones', label: 'Canciones' }, { v: 'repertorios', label: 'Misas y repertorios' }, { v: 'componer', label: 'Componer' }]} label="Secciones" />
      {t === 'canciones' && (
        <>
          <div class="toolbar">
            <Btn kind="primary" icon="plus" onClick={() => go('/crear/cancion/nueva')}>Nueva canción</Btn>
            {edits > 0 && <Chip icon="pencil" active={sec === 'mias'} onClick={() => setSec(sec === 'mias' ? '' : 'mias')}>Sin publicar ({edits})</Chip>}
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
            {(found || list).map((s) => <SongRow s={s} onClick={() => go('/crear/cancion/' + s.id)} sub={s.by ? 'Agregada por ' + s.by : undefined}
              right={s.mine ? <Chip>nueva</Chip> : s.edited ? <Chip>sin publicar</Chip> : s.draft ? <Chip>borrador</Chip> : null} />)}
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
          {sets.length ? <SetRows sets={sets} onOpen={(sl) => go('/crear/repertorio/' + sl.id)} />
            : <Empty icon="calendar" title="Todavía no hay repertorios" text="Prepara la misa del domingo o la reunión del sábado: la app te sugiere los cantos de cada parte. Al guardarlo, le aparece a todos." />}
        </>
      )}
    </Page>
  );
}

/** los demás: repertorios del grupo y proponer */
function LectorHome({ tab }) {
  const t = tab === 'propuestas' ? 'propuestas' : 'repertorios';
  const who = (credits.value.contact && credits.value.contact.name) || 'Paolo';
  const sets = sortSets(visibleSets.value);
  const pend = myProps.value.filter((p) => p.status === 'pending').length;
  return (
    <Page env="crear" title="Repertorios y propuestas" sub={'Lo prepara ' + who + '; tú puedes proponer'} backTo="/"
      actions={<IconBtn icon="settings" label="Ajustes" onClick={() => go('/crear/ajustes')} />}>
      <Seg class="crear-tabs" value={t} onChange={(v) => go('/crear/' + v, { replace: true })}
        options={[{ v: 'repertorios', label: 'Repertorios del grupo' }, { v: 'propuestas', label: 'Proponer' + (pend ? ' (' + pend + ')' : '') }]} label="Secciones" />
      {t === 'repertorios' && (sets.length ? <SetRows sets={sets} onOpen={(sl) => go('/crear/repertorio/' + sl.id)} />
        : <Empty icon="calendar" title="Todavía no hay repertorios del grupo" text={'Cuando ' + who + ' prepare la misa o la reunión, aparece aquí sola (con internet).'} />)}
      {t === 'propuestas' && (
        <>
          <p class="lead-txt">¿Falta una canción o hay un error en una letra? Propónselo a {who}: le llega con tu nombre y, si la aprueba, le llega a todos.</p>
          <div class="toolbar">
            <Btn kind="primary" icon="plus" onClick={() => go('/crear/cancion/nueva')}>Proponer una canción nueva</Btn>
          </div>
          <p class="muted small mb">Para corregir una canción: ábrela en <b>Cantar</b>, toca <b>⋯</b> y elige <b>Proponer una corrección</b>.</p>
          <h3 class="group-h"><span>Mis propuestas</span></h3>
          <MisPropuestas />
        </>
      )}
    </Page>
  );
}
