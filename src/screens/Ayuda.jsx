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
          <li>La letra es la del cancionero en PDF: en cada canción, <b>toda del mismo tamaño</b>, con el espacio entre estrofas del original (más suelta si es corta) y los puntitos que separan los coros. Ningún renglón se parte.</li>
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
          <li>Si se va el internet, arriba lo dice: <b>«Tu celular está sin internet»</b> o <b>«Quien dirige se quedó sin señal»</b>. Apenas vuelve, se pone al día solo.</li>
          <li><b>¿Cambiaron de canción y la pantalla sigue en la anterior?</b> Toca la que están cantando (en el aviso de abajo, o en la lista y luego «Es la que están cantando»). Si <b>dos personas</b> eligen la misma, cambia para todos, también para quien dirige.</li>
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
          <li><b>Los acordes entre paréntesis</b> (en violeta) son los de la segunda vuelta, o un adorno que a veces va. Cuando la app sabe en qué vuelta están, apaga los que no tocan.</li>
          <li><b>☰</b> (arriba): la lista de hoy. Arrastra <b>≡</b> para cambiar el orden, el tacho para quitar (se puede deshacer) y «Agregar canción»: tócala para pasar a ella ya, o <b>+</b> para dejarla después.</li>
          <li><b>🎤</b>: la app escucha (micrófono o teclado por cable) y sigue la canción sola, aunque nadie la elija. Si cambian de canción, se saltan una parte o la repiten, los va siguiendo; y cuando no está segura del renglón no marca nada: deja la letra entera a la vista. Si entra una llamada u otra app le quita el micrófono, lo vuelve a abrir sola.</li>
          <li>Si cambian de canción y la app duda, abajo aparece <b>«¿Cambiaron de canción?»</b> con las más probables: cada uno toca la que están cantando y la ve en su celular.</li>
          <li><b>Oído de la voz</b> (23 MB, una sola vez: con wifi se baja solo al entrar a Tocar; con los datos del celular, toca «Bajar ahora» en En vivo; después funciona sin internet): la app entiende la letra que cantan. Así sigue también <b>a capela</b> (solo voces), y con instrumentos distingue estrofas que tienen los mismos acordes. Sin instrumentos se guía solo por la letra; cuando entran la guitarra o el piano, por los dos.</li>
          <li>Para que entienda bien: el celular <b>cerca de quien canta</b> (más cerca de la voz que de la guitarra o del parlante) y cantar claro. Abajo se ve lo último que entendió, entre «comillas».</li>
          <li><b>La nota de arriba</b> (por ejemplo «E»): cambiar el tono. <b>⋯</b>: tamaño, acordes, mandar con la voz («siguiente», «anterior», «baja», «sube», «pausa», «dale»; necesita internet).</li>
        </ul>
      </Part>

      <Part icon="church" title="La misa, eligiendo en el momento">
        <ul>
          <li><b>En vivo → Misa</b> (Tocar{boss ? ', o En vivo para que el grupo te siga' : ''}). Arriba van los momentos: Entrada, Perdón, Aleluya, Ofertorio, Santo… Toca uno y elige su canto ahí mismo: salen primero los de ese momento (los que más usas, arriba), y puedes buscar en todas o ver solo las que están en quechua.</li>
          <li>Abajo a la derecha está siempre <b>el momento que sigue</b>. Si en uno no van a cantar, se pasa de largo.</li>
          <li>¿Mejor otra? Toca de nuevo el momento donde estás y cámbiala. <b>+</b> agrega otro canto al mismo momento (por ejemplo, dos en la Comunión).</li>
          <li>Mientras eliges, el grupo sigue viendo el canto anterior. Con el <b>🎤</b> prendido, la app reconoce lo que empiezan a cantar y lo pone en su momento.</li>
          <li>El Gloria y el Aleluya aparecen apagados los días que no van (Adviento, Cuaresma); igual los puedes tocar si hacen falta.</li>
        </ul>
      </Part>

      <Part icon="guitar" title="Practicar">
        <ul>
          <li>Elige quién practica (cada uno con su instrumento, sus números del 1 al 7 si los usa, y su avance).</li>
          <li><b>Ver</b>: a tu ritmo, con el dibujo de cada acorde. <b>Esperar</b>: la canción no avanza hasta que suena bien. <b>Seguir</b>: tocas o cantas normal y la app te sigue. <b>Ritmo</b>: con metrónomo; en opciones, «Que me escuche» cuenta cuántos acordes entraron a tiempo.</li>
          <li><b>Con el micrófono</b> no hace falta nada más. <b>Piano</b>: te dice qué tecla falta (brilla) o cuál sobra. <b>Bajo</b>: qué nota tocaste y en qué cuerda y traste está la que va. <b>Voz</b>: si estás alto o bajo, y cuánto falta. El piano o teclado también puede ir por cable.</li>
          <li><b>Bajo</b>: elige qué tocar (solo la raíz, raíz y quinta, octavas o caminando). <b>Voz</b>: la app da el acorde y tu nota (la de abajo, una segunda voz, la tercera o la quinta) y te escucha; y para aprender la letra la va tapando: en «Seguir», cada renglón se destapa cuando ya lo cantaste.</li>
          <li><b>Ejercicios y piezas</b>: calentar la voz, medir tu rango, repetir melodías, escalas y caminatas de bajo, acordes, y piezas con notas que caen (también con el micrófono).</li>
          <li><b>Afinador</b> (el blanco, arriba): guitarra, bajo, charango, ukelele y voz. Reconoce sola la cuerda.</li>
          <li>Para que te oiga bien: el celular cerca del instrumento o de tu boca, y sin música de fondo. Para que la app suene mientras tocas, usa audífonos.</li>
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
            <li><b>En vivo</b>: elige Misa, Reunión o un repertorio y toca <b>«En vivo»</b> (o el botón de la antena en Tocar). El enlace y el QR son siempre los mismos; en Ajustes puedes poner tu sala como «sala del grupo» para que les aparezca sola.</li>
            <li><b>Para terminar</b>: el botón <b>Terminar</b> de la franja roja. Esa franja se ve en toda la app mientras estás en vivo: si sales a otra pantalla o se te cierra la app, desde ahí vuelves o terminas.</li>
            <li><b>¿Datos o wifi?</b> Da igual: solo hace falta internet, y cada uno puede usar el suyo. A ti te reconoce por este celular (el que tiene tu clave), no por la red.</li>
            <li><b>Poner acordes</b>: en Crear, abre la canción y toca una sílaba. Abajo eliges lo de la <b>1.ª vuelta</b> (sin paréntesis) y lo de la <b>2.ª</b> (entre paréntesis); caben varios en cada lugar. Con <b>⋯</b> cambias la letra de un renglón, o le traes a una estrofa los acordes de otra.</li>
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
