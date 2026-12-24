/* La app: rutas por entorno (Cantar, Practicar, En vivo, Crear) */
import { useEffect, useState } from 'preact/hooks';
import { route, go } from './ui/router.js';
import { Toasts, Btn, Spinner } from './ui/kit.jsx';
import { updateReady, applyUpdate } from './lib/update.js';
import { Home } from './screens/Home.jsx';
import { CantarHome, CantarSong, SharedList } from './screens/Cantar.jsx';
import { FollowRoom } from './screens/Follow.jsx';
import { book, isAdmin } from './state/store.js';
import { live } from './sync/room.js';

// entornos más pesados: se cargan cuando se abren
const lazy = (loader, name) => {
  let Comp = null, p = null;
  return function Lazy(props) {
    const [, force] = useState(0);
    useEffect(() => { if (!Comp) { p = p || loader(); p.then((m) => { Comp = m[name]; force((x) => x + 1); }); } }, []);
    return Comp ? <Comp {...props} /> : <div class="page-loading"><Spinner size={30} /></div>;
  };
};
const PracticarHome = lazy(() => import('./screens/Practicar.jsx'), 'PracticarHome');
const PracticeSong = lazy(() => import('./screens/practicar/Cancion.jsx'), 'PracticeSong');
const Afinador = lazy(() => import('./screens/practicar/Afinador.jsx'), 'Afinador');
const EjercicioPage = lazy(() => import('./screens/practicar/Ejercicio.jsx'), 'EjercicioPage');
const DevicesPage = lazy(() => import('./screens/Practicar.jsx'), 'DevicesPage');
const NotasPractice = lazy(() => import('./screens/Notas.jsx'), 'NotasPractice');
const VivoHome = lazy(() => import('./screens/Vivo.jsx'), 'VivoHome');
const Tocar = lazy(() => import('./screens/Tocar.jsx'), 'Tocar');
const CrearHome = lazy(() => import('./screens/Crear.jsx'), 'CrearHome');
const SongEditor = lazy(() => import('./screens/Editor.jsx'), 'SongEditor');
const SetlistEditor = lazy(() => import('./screens/Setlists.jsx'), 'SetlistEditor');
const Ajustes = lazy(() => import('./screens/Ajustes.jsx'), 'Ajustes');
const Componer = lazy(() => import('./screens/Componer.jsx'), 'Componer');
const Tiempo = lazy(() => import('./screens/Tiempo.jsx'), 'Tiempo');
const Ayuda = lazy(() => import('./screens/Ayuda.jsx'), 'Ayuda');
const GrupoHome = lazy(() => import('./screens/Grupo.jsx'), 'GrupoHome');
const PropuestaView = lazy(() => import('./screens/Grupo.jsx'), 'PropuestaView');
const EncargadoSetup = lazy(() => import('./screens/Grupo.jsx'), 'EncargadoSetup');

function Router() {
  const r = route.value;
  const [a, b, c] = r.parts;
  switch (a) {
    case undefined: return <Home />;
    case 'cantar': return b ? <CantarSong id={b} from={r.q.de} /> : <CantarHome />;
    case 'sala': return <FollowRoom room={b} as={r.q.como} />;
    case 'practicar':
      if (b === 'equipo') return <DevicesPage />;
      if (b === 'notas') return <NotasPractice id={c} />;
      if (b === 'afinador') return <Afinador />;
      if (b === 'ejercicio') return <EjercicioPage id={c} />;
      return b ? <PracticeSong id={b} /> : <PracticarHome />;
    case 'vivo': if (b !== 'dirigir') return <VivoHome />; return <Tocar key={'t' + (c || 'libre')} setId={c || 'libre'} share />;   // (la misma pantalla que «tocar»: compartir o dejar de compartir no la reinicia)
    case 'tocar': return <Tocar key={'t' + (b || 'libre')} setId={b || 'libre'} />;
    case 'lista': return <SharedList name={b} ids={c} />;
    case 'ayuda': return <Ayuda />;
    case 'encargado': return <EncargadoSetup />;
    case 'grupo': return b === 'propuesta' ? <PropuestaView id={c} /> : <GrupoHome />;
    case 'crear':
      if (b === 'cancion') return <SongEditor key={c || 'nueva'} id={c} />;
      if (b === 'repertorio') return <SetlistEditor key={c || 'nuevo'} id={c} />;
      if (b === 'ajustes') return <Ajustes section={c} />;
      if (b === 'componer') return <Componer />;
      if (b === 'tiempo') return isAdmin.value ? <Tiempo id={c} /> : <CrearHome tab="repertorios" />;
      if (b === 'componer' && !isAdmin.value) return <CrearHome tab="repertorios" />;
      return <CrearHome tab={b} />;
    default: go('/', { replace: true }); return null;
  }
}

export function App() {
  if (!book.value) {
    return (
      <div class="app"><div class="page-loading">
        <p>No se pudieron cargar las canciones. Revisa tu conexión a internet la primera vez.</p>
        <Btn kind="primary" onClick={() => location.reload()}>Volver a intentar</Btn>
      </div></div>
    );
  }
  // en medio de un en vivo no se avisa (tocar «Actualizar» ahí cortaría lo que están haciendo): se pone sola la próxima vez que abran
  const [a, b] = route.value.parts, enVivo = a === 'tocar' || (a === 'vivo' && b === 'dirigir') || (a === 'sala' && live.value.state && live.value.state.live);
  return (
    <div class="app">
      <Router />
      {updateReady.value && !enVivo && (
        <div class="update-bar" role="status">
          <span>Hay una versión nueva del cancionero.</span>
          <Btn kind="primary" size="sm" onClick={applyUpdate}>Actualizar</Btn>
        </div>
      )}
      <Toasts />
    </div>
  );
}
