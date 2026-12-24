# Cancionero «Fuego de Pentecostés» — versión 8.2 (24 dic 2026)

Leer esto primero en cada chat nuevo sobre el cancionero. Con Ram (en el grupo, **Paolo**) se habla en español
sencillo, sin palabras técnicas; quiere las cosas completas y probadas, no descripciones. Cuida sus créditos.

## Dónde está todo (ya no hace falta que suba zips)

- Repositorio `RamPaolo/cancionero` (GitHub Pages). Rama **main** = el sitio publicado (lo que hace `node tools/build.mjs`
  en `dist/`). Rama **codigo** = este proyecto (fuentes, pruebas, herramientas). En un chat nuevo: clonar la rama
  `codigo`, `npm install`, cambiar, probar, `node tools/build.mjs` y `bash tools/publicar.sh "mensaje"` (trae lo que él haya cambiado
  desde la app, copia `dist/` a `main`, sube y espera a verlo en vivo; necesita `main` clonada en `../cancionero`). Ram pidió
  trabajar así, directo en GitHub (17 dic).
- Sus archivos de diseño están en su PC: `Downloads\Cancionero App` (modelo dibujado, Jesús de Canva sin marca, fotos).

## Qué es

App web instalable (PWA) para el grupo de oración de la Renovación Carismática Católica de Cusco (sábados 6 p. m.).
Ministerio de música: Paolo (guitarra y voz, dirige), su mamá (bombo), Diego (piano con números 1-7, Do = 1; viene poco
ahora) y una niña pequeña. Sirve para practicar y memorizar (la meta es soltar la app), tocar y que todos sigan la letra
en vivo, y armar misas y repertorios. Cuatro entornos: **Cantar**, **Practicar**, **En vivo**, **Crear y organizar**.

## El pedido del 24 dic y cómo quedó (v8)

- **Acordes entre paréntesis = la segunda vuelta** (o un adorno que a veces va). Así los escribió en su PDF: «E (A)» en una sílaba, «(A B7) (A)»
  sobre el «(x2)» = una salida para cada vuelta. En el texto: `[E (A)]`, `[(A B7) (A)]`; `#` solo cierra una parte (la rayita de puntos).
  `song.js`: `lugares` (qué hay en cada lugar), `deVuelta(l, v, n)` (qué se toca en la vuelta v de n), `enOrden(model)` (los renglones como se
  cantan, con sus vueltas). Lo usan la hoja, los pasos de práctica y el seguidor. En la pantalla: los de paréntesis en violeta (`.c1`, como él los
  pintó en la 47) y, en el renglón que suena, apagados los de la otra vuelta.
- `tools/pdf/detalles.py` (24 dic) trajo de su PDF 64 lugares con varios acordes, 54 espacios entre estrofas y 15 cierres de coro; de paso se
  arregló el orden de unas 12 canciones cuyo coro se tragaba la estrofa siguiente. No cambió letra ni acordes (comprobado).
- **Hoja de letras** (`Paper.jsx`, `layoutPaper`): UN tamaño de letra por canción (el mayor con el que entra su renglón más largo; ninguno se
  parte), todos centrados en el mismo eje (`PP.EJE`), y el alto que sobra se reparte entre renglones y estrofas (`PP.LH`, `PP.GAP`). Sin la barra
  celeste de la izquierda: `tools/art/hoja/sinbarra.py` limpió SOLO los restos en la cinta y en el recuadro «Sgte canción» (copió en espejo su
  otra esquina). Amarillo más pastel. Rayitas de puntos suaves solo en CORO, SECCIÓN, PRECORO y PUENTE (`b.guia`).
- **En vivo** (`room.js`, `state/sesion.js`, `ui/VivoStrip.jsx`): la franja roja con **Terminar** se ve en toda la app mientras dirige; el en vivo
  queda anotado en el celular (`fdp3.enVivo`) y se puede volver o terminar aunque se cierre la app (a las 3 h se cierra solo). El «Sin señal…
  dirige Ram Paolo» que vio él era un en vivo suyo que quedó abierto: ahora un en vivo viejo se reconoce por la hora (`senal`: busca, vivo, mudo,
  red, fin) y en su sala él ve lo mismo que el grupo (`eco`) sin cortarla. emqx dejó de guardar los mensajes: quien llega los pide (`hi` con `p:1`) y
  quien dirige se los manda; hay un tercer servidor (shiftr.io, por el puerto 443). Late cada 15 s. Tema `mando`: si dirige desde otro equipo, el
  de antes se suelta.
- **Dos del grupo eligen la misma canción → cambia para todos** (tema `voto`; con «Deshacer»). Con uno solo, el oído la toma como pista (`votan`).
- **La misa eligiendo en el momento** (`/tocar/misa`, `/vivo/dirigir/misa`; `state/misa.js`, `screens/tocar/Misa.jsx`): tira de momentos, los cantos de
  cada uno (los que más usa, primero), quechua, todas; el oído usa los de este momento y el que sigue como pista (`ponLista(ids, sig)`) y pone lo que
  reconoce en su momento. `liturgy.js`: `misaDe`/`misaDeAhora` (fiestas del Perú, sábado en la tarde, 24 dic en la noche).
- **Repertorios**: se guardan solos; ordenar arrastrando ≡ (`ui/Ordenable.jsx`), quitar con «Deshacer», varios cantos por momento; también desde la lista
  de Tocar. (Había un error: después de guardar uno nuevo, cada guardado creaba otro y «Borrar» no borraba: por eso tiene dos «Reunión de oración» del 19.)
- **Editor de acordes** (`ui/EditorLetra.jsx`, `lib/editar.js`, `lib/silabas.js`): se toca la sílaba; abajo, lo de la 1.ª vuelta y lo de la 2.ª ( ), varios en
  cada una; correrlos, cambiar la letra sin perderlos, traer los de otra estrofa, deshacer. Al pegar de internet, «E (A)» queda en un solo lugar.
- Pruebas nuevas: `test/e2e_dirigir.py`, `test/e2e_editor.py`; `hoja_todas.py` comprueba que haya un solo tamaño de letra.

### Practicar con el micrófono (v8.1): bajo, voz y piano
- `screens/practicar/Cancion.jsx` (Ver, Esperar, Seguir, Ritmo), `Ejercicio.jsx` + `Secuencia.jsx`, `Afinador.jsx`; los motores, sin pantalla, en `engine/`:
  - **`tono.js`**: qué nota suena, UNA a la vez (`Tono`, método NSDF; `Notas`: de mediciones a notas con su comienzo). Reconoce el Mi grave del bajo aunque el celular
    no deje pasar esa frecuencia (le bastan los armónicos). Error ~0,3 centésimas; 28 de 28 notas de bajo grabado, a unos 0,13 s. `listenTono` (audio.js) lo corre cada 16 ms.
  - **`linea.js`**: qué toca el bajo en cada acorde (una por acorde, 1 y 5, octava, caminando) con su cuerda y traste, moviendo poco la mano; y la voz de apoyo.
  - **`ejercicios.js`**: patrones; los de voz se acomodan al rango (`vozLo`, `vozHi`, `vozCentro` en ajustes).
  - **`metronomo.js`**: los golpes van en el reloj del SONIDO. Con `setTimeout` el pulso se atrasaba y se iba sumando.
- **Piano por micrófono**: lo que estaba en la app anterior, ya completo: el oído de acordes recibe las teclas exactas que se ven (`hearer.target(pcs, allow, reg, now, keys)`), dice qué
  falta (la tecla brilla), qué sobra, y usa la afinación guardada en Equipo. Un límite físico: si el bajo suena fuerte, sus armónicos tapan a veces la tercera o la quinta que falte.
  También en «Notas que caen». Mientras el micrófono escucha, la app no suena (solo un clic sin tono), salvo «Uso audífonos».
- **Seguir** usa el mismo oído del en vivo (`Oido`, `otras: false`); el bajo solo, por el orden de sus notas. Se borró `tracker.js`. Con la voz, la letra se puede tapar (`tapa`,
  `abiertas` en SongSheet) y cada renglón se destapa cuando ya se cantó.
- **El oído de la voz con datos**: solo se bajaba solo con wifi, y Paolo casi siempre anda con datos. Ahora `OidoAviso` (En vivo) lo ofrece con un botón, también cuando hay uno mejor.
- No se hizo «enseñar la melodía cantándola»: probado con sus grabaciones a capela, la nota se le va corriendo y salía una melodía equivocada. Si se hace, que se enseñe tocándola en el piano.
- Pruebas: `test/e2e_practica.py` (con muestras grabadas: `JUEGOS=bajo_dedos,fluid_piano,fluid_guitar_steel python3 test/bajar_muestras.py`), `test/oido/e2e_seguir.py` (sus grabaciones).

### Darse cuenta antes de que cambiaron de canción (v8.1.1)
- Los cantos del momento de la misa (y los del que sigue) pesan 30 veces más en la búsqueda (`DOPT.viene`), y para pasar a uno de ellos basta 60 % de seguridad (`seguroSig`); para
  las demás, 85 % (antes 95). Entre canto y canto (`descanso` en oyente.js: nadie canta hace rato, paró la música o alguien habla) la app espera que venga otra (`pausa`).
- Medido: misas simuladas con eco, 13 s → 5-6 s en cambiar y la canción correcta del 66 al 80 %; reuniones, 6,5 → 5,1 s; sus grabaciones, igual de bien (2,1 s) y sin cambios falsos;
  gente hablando, 0 cambios. `test/oido/e2e_misa.py` corre una misa simulada en la app, sin tocar nada.
- En la misa, a una canción que NO es de ese momento se le pide 95 % (`seguroNo`): evita saltos a alabanzas que se parecen en un «aleluya».
- **Oído v9 (v8.2)**: entrenado con eco de iglesia y la asamblea detrás. Su voz en una iglesia simulada: canción correcta 71 → 87 %, renglón 48 → 64 % (72 % si él elige la canción).
  Con voces que nunca oyó, igual que antes. Tabla y límites en `tools/oido/estudio/LEEME.md`. Las piezas que no cambian no se bajan otra vez. En `main/oido/` queda la v8 para quien no actualizó.
- **La 8.1 salió con un error**: faltaba un nombre (`cantosDe`) y la misa con el micrófono prendido dejaba de escuchar. Desde entonces `npm test` y `tools/publicar.sh` pasan
  antes por ESLint (`npm run revisa`): nombres sin definir o sin usar.

## El pedido del 19 dic (tarde) y cómo quedó (v7.1)

En vivo no siempre cantan en el orden planeado: se saltan o repiten partes, cambian de canción, alguien empieza otra. Pidió que la gente vea
**la canción en general** cuando la app no sabe el renglón exacto, como respaldo implícito (sin botón), y que no salte sin ton ni son. Mandó dos
grabaciones con bombo y pandereta: «Valiente» (21:12) y «No hay Dios» → «Somos soldados» (21:14). En las dos **el oído de la voz no estaba
descargado** (solo acordes): por eso no cambiaba. Con la voz instalada dijo que va bien, pero que al cambiar de canción tardaba ~7 s.

- **`src/engine/oyente.js`** (decide QUÉ SE MUESTRA; lo usan el hilo del oído y el teclado por cable). Dos seguidores: S sigue la canción de
  ahora; D escucha con todas a la vez. La canción la decide D (antes S podía irse a una de la lista solo porque era la menos mala). Cambia sola
  si D está segura (95 %) 0,3 a 0,5 s seguidos (menos si es clarísimo), esté o no en la lista. Frenos: un renglón que también está en la canción
  de ahora no prueba nada (`parecido`: «Lo siento en mis manos…» está en la 4 y la 16); recién cambió, pide más; si la eligió quien dirige a
  mano, no vuelve sola a la anterior en 12 s; **si hablan o rezan no cambia nunca** (sonidos por segundo de voz: cantando 3-7, hablando 9-17);
  solo con acordes, únicamente a una de la lista.
- **Cuatro niveles** (`r.nivel`): 3 marca el renglón y lo sigue; 2 marca la parte; 1 no marca nada (letra entera, quieta); 0 duda de la canción: no
  salta y ofrece las más probables (`r.cand`). La seguridad (`cr`, `cp`, `cs`) está calibrada con sus grabaciones: cuando dice 0,9 acierta 9 de 10
  (`tools/oido/estudio/calib.mjs`).
- **`src/ui/vista.js` + `useVista.js`**: la pantalla se mueve lo menos posible. Si la letra entra entera, se acomoda una vez y no se mueve (55 de 66
  canciones en la hoja de los que cantan, 40 de 66 en Tocar); si es larga, sigue el renglón, o la parte, o la zona más probable.
- **Quien sigue** (`Follow.jsx`): ya no se destiñe lo «ya cantado»; «¿Cambiaron de canción? Toca la que están cantando» cuando la app duda (cada
  uno la ve en su celular hasta que cambie la del grupo); también desde «Canciones de hoy». Si mueve la pantalla, vuelve sola a los 15 s.
  Por la sala viajan `niv`, `pt` (parte), `z` (renglones probables) y `cand` (los celulares con la v7 siguen entendiendo `block`/`line`).
- Sin escuchar (quien dirige baja la pantalla a mano), al grupo se le muestra el pedazo que él mira, sin marcar.
- **El oído de la voz se baja solo con wifi** al entrar a Tocar (`bajarSolo`), y si termina con la canción empezada se suma sin cortar (`convoz`).
  «Guardar lo que oyó» ahora anota si la voz estaba descargada y el nivel.
- **Medido** (sus grabaciones cortadas y pegadas en otro orden, 57 min con 59 cambios; tools/oido/estudio/mezclas.py + vivo.mjs): a una canción fuera de
  la lista, mediana 9,5 → 3 s; canción correcta en pantalla 80 → 92 %. Rezos y avisos hablados (con y sin guitarra): 21 cambios falsos → 0. En la app
  de verdad, dos celulares (`test/oido/e2e_envivo.py`): «No hay Dios» → «Somos soldados» en 4,6 s (antes 10,6) y «Valiente» con otra puesta en 4 s
  (antes nunca); el renglón cantado a la vista 94-95 % del tiempo, sin que la pantalla se mueva.
- **v7.2 (noche)**: **oído v8** = el mismo modelo, 80 min más de entrenamiento con sus dos grabaciones nuevas (bombo y pandereta) y varias voces
  juntas cantando el mismo renglón (`tren/mezcla.py: coro`). Medido sin trampa (dejando afuera la grabación de «Somos soldados»): error de sonidos
  52 → 38 %; con todas, en las mezclas: cambio de canción mediana 2,5 s, 80 % en 3,5 s (con el oído v7 y el mismo programa, 2,7 y 4,9); canción
  correcta 94,5 % del tiempo; rezos: 0 cambios falsos, también hablando lento. `descarga.js`: `VER` (la de ahora) y `ANTES` (las que siguen sirviendo):
  el celular sigue con la vieja, baja la nueva callado con wifi y la usa la próxima vez (`test/oido/e2e_cambio_oido.py`). En `main` se deja `oido/v7/`
  mientras haya celulares con la 7.1.
- **Actualizar**: si la versión nueva ya quedó bajada, se pone sola al abrir la app (así los que siguen tienen siempre la última); el aviso no sale en
  medio de un en vivo (`update.js`, `app.jsx`; `SOLA=1 test/e2e_actualizar.py`).
- **Lo que se ve** (posición real de cada renglón, partes y canciones en cualquier orden): el renglón que cantan está a la vista 96-98 % del tiempo
  (v7: 87-89 %) y la pantalla se mueve un tercio (`pantalla.mjs`).
- **Dos horas seguidas** (`largo.mjs`): no se pone lento (2 ms por cuadro de 40) ni junta memoria; 3 cambios falsos, los tres por entrar a la 16
  («Mi Dios está vivo») desde «Lo siento en mis manos», que también es letra de la 4.
- **Mala señal** (`mqtt.js`, `room.js`, `test/e2e_senal.py`): antes, con la conexión «pegada» (abierta pero muda: wifi flojo, cambio a datos) el grupo
  se quedaba en la canción anterior sin enterarse (más de 60 s en la prueba, hasta que el sistema cortara). Ahora pregunta cada 10 s si sigue viva,
  y al volver el internet o al mirar el celular; abre otra y quien dirige reenvía lo último: se ponen al día en 16 s como mucho (3 s si miran el
  celular). Quien sigue ve «Sin señal: puede estar atrasado»; quien dirige, un aviso.
- **Micrófono perdido** (`Oido.vigila`, `test/oido/e2e_mic.py`): si una llamada u otra app se lo quita, lo dice y lo vuelve a abrir solo, sin perder la
  canción. Si sale de Tocar sin terminar «Guardar lo que oyó», se descarga igual (antes se perdía); si el micrófono se reabrió, va en sonido-2, -3…
- **Lo que le cuesta**: partes donde el modelo no entiende la voz y letra distinta a la hoja: en
  «No hay Dios» él canta «y esas almas se salvarán» y la hoja dice «y esos montes se moverán»; en «Mi Dios está vivo», «las manos / los pies».

## El pedido del 19 dic y cómo quedó (v7)

Paolo mandó 6 grabaciones hechas con «Guardar lo que oyó» (4 con guitarra y voz, 2 a capela; están en su PC,
`Downloads\Cancionero App`, y NO se suben al repositorio, que es público). Toca **parado, con el celular en un trípode
prensado al cajón, pegado a la guitarra**: ahí tiene que estar (es como lee cómodo). Por eso la voz llega ~14 dB más
baja que la guitarra. Casi siempre canta con guitarra. Pidió: que siga bien lo que canta (saltaba de una estrofa a
otra), que el oído de la voz se descargue («failed to fetch»), no partir los renglones que él armó en su PDF, y ver siempre
el número de la canción en el cancionero impreso.

**Renglones** (`src/ui/Paper.jsx`, `src/ui/SongSheet.jsx` → `fitRows`): un renglón del PDF = un renglón en pantalla, **nunca se
parte** (salvo letra muy agrandada a mano, por debajo de la mitad del tamaño). El tamaño sale del renglón más largo de la
canción, y los que no entran se achican de a uno. Al lado de Jesús solo van los que caben casi a tamaño completo.
Prueba: `python3 test/hoja_todas.py` (`VER=1` dice qué renglón se partió).

**Números** (`src/state/store.js`: `songNum`, `numTitle`, `songRef`): en popurrís, repertorios, listas, Tocar y lo que se comparte va el
número del cancionero impreso («15. Viva la fe…»), nunca 1, 2, 3 por orden.

**Descarga** (`src/oido/descarga.js`): 23 MB en piezas de 2 MB; cada una se guarda apenas llega, se reintenta, se comprueba, y si la
página falla se pide a la copia de GitHub. Si se corta o cierran la app, sigue desde donde quedó («Seguir descargando (faltan …)»).
Prueba con conexión mala: `python3 test/oido/e2e_descarga.py`.

**El oído nuevo** (reemplaza a Vosk y a los dos seguidores anteriores; desde la 8.1 también en Practicar › Seguir):
- `src/oido/worker.js` (→ `oido-hilo.js`, un hilo aparte): recibe el sonido; cada 40 ms las 12 notas → parecido con cada acorde
  (`src/engine/acordes.js`); cada 320 ms el modelo propio dice qué **sonidos de la letra** se cantan y si alguien canta
  (ONNX Runtime; ~60 ms de cálculo por trozo). `src/oido/oido.js` lo maneja desde la pantalla; `rasgos.js` prepara el sonido.
- **El modelo** (desde la 7.2, v8) es nuestro: partió de uno público de castellano (Bookbot, Apache 2.0) y se entrenó para oír la voz DEBAJO de
  la guitarra, con habla peruana, voces sintéticas cantando el cancionero y las grabaciones de Paolo. Todo en
  `tools/oido/estudio/` (leer su LEEME) y los pesos en la rama `oido-modelo`.
- `src/engine/seguidor.js`: **una sola cuenta** con todas las pistas (orden de los renglones, cuánto dura cada uno, acordes, letra, si hay
  voz). Cada canción es una fila de casilleros (un sonido cada uno); cada 40 ms se calcula qué tan probable es cada casillero. Por
  eso no salta: para ir a otra parte tiene que oírla clara. Las intros y puentes se pueden saltar; los renglones iguales cuentan
  juntos y se elige por el orden; un acorde distinto al de la hoja resta poco; que no se oiga la voz casi no dice nada.
- Aprende cuánto dura cada renglón cuando la cantan (`src/oido/ritmo.js`, en ese celular) y la próxima vez va mejor.
- Al tocar «Escuchar» parte del renglón que se ve en la pantalla. Mantener presionado un renglón = «aquí estamos».
- Se ve «Siguiendo la letra y los acordes» o «Siguiendo los acordes», la seguridad y entre «comillas» los sonidos que va oyendo.
- **Resultados** (renglón exacto / ese o el de al lado, en la app de verdad con su grabación entrando por el micrófono): «Mi Dios está
  vivo» 92/99, «Viva la fe» 96/100, «Viva la fe» empezando por la mitad 73/89, «No hay Dios tan grande» 98/100; a capela 98/100 y 94/99.
  La v6 en su celular: 0, 21, 4 y 38 % exacto. Medido sin trampa (un modelo que nunca oyó esas grabaciones): 90/99, 96/100 y 97/100.
  Sin descargar el oído (solo acordes): ~90/100 si empiezan por el comienzo; a capela o por la mitad no sirve.
  Otras 12 canciones simuladas: en orden 98/99; con acordes equivocados 96/99; con intro, repeticiones y vueltas al coro 82/87. Si la
  letra no es la de la hoja (1 palabra de cada 5 cambiada): 86/97. Otra canción fuera de la lista: se da cuenta en ~5 s, sin avisos falsos.
  En otro tono que la hoja (cejilla): se da cuenta en 7–15 s y sigue igual (`seguidor.js: tonos, afina`); la hoja no cambia.
- **Para probar cambios del oído**: `cd tools/oido/estudio` y `node tuneT.mjs`, `tuneL.mjs`, `evalC.mjs`, `evalD.mjs`, `evalT.mjs` (no mirar un solo número:
  lo que mejora los saltos de verdad suele empeorar cuando la letra no es la de la hoja).

## El pedido del 17 dic (noche) y cómo quedó (v6)

**Hoja de letras** (`src/ui/Paper.jsx`, `paper-shapes.js`, `paper.css`). Paolo NO quería la letra deslizándose dentro
del marco (v5): ahora la **página entera se desliza** (como los logros de Plantas vs. Zombies): banda arriba, la letra,
y al final Jesús con el Cordero y «Sgte canción». Mientras se baja solo se ven la línea del borde izquierdo y la tira
de nubes y música a la derecha (la enredadera y la tira se repiten). Canción corta: entra en una pantalla con Jesús abajo.
- Letra como en su PDF: **Balsamiq Sans** (títulos y etiquetas en negrita, color vino); «(x2)» pegado a la última palabra.
- La letra rodea la tira y la cabeza de Jesús (`shape-outside` con los perfiles medidos de su dibujo,
  `tools/art/hoja/perfiles.py`). Acordes en la hoja: renglón más alto, que no se enciman (`fixCollisions`).
- El oído de la voz de la v6 (Vosk, 40 MB) se quitó en la v7: no se descargaba y con la guitarra encima no entendía.

## El pedido del 17 dic (tarde) y cómo quedó (v5)

- **Hoja de letras = tarjeta del alto de la pantalla** (`src/ui/Paper.jsx`, `paper.css`): banda arriba y Jesús con
  «Sgte canción» abajo siempre a la vista; si la letra es larga **se desliza dentro del marco** (`.pp-scroll`, con
  fundido arriba/abajo); si es corta queda centrada un poco arriba. Ancho máx. 560 px; en pantallas bajas se angosta
  (alto ≥ 1,6 × ancho). La letra toma **el tamaño más grande que entra a lo ancho** (renglón del percentil 86 medido
  con un div invisible, 17-30 px, `--fit-px` × tamaño del usuario `lyricScale`); si falta ≤ 20 % para que entre
  entera, se achica para no deslizar (si igual no entra, vuelve). Lo que va entre paréntesis (eco, «(x2)») no se
  parte (inline-block, con su coma). Créditos pequeños al final de la letra. En Cantar, ‹ 1/4 › va en el hueco al
  lado de la cabeza de Jesús (`slot`) y se pasa de canción deslizando de costado; en «Seguir en vivo», ahí va «Sigue:
  …» / «Volver a lo que se canta», y la letra sigue el renglón dentro de la hoja.
- **Tira del marco derecho** (dibujo de Paolo «patrón de la tira», `Gemini_Generated_Image_aad02cefb3609cef.jpeg` en
  su carpeta): `tools/art/hoja/tira.py` → `enredadera.webp` (la del dibujo + tramo de unión: la tira empieza corrida
  53 px a la izquierda para seguir las dos líneas de la enredadera y vuelve a su sitio en 330 renglones; aguada que
  se funde) y `tira.webp` (un período en bucle: unión renglón 108 ↔ 2410 del patrón, corrimiento −5 px en los últimos
  260 renglones y fundido de 10). Va detrás de Jesús hasta la línea de abajo del marco (`.pp-right`).
- **Cinta** (`tools/art/hoja/cinta.py`): se completó el borde de abajo de la cinta blanca (antes se cortaba en seco
  arriba a la izquierda), volvió su sombreado celeste del dibujo y se quitaron dos puntitas de la «S» de ejemplo.
  La imagen es más alta (188 px) y se monta sobre el cuerpo (margin-bottom −55u).
- **Arriba a la derecha** solo el nombre corto del grupo (`book.tag`, «RCC Amén - Cusco», editable en Ajustes);
  a la izquierda siempre el popurrí. Letrero, «Autor» y etiquetas: la letra se achica hasta que entra (`fitInBox`).
- **Fondo crema** casi blanco: `--bg #fbf7ee`, tarjetas `#fffefb` (tokens.css, manifest, theme-color).
- **Encargado y lectores** (`src/state/admin.js`, `store.js`): el equipo con la clave de GitHub comprobada
  (`fdp3.admin`, `verifyToken`: lee el repo y crea un blob suelto) es el **encargado** (`isAdmin`). Los demás no
  editan: Crear → «Repertorios y propuestas», editor en modo propuesta, sin «Acordes en el tiempo», sin dirigir en
  vivo, sin componer; ven siempre el cancionero oficial (sus `userSongs` se ignoran). Activar: Ajustes → «¿Eres
  Paolo?» → `#/encargado` (enlace a GitHub con la clave ya armada: `settings/personal-access-tokens/new?…&contents=write`;
  falta marcar el repo). Reusa la clave guardada de la v4 (`fdp3.gh`) o la v2 (`ghpub.v1`) si existe.
- **Publicar solo = copia en la nube**: 1 min después de cada cambio del encargado se sube `cancionero.json`
  (`buildBook`: canciones + `sets` (repertorios con «Que el grupo lo vea») + `gone` + `decisions` + `admin.pub` +
  datos del grupo, `version`, `pubBy`). Si en GitHub hay una versión más nueva de otro equipo, se trae primero.
  Lo publicado pasa a ser la base y se vacían los «cambios en este equipo». Estado: `CloudStatus` («Todo guardado
  en la nube…»). En las pruebas `publishDelay`.
- **Copia privada** (opcional, clave que elige Paolo, PBKDF2 250k + AES-GCM): `respaldo/encargado.json` en el mismo
  repo: favoritas, quién practica/avance, ajustes, `leaderKey` (misma sala en vivo), `buzon`, lista del grupo,
  propuestas y repertorios privados. Al activar el encargado en otro equipo se ofrece recuperarla.
- **Buzón** (`src/sync/buzon.js`): cada celular (no encargado) avisa al abrir (cada 12 h o si algo cambió) que
  tiene la app (nombre que puso en la tarjeta «¿Cómo te llamas?», rol, instalada o navegador, sistema, versión) y
  deja sus propuestas pendientes: mensajes **retenidos** en los servidores MQTT públicos de «En vivo», **cifrados**
  para el encargado (ECDH P-256 efímera + AES-GCM con `book.admin.pub`), temas `fdp3/g/<gid>/m|p/<equipo>`.
  El encargado se conecta al abrir la app y en `#/grupo`: lista «Quiénes tienen la app» y propuestas
  (`#/grupo/propuesta/<id>`: lo que cambió renglón por renglón, cómo queda, Aprobar / Aprobar y retocar / No por
  ahora con mensaje). Las respuestas van en `book.decisions`; el celular que propuso las ve en «Mis propuestas»
  y un aviso en el inicio. Canción nueva aprobada lleva `by` («Agregada por …»).
- **Guía** `#/ayuda` («¿Cómo se usa?», botón ? en el inicio y en Ajustes).
- De la v2 **no se pasó** (a propósito): voz sin internet y PDF/videos en la biblioteca (hay pedal, botones,
  deslizar y la voz con internet; los videos de YouTube ya van en cada canción). Siguen en `anterior/`.
- Pruebas nuevas: `test/e2e_grupo.py` (GitHub simulado + MQTT local: activar, publicar, repertorio, propuesta
  cifrada, aprobar, respuesta, copia privada y celular nuevo), `ADMIN=1 python3 test/e2e_rutas.py`.

## El pedido del 17 dic (mañana) y cómo quedó (v4)

- **Diseño general**: neutro y sobrio, sin rosado (en la v5 el fondo pasó a crema #fbf7ee), compacto (letra de la
  interfaz del sistema, 15 px; botones de 38 px). Un color por entorno sacado de su dibujo: Cantar rojo, Practicar
  celeste/azul, En vivo naranja, Crear verde. Probado a 320-360 px de ancho con la letra al 130 % (su Poco X7 Pro tiene
  la letra del sistema al 125-150 %): `test/e2e_rutas.py`. No se usa `<meta name="text-scale">` (agrandaría todo).
- **Hoja de letras para todos** = su dibujo «Modelo de diseño cancionero solo letra para todos» TAL CUAL (pidió no
  redibujar nada): `src/ui/Paper.jsx` + `src/styles/paper.css`, piezas en `src/public/imagenes/hoja/` (banda roja sin
  letras, cinta con «Autor» y «Nota» vacías, enredadera de notas, franja del marco, y abajo Jesús con el cordero apoyado
  en el marco + «Sgte canción» + letrero). Se sacaron del dibujo con `tools/art/hoja/` (ver su LEEME; solo se borró el texto con
  relleno de su propia textura y se volvió transparente el papel). Medidas en unidades del dibujo (1568 = 100cqw).
  Textos con letra real: título Fredoka 600 blanco con borde negro, letra Nunito 600, partes en granate. Si no hay
  canción siguiente, el letrero dice «Cancionero: Fuego de Pentecostés». Créditos e invitación debajo.
  Se usa en Cantar (`CantarSong`), al seguir en vivo (`Follow`, solo letra) y en listas compartidas (`#/lista/...`).
- **Jesús de Canva sin marca** (el que él consiguió): `imagenes/jesus-cordero.webp`, pequeño, en el inicio y créditos.
- **Tocar** (`src/screens/Tocar.jsx`, rutas `#/tocar/<repertorio|libre|c-<canción>>` y `#/vivo/dirigir/<id>` que además
  comparte): letra con acordes compacta; **baja sola** (velocidad − / + guardada por canción), o **con los acordes en el
  tiempo** si la canción los tiene, o **escuchando** (micrófono / cable); pasar de canción con botones, deslizando,
  pedal o teclado (Re Pág / flechas / espacio: baja, y al final pasa a la siguiente), tocar abajo/arriba de la pantalla
  baja/sube, mantener presionado un renglón = «aquí estamos»; **voz** (Chrome, con internet): «siguiente», «anterior»,
  «baja», «sube», «pausa», «dale», «otra vez» (`src/engine/voice.js`); **Compartir en vivo** (botón de antena): todos
  siguen la canción y el renglón; sin escuchar, el renglón sale de lo que se ve en la pantalla de quien dirige.
  Reemplaza la consola anterior de «Dirigir».
- **Compartir**: lista de un repertorio por enlace (`#/lista/<nombre>/<ids>`), una canción, o todo el cancionero (botón en
  Cantar). La sala en vivo: enlace fijo o QR.
- **Lo que faltaba de la v2**, ahora dentro de la v4: «Acordes en el tiempo» (`src/screens/Tiempo.jsx`, `#/crear/tiempo/<id>`:
  YouTube, audio del ensayo (archivo o grabado; queda en este equipo, IndexedDB) o solo el reloj; marcar con «¡Cambia!»,
  corregir uno solo con − / + / «Aquí», marcar desde un acorde; se guarda en `song.timing` = {T segundos por paso de
  `practiceSteps`, src, n, sig}); se usa en Tocar y en Practicar › Al ritmo «Con la grabación». «Guardar lo que oyó»
  (`src/engine/recorder.js`: .zip con el sonido y el registro de lo que entendió). **Ejercicios y piezas** en Practicar
  (`src/state/library.js` + motor `src/engine/prac-core.js` de la v2: 6 ejercicios de acordes, 11 piezas de notas, agregar
  MIDI/MusicXML/.mxl; `src/screens/Notas.jsx` = notas que caen, Esperar o A tiempo, manos, números). **Quién practica**
  (perfiles en este equipo con su instrumento, notación y parte; avance por persona; fichas en Ajustes).
  No pasó: propuestas de cambios con aprobación entre celulares, voz sin internet («Enseñar mi voz»), PDF y videos en la
  biblioteca, juegos de notas. Siguen en `anterior/` (la v2 tal cual) por si acaso.
- **Reconocimiento** (`src/engine/tracker.js`): la pantalla ya no tiembla: avanza al acorde siguiente apenas se oye, pero
  volver atrás, saltar o cambiar de parte fuera de orden necesita seguridad y un rato sostenido (se mide cuánto lleva lo
  más probable adelante/atrás/en otra parte); dentro de un acorde largo el renglón avanza por tiempo (sin adelantarse);
  tempo con la mediana de los últimos acordes; tras una pausa las demás canciones vuelven a su comienzo (reconoce la
  canción nueva más rápido). Simulación (`npm run sim`, con «adelanta / atrasa / retrocede»): misa en orden parte
  85 → 92 %, renglón 73 → 88 %, retrocesos 7,8 → 1,4 por minuto; reconoce la siguiente en 2-4 s (antes 3-6 s).
  Audio real de piano por el micrófono del navegador (`test/e2e_mic.py`): canción 76 → 79-82 %, parte 70 → 74-78 %.
  Falta: probarlo un sábado de verdad; si falla, pedirle «Guardar lo que oyó» y sumar ese audio a las pruebas.

## Archivos

```
src/main.jsx, app.jsx (rutas)  ·  sw.js (sin internet, «Hay una versión nueva»)  ·  index.html
src/screens/ Home, Cantar (+SharedList), Follow, Practicar (+WhoBar, PiecesList), Notas, Vivo, Tocar, Crear, Editor,
             Setlists, tocar/ (Misa, ListaHoy), practicar/ (Cancion, Secuencia, Ejercicio, Afinador), Componer, Tiempo, Ajustes (+fichas), Grupo (encargado, nube, propuestas, lista), Ayuda, shared
src/ui/ VivoStrip (franja), Ordenable (arrastrar), EditorLetra, kit, vista + useVista (qué pedazo se ve), Paper (hoja de Paolo) + paper-shapes, SongSheet, VozCard (descarga del oído, y su aviso), instruments, UnaNota (mástil del bajo, línea de la voz), InstrumentDock,
        PianoRoll, art, QR, icons, router
src/oido/ oido (desde la pantalla), worker (el hilo), rasgos (sonido → lo que ve el modelo), descarga, ritmo (lo aprendido)
src/engine/ oyente (decide qué se muestra), seguidor, acordes, fonemas (letra → sonidos), audio (micrófono), tono + linea + ejercicios + metronomo (una nota
            a la vez: bajo y voz), legacy-core (oído 4 de la v2: acordes de piano y guitarra en Practicar), midi, synth, judge, steps, voice, recorder, prac-core
src/lib/ music, song, voicings, liturgy, util, update, idb, media (YouTube/audio/reloj), zip
src/state/ sesion (el en vivo que dirijo), misa (momentos y lo que más se usa), store (ajustes, cancionero, repertorios, avance por persona, encargado, propuestas), library (ejercicios y
            piezas), admin (GitHub: comprobar clave, publicar solo, copia privada)
src/sync/ mqtt, room (salas firmadas), buzon (avisos y propuestas cifradas para el encargado)   ·   src/styles/ tokens, base, components, screens, song, paper, instruments, print
data/canciones.json  (el cancionero; en el sitio = cancionero.json)  ·  anterior/ (v2)
tools/build.mjs  ·  tools/pdf/ (del PDF al cancionero)  ·  tools/art/ (íconos, og; hoja/: piezas del dibujo, tira.py,
cinta.py, perfiles.py)  ·  tools/oido/ empacar.mjs (modelo + motor → piezas) y estudio/ (cómo se entrenó y cómo se mide)
test/ e2e_dirigir (quien dirige, la misa, votos), e2e_editor, e2e_practica, unit.test.mjs, oido.test.mjs, oyente.test.mjs, vista.test.mjs, tocar_renglones.py, e2e_actualizar.py (de lo publicado a lo nuevo), e2e_live, e2e_midi, e2e_mic, e2e_upgrade (v3 → v4), e2e_tiempo, e2e_grabar,
      e2e_rutas, hoja_todas.py, shots.py, oido/ (e2e_envivo: dirige y sigue, lo que VE la gente; e2e_mano; e2e_real: sus grabaciones como micrófono; e2e_otra; e2e_descarga)
```

Construir: `npm install` → `node tools/build.mjs` (`--dev` sin minificar; si falta `.cache/oido/v7`, trae las piezas del oído de `main`). Probar con Playwright:
`export PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`; capturas `W=360 H=780 python3 test/shots.py '/,/cantar/s05?de=popurri1'`.
Micrófono con audio real: `python3 test/bajar_muestras.py` (a /tmp/muest), `node test/plan_song.mjs s54,s05 60,45`,
`python3 test/render_audio.py /tmp/perf_plan.json /tmp/perf.wav`, `python3 test/e2e_mic.py`.
`test/e2e_upgrade.py` usa la v3 publicada en `/home/claude/v3gh` (sacarla de main antes del cambio, o del zip v3).

## Formato de canciones, en vivo y publicar

Igual que en la v3 (ver la rama `codigo`, historial): `Ale[D]luya`, `[E (A)]` (2.ª vuelta), `# CORO`, `#` (fin de la parte), `> nota`, `! [D] [G]`, `(x2)`; `song.timing`
(acordes en el tiempo), `song.by` (quién la propuso). Sala en vivo por MQTT (hivemq, shiftr, emqx; firmada por quien dirige).
Publicar: solo desde el equipo encargado (v5, publica solo). **Al desplegar una versión nueva en `main`, no pisar el
`cancionero.json` de `main` si es más nuevo que `data/canciones.json` (Paolo publica desde la app): traerlo primero a
`data/canciones.json`.** `respaldo/encargado.json` en `main` es su copia privada cifrada: no borrarla.

## Pendiente / ideas

- Paolo tiene que activar el modo encargado en su celular (clave de GitHub) para editar y para que funcionen el
  buzón y la lista del grupo. Número de WhatsApp en Ajustes. «Cordero de Dios (borrador)» sin letra.
- Probar en su celular y un sábado: hoja de letras, Tocar con pedal o baja sola, En vivo con el grupo, reconocimiento.
- Oído: más grabaciones suyas (otras canciones, un sábado con el grupo, bombo y voces) para seguir entrenando.
- Si quiere: propuestas entre celulares, PDF/videos en la biblioteca.

## Historial

- 24 sep – 18 oct 2026: v2 (`anterior/`). 10-12 dic: v3 (cuatro entornos, PDF de dic, sala firmada, seguidor nuevo).
- 17 dic: v4: diseño neutro y compacto, hoja de letras con su dibujo, Tocar, funciones de la v2 dentro,
  reconocimiento estable; código en la rama `codigo`.
- 17 dic (tarde): v5: hoja a pantalla completa con la letra que se desliza, tira del marco en bucle, cinta completa,
  fondo crema, encargado/lectores, publicar solo, copia privada, buzón de propuestas y lista del grupo, guía.
- 17 dic (noche): v6: hoja que se desliza entera con Jesús al final, letra como en su PDF (Balsamiq Sans, (x2) pegado,
  achicar hasta 85 % o partir parejo); oído de la voz sin internet (a capela) junto con el de acordes.
- 19 dic: v7: renglones sin partir, número del cancionero impreso, oído nuevo (modelo propio adaptado a su voz con la guitarra
  encima, seguidor de una sola cuenta), descarga en piezas.
- 19 dic (tarde): v7.1: respaldo por niveles, cambio de canción en ~3 s, no salta cuando hablan, pantalla quieta, oído que se baja solo.
- 19 dic (noche): v7.2: oído v8 (bombo, pandereta, varias voces), se actualiza solo; la app se pone al día sola al abrirla.
- 24 dic: v8.0: acordes por vuelta, hoja de un solo tamaño, en vivo que no se pierde, misa eligiendo en el momento, editor nuevo.
- 24 dic (tarde): v8.1: practicar bajo, voz y piano con el micrófono, afinador, ejercicios, metrónomo exacto, y el oído de la letra se puede bajar con datos.
- 24 dic (tarde): v8.1.1: arregla la misa con el micrófono; se da cuenta antes de que cambiaron de canción.
- 24 dic (noche): v8.2: oído v9, para iglesias con eco y gente cantando.
