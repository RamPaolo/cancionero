/* Inicio: buscar una canción, lo que toca hoy, los cuatro entornos y lo último que se abrió */
import { useEffect, useState } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Btn, Chip, IconBtn } from '../ui/kit.jsx';
import { Flame } from '../ui/art.jsx';
import { credits, visibleSets, songById, displayTitle, numTitle, recent, isAdmin, pendingInbox, book, setting, myProps } from '../state/store.js';
import { NameCard } from './Grupo.jsx';
import { misaDeAhora } from '../lib/liturgy.js';
import { todayISO, fmtDate } from '../lib/util.js';
import { useGroupLive, LiveBanner } from './Follow.jsx';
import { VivoStrip } from '../ui/VivoStrip.jsx';
import { SongRow } from './Cantar.jsx';
import { installPrompt, promptInstall } from '../lib/update.js';

const ENVS = [
  { id: 'cantar', icon: 'music', title: 'Cantar', text: 'Letras para seguir cada canción', to: '/cantar' },
  { id: 'practicar', icon: 'guitar', title: 'Practicar', text: 'Con tu instrumento, hasta saberla', to: '/practicar' },
  { id: 'vivo', icon: 'radio', title: 'En vivo', text: 'Tocar y que el grupo te siga', to: '/vivo' },
  { id: 'crear', icon: 'pencil', title: 'Crear y organizar', text: 'Canciones, misas y repertorios', to: '/crear' },
];
// los demás no editan: ven los repertorios del grupo y proponen
const ENVS_LECTOR = [ENVS[0], ENVS[1], { ...ENVS[2], text: 'Tocar con acordes o seguir al grupo' },
  { id: 'crear', icon: 'list', title: 'Repertorios', text: 'Los del grupo, y proponer canciones', to: '/crear' }];

export function Home() {
  const c = credits.value;
  const s = misaDeAhora();
  useGroupLive();
  useEffect(() => { document.body.dataset.env = 'home'; }, []);
  const today = todayISO();
  const next = visibleSets.value.filter((x) => x.date && x.date >= today && x.group !== false).sort((a, b) => a.date.localeCompare(b.date))[0];
  const boss = isAdmin.value;
  const np = boss ? pendingInbox.value.length : 0;
  const [askName, setAskName] = useState(() => !boss && !setting('name') && !localStorage.getItem('fdp3.nameAsked'));
  const answered = !boss ? myProps.value.filter((p) => p.status !== 'pending' && !p.seen).length : 0;
  const rec = recent.value.map((id) => songById.value.get(id)).filter(Boolean).slice(0, 4);
  return (
    <div class="page env-home">
      <header class="home-top">
        <Flame size={34} />
        <div class="home-brand"><small>Cancionero</small><b>{c.name}</b></div>
        <IconBtn icon="help" label="¿Cómo se usa?" onClick={() => go('/ayuda')} />
        <IconBtn icon="settings" label="Ajustes" onClick={() => go('/crear/ajustes')} />
        <VivoStrip />
      </header>
      <main class="page-body home-body">
        <button type="button" class="home-search" onClick={() => go('/cantar?buscar=1')}><Icon name="search" /><span>Buscar canción o una frase…</span></button>
        <LiveBanner />
        {askName && book.value && book.value.admin && book.value.admin.pub && <NameCard onDone={() => setAskName(false)} />}
        {np > 0 && (
          <button type="button" class="inbox-banner" onClick={() => go('/grupo')}>
            <Icon name="bell" /><span><b>{np === 1 ? '1 propuesta' : np + ' propuestas'}</b> del grupo para revisar</span><Icon name="next" size={18} />
          </button>
        )}
        {answered > 0 && (
          <button type="button" class="inbox-banner" onClick={() => go('/crear/propuestas')}>
            <Icon name="bell" /><span><b>{(credits.value.contact && credits.value.contact.name) || 'Paolo'} respondió</b> a tus propuestas</span><Icon name="next" size={18} />
          </button>
        )}
        {next && (
          <div class="card today">
            <div class="today-t">
              <small>{next.date === today ? 'Hoy' : fmtDate(next.date + 'T12:00')}</small>
              <b>{next.name}</b>
              <em>{next.items.map((it) => { const so = songById.value.get(it.songId); return so ? numTitle(so) : ''; }).filter(Boolean).slice(0, 4).join(' · ')}</em>
            </div>
            <div class="today-a">
              <Btn kind="primary" size="sm" icon="play" class="env-vivo" onClick={() => go('/tocar/' + next.id)}>Tocar</Btn>
              <Btn kind="ghost" size="sm" onClick={() => go('/crear/repertorio/' + next.id)}>{boss ? 'Ver' : 'Letras'}</Btn>
            </div>
          </div>
        )}
        <div class="env-grid">
          {(boss ? ENVS : ENVS_LECTOR).map((e) => (
            <button type="button" class={'env-card env-' + e.id} onClick={() => go(e.to)} key={e.id}>
              <span class="env-ic"><Icon name={e.icon} size={22} /></span>
              <span class="env-tt"><span class="env-t">{e.title}</span><span class="env-d">{e.text}</span></span>
            </button>
          ))}
        </div>
        {rec.length > 0 && (
          <section class="home-sec">
            <h3 class="home-h">Abiertas hace poco</h3>
            <div class="list">{rec.map((x) => <SongRow s={x} onClick={() => go('/cantar/' + x.id)} />)}</div>
          </section>
        )}
        {installPrompt.value && (
          <div class="card install-card">
            <Icon name="download" />
            <p><b>Instala el cancionero</b><br /><small>Abre más rápido y funciona sin internet.</small></p>
            <Btn kind="primary" size="sm" onClick={promptInstall}>Instalar</Btn>
          </div>
        )}
        <p class="season-hint"><Icon name="calendar" size={15} /> <span><b>{s.name}.</b> En la misa de hoy {s.dia && s.dia !== 'Domingo' ? '(' + s.dia + ') ' : ''}{s.hint.replace(/^.*?: /, '')}.</span></p>
        <footer class="home-foot">
          <img src="imagenes/jesus-cordero.webp" alt="Jesús con un corderito" width="61" height="120" loading="lazy" />
          <p><b>{c.group || c.subtitle}</b>{c.place ? ' · ' + c.place : ''}<br />{c.meeting ? 'Nos reunimos los ' + c.meeting.toLowerCase().replace(/^sábados?,?\s*/, 'sábados, ').replace(/\.$/, '') + '. ' : ''}{c.invite}<br /><small>Hecho con cariño por {c.by || 'Paolo'}</small></p>
        </footer>
      </main>
    </div>
  );
}
