/* ¿Cómo se usa? Explicación sencilla de la app, para todos y para el encargado. */
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, Btn } from '../ui/kit.jsx';
import { credits, isAdmin } from '../state/store.js';

function Part({ icon, title, open, children }) {
  return (
    <details class="help-part card mb" open={open}>
      <summary><Icon name={icon} size={20} /><b>{title}</b></summary>
      <div class="help-body">{children}</div>
    </details>
  );
}

export function Ayuda() {
  const who = (credits.value.contact && credits.value.contact.name) || 'Paolo';
  const boss = isAdmin.value;
  return (
    <Page env="home" title="¿Cómo se usa?" sub="El cancionero, paso a paso" backTo="/">
      <p class="lead-txt">La app tiene cuatro partes: <b>Cantar</b> (las letras), <b>Practicar</b> (con tu instrumento), <b>En vivo</b> (tocar y seguir al grupo) y <b>{boss ? 'Crear y organizar' : 'Repertorios'}</b>. Funciona sin internet, menos lo de en vivo y las propuestas.</p>

      <Part icon="music" title="Cantar: la hoja con la letra" open>
        <ul>
          <li>Busca la canción (o una frase de la letra) o elígela de su grupo: Alabanzas, Misa o Favoritas.</li>
          <li>La hoja es una página larga: <b>bájala con el dedo</b>. Mientras bajas, la letra usa toda la pantalla (solo se ven los bordes del dibujo) y al final aparece Jesús con el corderito y la siguiente canción. Si la canción es corta, entra entera.</li>
          <li>La letra es la de tu cancionero en PDF. Todos los renglones van del mismo tamaño; solo los muy largos se achican un poquito, y si ni así entran, se parten en dos.</li>
          <li><b>T</b>: tamaño de la letra. <b>♥</b>: favoritas.</li>
          <li>Para pasar de canción: toca el letrero de <b>«Sgte canción»</b> (al final), los botones <b>‹ 1/4 ›</b> (debajo de la hoja) o desliza la hoja hacia un costado.</li>
          <li><b>⋯</b>: compartir la letra por WhatsApp, ver los acordes, escucharla en YouTube, tocarla o practicarla{boss ? ', y editarla' : ', y proponer una corrección'}.</li>
        </ul>
      </Part>

      <Part icon="radio" title="Seguir al grupo en vivo">
        <ul>
          <li>Cuando {who} toca en vivo, en el inicio aparece <b>«El grupo está en vivo → Seguir»</b>. También se puede abrir con el enlace o el QR que comparte.</li>
          <li>La hoja baja sola por donde se está cantando y cambia sola de canción.</li>
          <li>Si la mueves con el dedo, deja de seguir; toca el botón <b>«Volver a lo que se canta»</b> que aparece abajo.</li>
          <li>En <b>⋯</b> puedes ver la letra con acordes (para los que tocan).</li>
          <li>Si arriba dice <b>«Sin señal: puede estar atrasado»</b>, se te fue el internet (a ti o a quien dirige). Apenas vuelve, se pone al día solo; mientras, puedes elegir tú la canción.</li>
        </ul>
      </Part>

      <Part icon="list" title="Repertorios y compartirlos">
        <ul>
          <li>Los repertorios que prepara {who} (la misa, la reunión del sábado, un ensayo) aparecen solos en todos los celulares, en <b>{boss ? 'Crear y organizar → Misas y repertorios' : 'Repertorios'}</b> y en el inicio («Hoy»).</li>
          <li>Abre uno y toca <b>Cantar</b> para leer las letras en orden, o <b>Tocar</b> para la letra con acordes.</li>
          <li><b>Compartir</b> manda por WhatsApp la lista con un enlace: quien lo abre ve las letras en orden en su celular, <b>sin instalar nada</b>.</li>
        </ul>
      </Part>

      <Part icon="play" title="Tocar: los controles">
        <ul>
          <li><b>▶</b> (abajo): la letra con acordes baja sola. <b>−</b> y <b>+</b>: más lento o más rápido (se guarda por canción).</li>
          <li>Si la canción tiene sus acordes marcados en el tiempo, baja al ritmo de esa grabación.</li>
          <li><b>«Sigue»</b> (abajo a la derecha) pasa a la siguiente canción; <b>‹</b> vuelve a la anterior. También deslizando de costado.</li>
          <li>Tocar la parte de abajo de la pantalla baja una página; la de arriba, sube. Con un <b>pedal</b> o teclado: Re Pág, flechas o espacio.</li>
          <li>Mantener presionado un renglón: «aquí estamos».</li>
          <li><b>🎤</b>: la app escucha (micrófono o teclado por cable) y sigue la canción sola, aunque nadie la elija. Si cambian de canción, se saltan una parte o la repiten, los va siguiendo; y cuando no está segura del renglón no marca nada: deja la letra entera a la vista. Si entra una llamada u otra app le quita el micrófono, lo vuelve a abrir sola.</li>
          <li>Si cambian de canción y la app duda, abajo aparece <b>«¿Cambiaron de canción?»</b> con las más probables: cada uno toca la que están cantando y la ve en su celular.</li>
          <li><b>Oído de la voz</b> (23 MB, una sola vez: con wifi se baja solo al entrar a Tocar; con datos, desde ⋯ o Ajustes; después funciona sin internet): la app entiende la letra que cantan. Así sigue también <b>a capela</b> (solo voces), y con instrumentos distingue estrofas que tienen los mismos acordes. Sin instrumentos se guía solo por la letra; cuando entran la guitarra o el piano, por los dos.</li>
          <li>Para que entienda bien: el celular <b>cerca de quien canta</b> (más cerca de la voz que de la guitarra o del parlante) y cantar claro. Abajo se ve lo último que entendió, entre «comillas».</li>
          <li><b>La nota de arriba</b> (por ejemplo «E»): cambiar el tono. <b>⋯</b>: tamaño, acordes, mandar con la voz («siguiente», «anterior», «baja», «sube», «pausa», «dale»; necesita internet).</li>
        </ul>
      </Part>

      <Part icon="guitar" title="Practicar">
        <ul>
          <li>Elige quién practica (cada uno con su instrumento, sus números del 1 al 7 si los usa, y su avance).</li>
          <li>Practica una canción por partes, al ritmo o con la grabación; también ejercicios y piezas con notas que caen.</li>
        </ul>
      </Part>

      {!boss && (
        <Part icon="pencil" title={'Proponer canciones o correcciones a ' + who}>
          <ul>
            <li>Nadie más que {who} cambia el cancionero. Si falta una canción o hay un error, <b>propónselo</b>:</li>
            <li>Canción nueva: <b>Repertorios → Proponer → Proponer una canción nueva</b>.</li>
            <li>Corrección: abre la canción en Cantar, <b>⋯ → Proponer una corrección</b>, cambia lo que haga falta y toca <b>Enviar</b>.</li>
            <li>Le llega con tu nombre. En <b>Mis propuestas</b> ves si la aprobó; si la aprueba, le llega a todos.</li>
          </ul>
        </Part>
      )}

      <Part icon="download" title="Instalar la app en el celular">
        <ul>
          <li>Abre el enlace en <b>Chrome</b>, toca <b>⋮</b> y elige <b>«Instalar app»</b> (o «Agregar a la pantalla principal»).</li>
          <li>Cuando hay una versión nueva, se pone sola la próxima vez que abres la app; si quieres tenerla ya, toca <b>«Hay una versión nueva → Actualizar»</b>. No se pierden las favoritas ni el avance.</li>
        </ul>
      </Part>

      {boss ? (
        <Part icon="lock" title={'Para ' + who + ' (encargado)'} open>
          <ul>
            <li>Solo tu equipo (el que tiene tu clave de GitHub) edita. Los demás leen, cantan, tocan, practican y proponen.</li>
            <li><b>Crear y organizar</b>: canciones nuevas, editar, misas y repertorios. Al guardar, en un minuto <b>le llega a todos</b> y queda guardado en la nube (tu GitHub). Arriba dice si está todo guardado.</li>
            <li><b>En vivo</b>: abre el repertorio y toca <b>«En vivo con el grupo»</b> (o el botón de la antena en Tocar). El enlace y el QR son siempre los mismos; en Ajustes puedes poner tu sala como «sala del grupo» para que les aparezca sola.</li>
            <li><b>Grupo</b> (el ícono de personas en Crear): las <b>propuestas</b> (Aprobar, Aprobar y retocar, No por ahora con un mensaje) y <b>quiénes tienen la app</b> (nombre, si la instalaron y cuándo la abrieron).</li>
            <li><b>Si pierdes el celular</b>: en el nuevo, Ajustes → «Activar el modo encargado», crea otra clave en GitHub y pégala. Canciones y repertorios vuelven solos; con la clave de tu <b>copia privada</b> vuelven tu sala en vivo, tu buzón, la lista del grupo, favoritas y quién practica.</li>
          </ul>
          <Btn kind="soft" icon="users" onClick={() => go('/grupo')}>Ir al grupo</Btn>
        </Part>
      ) : (
        <p class="muted small">¿Eres {who}? En Ajustes, «Activar el modo encargado».</p>
      )}
    </Page>
  );
}
