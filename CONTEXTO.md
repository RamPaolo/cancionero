# Cancionero «Fuego de Pentecostés» — versión 4 (17 dic 2026)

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

## El pedido del 17 dic y cómo quedó (v4)

- **Diseño general**: neutro y sobrio, sin rosado (fondo blanco suave #f3f3f0, tarjetas #fdfdfb), compacto (letra de la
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
             Setlists, Componer, Tiempo, Ajustes (+fichas), shared
src/ui/ kit, Paper (hoja de Paolo), SongSheet, instruments, InstrumentDock, PianoRoll, art, QR, icons, router
src/engine/ tracker (seguidor), audio (micrófono), legacy-core (oído 4 de la v2), midi, synth, judge, steps,
            voice, recorder, prac-core (MIDI/MusicXML/piezas)
src/lib/ music, song, voicings, liturgy, util, update, idb, media (YouTube/audio/reloj), zip
src/state/ store (ajustes, cancionero, repertorios, avance por persona), library (ejercicios y piezas)
src/sync/ mqtt, room (salas firmadas)   ·   src/styles/ tokens, base, components, screens, song, paper, instruments, print
data/canciones.json  (el cancionero; en el sitio = cancionero.json)  ·  anterior/ (v2)
tools/build.mjs  ·  tools/pdf/ (del PDF al cancionero)  ·  tools/art/ (íconos, og, hoja.py = piezas del dibujo)
test/ unit.test.mjs, sim*.mjs, e2e_live, e2e_midi, e2e_mic, e2e_upgrade (v3 → v4), e2e_tiempo, e2e_grabar, e2e_rutas, shots.py
```

Construir: `npm install` → `node tools/build.mjs` (`--dev` sin minificar). Probar con Playwright:
`export PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers`; capturas `W=360 H=780 python3 test/shots.py '/,/cantar/s05?de=popurri1'`.
Micrófono con audio real: `python3 test/bajar_muestras.py` (a /tmp/muest), `node test/plan_song.mjs s54,s05 60,45`,
`python3 test/render_audio.py /tmp/perf_plan.json /tmp/perf.wav`, `python3 test/e2e_mic.py`.
`test/e2e_upgrade.py` usa la v3 publicada en `/home/claude/v3gh` (sacarla de main antes del cambio, o del zip v3).

## Formato de canciones, en vivo y publicar

Igual que en la v3 (ver la rama `codigo`, historial): `Ale[D]luya`, `# CORO`, `> nota`, `! [D] [G]`, `(x2)`; `song.timing`
nuevo (acordes en el tiempo). Sala en vivo por MQTT (emqx, hivemq; firmada por quien dirige). Publicar canciones desde la
app: Crear › Ajustes › Publicar (clave «fine-grained» de su repositorio, solo en su equipo).

## Pendiente / ideas

- Número de WhatsApp de Paolo en Ajustes (para el botón de contacto). «Cordero de Dios (borrador)» sin letra.
- Probar en su celular y un sábado: hoja de letras, Tocar con pedal o baja sola, En vivo con el grupo, reconocimiento.
- Si quiere: propuestas entre celulares, voz sin internet, PDF/videos en la biblioteca.

## Historial

- 24 sep – 18 oct 2026: v2 (`anterior/`). 10-12 dic: v3 (cuatro entornos, PDF de dic, sala firmada, seguidor nuevo).
- 17 dic: v4 (este archivo): diseño neutro y compacto, hoja de letras con su dibujo, Tocar, funciones de la v2 dentro,
  reconocimiento estable; código en la rama `codigo`.
