# Piezas de la hoja de letras (del dibujo de Paolo)

Origen: «Modelo de diseño cancionero solo letra para todos.jpeg» (1568 × 2640), en su carpeta «Cancionero App».
No se redibujó nada: solo se quitaron los textos (rellenando con la textura del propio dibujo, `cv2.xphoto` shiftmap)
y el papel blanco se volvió transparente («color a alfa»).

1. `band.py`: la banda roja sin el título ni «Popurrí» / «RCC - Cusco».
2. Recortes hechos en la consola el 17 dic (mismas funciones de `extract.py`): Jesús con el cordero (relleno del fondo
   desde afuera sin cruzar los trazos, el celeste también es fondo, se cortó la enredadera que tocaba un rayo de la
   aureola) → `/tmp/jesus_rgba2.png`; la cinta separada de la banda (rojo conectado con el borde de arriba) →
   `/tmp/rib_keep.npy`.
3. `build_assets2.py`: textos de «Autor», «Nota», «Sgte canción» y del letrero; cinta, enredadera, abajo y franja.
   Luego se pasan a `src/public/imagenes/hoja/*.webp` (1200 px de ancho; la enredadera al 80 %).
Medidas de cada recuadro (en unidades del dibujo) en `src/styles/paper.css`.
