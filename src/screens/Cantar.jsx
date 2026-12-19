/* Cantar: para todos. Lista sencilla de canciones y letra grande, con el aviso cuando el grupo está en vivo */
import { useMemo, useState, useEffect, useRef } from 'preact/hooks';
import { go, back, appUrl, route } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Chip, Btn, Sheet, MenuItem, Empty, Stepper } from '../ui/kit.jsx';
import { SongSheet, chordFormatter, songAsText } from '../ui/SongSheet.jsx';
import { Paper, PaperCredits } from '../ui/Paper.jsx';
import { songs, songById, modelOf, displayTitle, numTitle, songNum, songRef, sections, massParts, settings, setSetting, setting, searchIndex, favorites, toggleFav, pushRecent, recent, credits, notify, isAdmin } from '../state/store.js';
import { fold, firstLine } from '../lib/song.js';
import { shareText, keepAwake, nCanciones } from '../lib/util.js';
import { useGroupLive, LiveBanner } from './Follow.jsx';

export function useSongSearch(q) {
  return useMemo(() => {
    const f = fold(q);
    if (!f) return null;
    const words = f.split(' ');
    return searchIndex.value.filter((x) => words.every((w) => x.t.includes(w))).map((x) => x.s);
  }, [q, searchIndex.value]);
}
/** canciones agrupadas: misa por partes y el resto por secciones del cancionero */
export function groupedSongs({ includeDrafts } = {}) {
  const all = songs.value.filter((s) => includeDrafts || !s.draft);
  const groups = [];
  const parts = massParts.value;
  const misa = all.filter((s) => s.mass && s.mass.length);
  if (misa.length) {
    for (const p of parts) {
      const list = misa.filter((s) => s.mass.includes(p.id));
      groups.push({ id: 'misa:' + p.id, title: p.name, kicker: 'Misa', part: p, songs: list });
    }
  }
  for (const sec of sections.value) {
    if (sec.id === 'misa') continue;
    const list = all.filter((s) => s.section === sec.id && !(s.mass && s.mass.length));
    if (list.length) groups.push({ id: sec.id, title: sec.name, kicker: sec.sub, color: sec.color, songs: list });
  }
  // las que no tienen sección del cancionero (nuevas, agregadas por el encargado o propuestas aprobadas)
  const mine = all.filter((s) => !(s.mass && s.mass.length) && !sections.value.some((x) => x.id === s.section));
  if (mine.length) groups.push({ id: 'mias', title: 'Canciones nuevas', kicker: 'Agregadas hace poco', songs: mine });
  return groups;
}

export function SongRow({ s, onClick, right, sub, part }) {
  const sec = sections.value.find((x) => x.id === s.section);
  return (
    <button type="button" class="song-row" onClick={onClick}>
      <span class="sr-num" style={sec ? { '--c': sec.color } : null}>{songNum(s) || '•'}</span>
      <span class="sr-t">
        <b>{displayTitle(s)}</b>
        <small>{sub != null ? sub : firstLine(s)}</small>
      </span>
      {part && <Chip>{part}</Chip>}
      {right}
    </button>
  );
}

export function CantarHome() {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState(setting('cantarTab') || 'todas');
  const found = useSongSearch(q);
  useGroupLive();
  const groups = useMemo(() => groupedSongs(), [songs.value]);
  const favs = favorites.value.map((id) => songById.value.get(id)).filter(Boolean);
  const open = (s, de) => go('/cantar/' + s.id + (de ? '?de=' + de : ''));
  const changeTab = (t) => { setTab(t); setSetting('cantarTab', t); };
  return (
    <Page env="cantar" title="Cantar" sub="Letras para seguir la canción" backTo="/"
      actions={<IconBtn icon="share" label="Compartir el cancionero" onClick={async () => {
        const c = credits.value;
        const r = await shareText({ title: 'Cancionero ' + c.name, text: 'Cancionero «' + c.name + '» (' + c.subtitle + (c.place ? ', ' + c.place.split(',')[0] : '') + '): las letras de todas las canciones, en el celular y sin instalar nada.', url: appUrl('/cantar') });
        if (r === 'copied') notify('Enlace copiado: pégalo en WhatsApp', { kind: 'ok' });
      }} />}>
      <LiveBanner big />
      <div class="search">
        <Icon name="search" />
        <input type="search" placeholder="Buscar canción o una frase de la letra" value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Buscar canción" autofocus={!!route.value.q.buscar} />
        {q && <IconBtn icon="close" label="Borrar" onClick={() => setQ('')} />}
      </div>
      {found ? (
        <div class="list">
          {found.length ? found.map((s) => <SongRow s={s} onClick={() => open(s)} />) : <Empty icon="search" title="No encontré esa canción" text="Prueba con otra palabra de la letra." />}
        </div>
      ) : (
        <>
          <Seg value={tab} onChange={changeTab} options={[{ v: 'todas', label: 'Alabanzas' }, { v: 'misa', label: 'Misa' }, { v: 'fav', label: 'Favoritas' }]} label="Grupos de canciones" class="mb" />
          {tab === 'fav' && (favs.length ? <div class="list">{favs.map((s) => <SongRow s={s} onClick={() => open(s, 'fav')} />)}</div>
            : <Empty icon="heart" title="Aún no tienes favoritas" text="Toca el corazón en una canción para tenerla aquí." />)}
          {tab !== 'fav' && groups.filter((g) => (tab === 'misa') === g.id.startsWith('misa:')).map((g) => (
            <section class="group" key={g.id}>
              <h3 class="group-h" style={g.color ? { '--c': g.color } : null}><span>{g.title}</span>{g.kicker && <small>{g.kicker}</small>}</h3>
              {g.part && <p class="group-note">{g.part.when}{g.part.note ? ' · ' + g.part.note : ''}</p>}
              <div class="list">
                {g.songs.length ? g.songs.map((s) => <SongRow s={s} onClick={() => open(s, g.id)} />) : <p class="muted small pad">Sin canciones todavía.</p>}
              </div>
            </section>
          ))}
          {tab !== 'fav' && recent.value.length > 0 && tab === 'todas' && null}
        </>
      )}
    </Page>
  );
}

/** lista de la que se vino (para pasar a la anterior o la siguiente) */
function contextList(de) {
  if (!de) return null;
  if (de === 'fav') return favorites.value;
  if (de.startsWith('l.')) return de.slice(2).split('.').filter((id) => songById.value.get(id));
  const g = groupedSongs().find((x) => x.id === de);
  return g ? g.songs.map((s) => s.id) : null;
}

export function TextSizeSheet({ open, onClose, keyName = 'lyricScale' }) {
  const v = setting(keyName);
  return (
    <Sheet open={open} onClose={onClose} title="Tamaño de la letra">
      <div class="row center gap">
        <Stepper value={v} min={0.7} max={2.4} step={0.1} onChange={(x) => setSetting(keyName, x)} format={(x) => Math.round(x * 100) + ' %'} label="tamaño" />
      </div>
      <p class="preview-text" style={{ fontSize: `calc(1.25rem * ${v})` }}>Alabaré, alabaré a mi Señor</p>
      <div class="row center gap mt">
        <Seg value={setting('theme')} onChange={(t) => setSetting('theme', t)} options={[{ v: 'light', label: 'Claro', icon: 'sun' }, { v: 'dark', label: 'Oscuro', icon: 'moon' }, { v: 'auto', label: 'Automático' }]} label="Colores" />
      </div>
    </Sheet>
  );
}

export function CantarSong({ id, from }) {
  const s = songById.value.get(id);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [more, setMore] = useState(false);
  const sw = useRef(null);
  useEffect(() => { if (s) pushRecent(s.id); window.scrollTo(0, 0); }, [id]);
  useEffect(() => { if (setting('keepAwake')) { keepAwake.want = true; keepAwake(true); } return () => { keepAwake.want = false; keepAwake(false); }; }, []);
  const m = s ? modelOf(s) : null;
  const fmt = useMemo(() => chordFormatter({ shift: 0, notation: setting('notation'), key: m && m.key, keepSpelling: true }), [m, settings.value.notation]);
  if (!s) return <Page env="cantar" title="Canción" backTo="/cantar"><Empty title="No encontré esta canción" text="Puede que se haya quitado del cancionero." /></Page>;
  const withChords = setting('readerChords') && m.hasChords;
  const list = contextList(from);
  const idx = list ? list.indexOf(id) : -1;
  const prev = idx > 0 ? list[idx - 1] : null, next = list && idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const sec = sections.value.find((x) => x.id === s.section);
  const parts = (s.mass || []).map((p) => (massParts.value.find((x) => x.id === p) || {}).name).filter(Boolean);
  const fav = favorites.value.includes(id);
  const share = async () => {
    const c = credits.value;
    const text = numTitle(s) + '\n\n' + songAsText(m, fmt, false) + '\n\n— Cancionero ' + c.name + ' · ' + c.subtitle + (c.place ? ' (' + c.place + ')' : '');
    const r = await shareText({ title: displayTitle(s), text, url: appUrl('/cantar/' + s.id) });
    if (r === 'copied') notify('Letra copiada: pégala en WhatsApp', { kind: 'ok' });
  };
  const goTo = (sid) => sid && go('/cantar/' + sid + '?de=' + from, { replace: true });
  // deslizar a los lados sobre la hoja: otra canción de la lista
  const onTs = (e) => { const t = e.touches[0]; sw.current = { x: t.clientX, y: t.clientY, at: Date.now() }; };
  const onTe = (e) => {
    const a = sw.current; sw.current = null;
    if (!a || !list) return;
    const t = e.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2 && Date.now() - a.at < 700) goTo(dx < 0 ? next : prev);
  };
  const pager = (prev || next) ? (
    <nav class="pp-pager" aria-label="Canciones">
      <IconBtn icon="back" label="Canción anterior" disabled={!prev} onClick={() => goTo(prev)} />
      <span class="reader-pos">{songRef(s) || '·'}</span>
      <IconBtn icon="next" label="Canción siguiente" disabled={!next} onClick={() => goTo(next)} />
    </nav>
  ) : null;
  return (
    <Page env="cantar" class="reading" title={numTitle(s)} sub={[sec && sec.name, ...parts].filter(Boolean).join(' · ')} backTo={from === 'fav' ? '/cantar' : '/cantar'}
      actions={<>
        <IconBtn icon="text" label="Tamaño de la letra" onClick={() => setSizeOpen(true)} />
        <IconBtn icon="heart" label={fav ? 'Quitar de favoritas' : 'Agregar a favoritas'} active={fav} onClick={() => toggleFav(id)} />
        <IconBtn icon="more" label="Más opciones" onClick={() => setMore(true)} />
      </>}>
      <div class="reader-paper" onTouchStart={onTs} onTouchEnd={onTe}>
        <Paper song={s} model={m} mode={withChords ? 'chords' : 'lyrics'} fmt={fmt} scale={setting('lyricScale')} title={numTitle(s)} slot={pager}
          next={next ? { title: numTitle(songById.value.get(next)), go: () => goTo(next) } : null}>
          <PaperCredits />
        </Paper>
      </div>
      <TextSizeSheet open={sizeOpen} onClose={() => setSizeOpen(false)} />
      <Sheet open={more} onClose={() => setMore(false)} title={displayTitle(s)}>
        <MenuItem icon="share" title="Compartir la letra" hint="Por WhatsApp u otra app" onClick={() => { setMore(false); share(); }} />
        {m.hasChords && <MenuItem icon="music" title={withChords ? 'Ocultar los acordes' : 'Ver los acordes'} hint="Para quien toca un instrumento" onClick={() => { setSetting('readerChords', !withChords); setMore(false); }} />}
        {(s.refs || []).filter((u) => /youtu/.test(u)).slice(0, 2).map((u, k) => <MenuItem icon="youtube" title={k ? 'Otra versión en YouTube' : 'Escuchar en YouTube'} hint="Para aprenderla en casa" href={u} />)}
        <MenuItem icon="play" title="Tocar con acordes" hint="Letra con acordes que baja sola" onClick={() => { setMore(false); go('/tocar/c-' + s.id); }} />
        <MenuItem icon="guitar" title="Practicar con mi instrumento" onClick={() => { setMore(false); go('/practicar/' + s.id); }} />
        {isAdmin.value
          ? <MenuItem icon="pencil" title="Editar esta canción" hint="Lo que cambies le llega a todos" onClick={() => { setMore(false); go('/crear/cancion/' + s.id); }} />
          : <MenuItem icon="pencil" title="Proponer una corrección" hint={'Le llega a ' + ((credits.value.contact && credits.value.contact.name) || 'Paolo') + ' con tu nombre'} onClick={() => { setMore(false); go('/crear/cancion/' + s.id); }} />}
      </Sheet>
    </Page>
  );
}

/** lista compartida por enlace (#/lista/<nombre>/<ids separados por punto>): las canciones en orden, para leer */
export function SharedList({ name, ids }) {
  const list = String(ids || '').split('.').map((id) => songById.value.get(id)).filter(Boolean);
  const title = name ? decodeURIComponent(name) : 'Canciones de hoy';
  const de = 'l.' + list.map((x) => x.id).join('.');
  return (
    <Page env="cantar" title={title} sub={nCanciones(list.length)} backTo="/cantar">
      {list.length ? (
        <div class="list">{list.map((x) => <SongRow s={x} onClick={() => go('/cantar/' + x.id + '?de=' + de)} part={x.mass && x.mass.length ? (massParts.value.find((p) => p.id === x.mass[0]) || {}).name : null} />)}</div>
      ) : <Empty title="No encontré estas canciones" text="Puede que el enlace esté incompleto." />}
      {list.length > 0 && <Btn kind="primary" block class="mt" icon="music" onClick={() => go('/cantar/' + list[0].id + '?de=' + de)}>Empezar a leer</Btn>}
    </Page>
  );
}
