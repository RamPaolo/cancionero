# Cancionero «Fuego de Pentecostés» — versión 6 (17 dic 2026, noche)

Leer esto primero en cada chat nuevo sobre el cancionero. Con Ram (en el grupo, **Paolo**) se habla en español
sencillo, sin palabras técnicas; quiere las cosas completas y probadas, no descripciones. Cuida sus créditos.

## Dónde está todo (ya no hace falta que suba zips)

- Repositorio `RamPaolo/cancionero` (GitHub Pages). Rama **main** = el sitio publicado (lo que hace `node tools/build.mjs`
  en `dist/`). Rama **codigo** = este proyecto (fuentes, pruebas, herramientas). En un chat nuevo: clonar la rama
  `codigo`, `npm install`, cambiar, probar, construir y copiar `dist/` a `main` (sin borrar `canciones.json` de la v2
  ni `anterior/`). Ram pidió trabajar así, directo en GitHub (17 dic).
- Sus archivos de diseño están en su PC: `Downloads\Cancionero App` (modelo dibujado, Jesús de Canva sin marca, fotos).

## Qué es

App web instalable (PWA) para el grupo de oración de la Renovación Carismática Católica de Cusco (sábados 6 p. m.).
Ministerio de música: Paolo (guitarra y voz, dirige), su mamá (bombo), Diego (piano con números 1-7, Do = 1; viene poco
ahora) y una niña pequeña. Sirve para practicar y memorizar (la meta es soltar la app), tocar y que todos sigan la letra
en vivo, y armar misas y repertorios. Cuatro entornos: **Cantar**, **Practicar**, **En vivo**, **Crear y organizar**.

## El pedido del 17 dic (noche) y cómo quedó (v6)

**Hoja de letras** (`src/ui/Paper.jsx`, `paper-shapes.js`, `paper.css`). Paolo NO quería la letra deslizándose dentro
del marco (v5): ahora la **página entera se desliza** (como los logros de Plantas vs. Zombies): banda arriba, la letra,
y al final Jesús con el Cordero y «Sgte canción». Mientras se baja solo se ven la línea del borde izquierdo y la tira
de nubes y música a la derecha (la enredadera y la tira se repiten). Canción corta: entra en una pantalla con Jesús abajo.
- Letra como en su PDF: **Balsamiq Sans** (títulos y etiquetas en negrita, color vino), un renglón de la hoja = un
  renglón del PDF; «(x2)» pegado a la última palabra (nunca baja solo).
- Tamaño base grande (5,2 % a 8 % del ancho); solo se achica el renglón largo, de a uno, **hasta 85 %**; si con 85 % no
  entra, se parte en dos (o tres) partes parejas. La letra rodea la tira y la cabeza de Jesús (`shape-outside` con los
  perfiles medidos de su dibujo, `tools/art/hoja/perfiles.py`), usando el espacio a la izquierda de su cabeza.
- Acordes en la hoja: renglón más alto, acordes que no se enciman (`fixCollisions`), ninguno debajo de la tira.
- Prueba: `python3 test/hoja_todas.py` (todas las canciones, 360/412 px, 100 % y 130 %, letra y acordes; busca choques
  con la tira, el marco, Jesús y «Sgte canción»). Resultado: sin choques; ~10 % de renglones partidos, ~22 % achicados.

**Oído de la voz** (sin internet): Paolo canta mucho a capela y la app no lo seguía; con guitarra o piano tampoco
distinguía estrofas iguales. Ahora:
- `src/engine/voz.js`: reconocedor de voz **Vosk** (Kaldi en WebAssembly, `vosk-browser` 0.0.8, Apache 2.0) con el
  modelo pequeño de castellano (`vosk-model-small-es-0.42`, 40 MB, Apache 2.0) en `dist/oido/` (no entra al precache:
  se descarga una vez desde la tarjeta «Oído de la voz» en Ajustes o en ⋯ de Tocar, y vosk-browser lo guarda en IndexedDB).
  Limitado a las palabras y renglones del cancionero (gramática). Micrófono → AudioWorklet → 16 kHz.
- Palabras que el modelo no conoce (71 de 887: «lléname», «alábale», «danzaré», quechua…) se escriben con piezas que sí
  conoce y suenan igual («llena me», «alaba le»); el seguidor las vuelve a juntar. Usa `oido/palabras.txt` (las palabras
  del modelo ordenadas por frecuencia: `node tools/oido/palabras.mjs && python3 tools/oido/ordenar.py`).
- `src/engine/lyrics.js`: **seguidor de letra** (como una persona que conoce las canciones): cada canción es la fila de
  sus palabras en el orden en que se cantan (coros, (x2), «DE NUEVO»); con cada palabra entendida avanza, salta o
  reconoce otra canción (palabras raras pesan más), y entre palabra y palabra se adelanta al ritmo del grupo.
- `src/engine/oido.js`: **junta acordes y letra**. Mira cuántas notas suenan a la vez: voz sola ≈ 1 nota (sus
  armónicos engañan al oído de acordes), con guitarra/piano ≥ 3. **Solo voces → manda la letra** (los acordes esperan y
  luego siguen desde ahí). **Con instrumentos → mandan los acordes**, y la letra solo cuando lo que entendió es reciente
  y seguro (con instrumentos el reconocedor a veces «oye» palabras que no son). Tocar muestra «Siguiendo la letra»,
  «Siguiendo los acordes» o «Voces solas…» y lo último que entendió entre «comillas».
- Pruebas (`test/oido/`): `plan_canto.mjs` + `cantar.py` (canto sintético: voces Piper es_MX/es_AR + melodía con
  WORLD, guitarra/piano de muestras reales, sala), `vosk_eventos.py` (audio → lo que entiende Vosk), `eval_canto.mjs`
  (solo letra), `eval_fusion.mjs` (acordes / letra / juntos), `eval_jamendo.mjs` (canciones reales del Jamendo
  dataset), `e2e_voz.py` (en Chrome con micrófono falso, de punta a punta). Datos en `/tmp/ear` (no se guardan).
- Resultados (sin elegir canción): a capela (voz sintética de hombre, 2 canciones) renglón correcto 65–68 % del tiempo,
  canción 82–85 %, la reconoce en 8 s; canciones reales grabadas (Jamendo, con banda): ~70 % renglón exacto, ~86 % ±1,
  canción ~98 %. Voz + guitarra: si la voz llega igual de fuerte que la guitarra al celular, el reconocedor casi no
  entiende (manda el oído de acordes, ~46 % renglón, ~96 % canción); con la voz 6 dB más fuerte, juntos ~54 %. Por eso:
  **celular cerca de quien canta**. El canto sintético se entiende peor que una voz real: falta calibrar con
  grabaciones suyas («Guardar lo que oyó»).
- Antes de la v6, a capela el oído de acordes se iba a otra canción el 90 % del tiempo.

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
             Setlists, Componer, Tiempo, Ajustes (+fichas), Grupo (encargado, nube, propuestas, lista), Ayuda, shared
src/ui/ kit, Paper (hoja de Paolo) + paper-shapes, SongSheet, VozCard, instruments, InstrumentDock, PianoRoll, art, QR,
        icons, router
src/engine/ tracker (seguidor de acordes), oido (junta acordes y letra), lyrics (seguidor de letra), voz (Vosk),
            audio (micrófono), legacy-core (oído 4 de la v2), midi, synth, judge, steps, voice, recorder, prac-core
src/lib/ music, song, voicings, liturgy, util, update, idb, media (YouTube/audio/reloj), zip
src/state/ store (ajustes, cancionero, repertorios, avance por persona, encargado, propuestas), library (ejercicios y
            piezas), admin (GitHub: comprobar clave, publicar solo, copia privada)
src/sync/ mqtt, room (salas firmadas), buzon (avisos y propuestas cifradas para el encargado)   ·   src/styles/ tokens, base, components, screens, song, paper, instruments, print
data/canciones.json  (el cancionero; en el sitio = cancionero.json)  ·  anterior/ (v2)
tools/build.mjs  ·  tools/pdf/ (del PDF al cancionero)  ·  tools/art/ (íconos, og; hoja/: piezas del dibujo, tira.py,
cinta.py, perfiles.py)  ·  tools/oido/ (modelo.sh baja el modelo a .cache/oido; palabras.mjs, ordenar.py, palabras.txt)
test/ unit.test.mjs, sim*.mjs, e2e_live, e2e_midi, e2e_mic, e2e_upgrade (v3 → v4), e2e_tiempo, e2e_grabar, e2e_rutas,
      hoja_todas.py, shots.py, oido/ (ver v6)
```

Construir: `npm install` → `node tools/build.mjs` (`--dev` sin minificar). Probar con Playwright:
`export PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`; capturas `W=360 H=780 python3 test/shots.py '/,/cantar/s05?de=popurri1'`.
Micrófono con audio real: `python3 test/bajar_muestras.py` (a /tmp/muest), `node test/plan_song.mjs s54,s05 60,45`,
`python3 test/render_audio.py /tmp/perf_plan.json /tmp/perf.wav`, `python3 test/e2e_mic.py`.
`test/e2e_upgrade.py` usa la v3 publicada en `/home/claude/v3gh` (sacarla de main antes del cambio, o del zip v3).

## Formato de canciones, en vivo y publicar

Igual que en la v3 (ver la rama `codigo`, historial): `Ale[D]luya`, `# CORO`, `> nota`, `! [D] [G]`, `(x2)`; `song.timing`
(acordes en el tiempo), `song.by` (quién la propuso). Sala en vivo por MQTT (emqx, hivemq; firmada por quien dirige).
Publicar: solo desde el equipo encargado (v5, publica solo). **Al desplegar una versión nueva en `main`, no pisar el
`cancionero.json` de `main` si es más nuevo que `data/canciones.json` (Paolo publica desde la app): traerlo primero a
`data/canciones.json`.** `respaldo/encargado.json` en `main` es su copia privada cifrada: no borrarla.

## Pendiente / ideas

- Paolo tiene que activar el modo encargado en su celular (clave de GitHub) para editar y para que funcionen el
  buzón y la lista del grupo. Número de WhatsApp en Ajustes. «Cordero de Dios (borrador)» sin letra.
- Probar en su celular y un sábado: hoja de letras, Tocar con pedal o baja sola, En vivo con el grupo, reconocimiento.
- Oído de la voz: calibrar con grabaciones reales de Paolo (a capela, con guitarra, con el grupo) hechas con «Guardar
  lo que oyó»; ideas: realzar la voz antes del reconocedor (seguir la melodía y bajar la guitarra: en pruebas ayudó con
  la voz 3–6 dB más fuerte, empeoró con voz y guitarra iguales), juntar mejor las dos opiniones renglón por renglón
  (cuando una acierta y la otra no: hasta ~72 % posible), usarlo también en Practicar → Seguir.
- Si quiere: propuestas entre celulares, PDF/videos en la biblioteca.

## Historial

- 24 sep – 18 oct 2026: v2 (`anterior/`). 10-12 dic: v3 (cuatro entornos, PDF de dic, sala firmada, seguidor nuevo).
- 17 dic: v4: diseño neutro y compacto, hoja de letras con su dibujo, Tocar, funciones de la v2 dentro,
  reconocimiento estable; código en la rama `codigo`.
- 17 dic (tarde): v5: hoja a pantalla completa con la letra que se desliza, tira del marco en bucle, cinta completa,
  fondo crema, encargado/lectores, publicar solo, copia privada, buzón de propuestas y lista del grupo, guía.
- 17 dic (noche): v6: hoja que se desliza entera con Jesús al final, letra como en su PDF (Balsamiq Sans, (x2) pegado,
  achicar hasta 85 % o partir parejo); oído de la voz sin internet (a capela) junto con el de acordes.
