# Cómo se hizo (y cómo se mejora) el oído de la voz

Todo esto corre en la computadora de Claude, no en el celular. En el celular solo va el resultado: un modelo de 24,7 MB
(`voz.onnx`) más el motor (`motor.wasm`), en piezas (`tools/oido/empacar.mjs` → `oido/v7/`).

Las rutas de los programas son las que usé: este directorio = `/home/claude/ear`, el proyecto = `/home/claude/codigo`.

## Las piezas
- **Punto de partida**: `bookbot/zipformer-streaming-robust-es-v0` (Hugging Face, Apache 2.0): 23 M de parámetros, entiende
  castellano en vivo por trozos y entrega 36 sonidos (fonemas), no palabras. `tren/pesos.py` pasa sus pesos a safetensors
  (abrir siempre lo bajado con `weights_only=True`). `lib_zf/` = su red (icefall, Apache 2.0), revisada.
- **Lo que se le agregó** (`tren/net.py`): una salida nueva (CTC, qué sonido se canta en cada 40 ms) y otra que dice si hay
  alguien cantando.
- **Con qué se entrenó** (`tren/mezcla.py` arma ejemplos sin fin: voz + guitarra encima, la voz de 5 a 18 dB MÁS BAJA que la
  guitarra, como en el celular prensado al cajón):
  - habla peruana (OpenSLR 73, CC BY-SA 4.0) → `habla.py`;
  - el cancionero «cantado» por voces sintéticas de Piper, con melodía → `canta.py`;
  - la voz de Paolo, separada de sus grabaciones con Demucs (`sep.py`) → `mio.py`, con los tiempos de cada renglón
    (`truth.json`, sacados a mano con `truth.py`);
  - de fondo: su propia guitarra (lo que queda al sacar la voz), GuitarSet (CC BY 4.0) → `guitarset.py`, y rasgueos
    sintéticos → `acomp.py`.
  No se usó GTSinger ni nada «no comercial».
- **Entrenar**: `python3 tren/entrena.py --ini <pesos> --out mod/a/x --min 50 --lr 2e-4 --B 8 --seg 10 --sigue 1` (en 2 núcleos va
  a ~10 veces la velocidad real; guarda cada 4 minutos y sigue solo si se corta). `--mios` y `--guits`: qué grabaciones suyas usa; dejar
  afuera algunas para medir sin trampa.
- **Exportar**: `python3 tren/exporta.py x.safetensors salida` → `salida.int8.onnx`; luego `node tools/oido/empacar.mjs salida.int8.onnx`.

## Medir
- `tren/saca.py pesos carpeta [grabaciones]` saca los sonidos que oye por cuadro; `node evalv.mjs carpeta '{}'` muestra qué diría la
  pantalla, con los retrasos de verdad (solo acordes / todo junto / sin elegir canción); `VER=1` lo cuenta paso a paso.
- `tren/simula.py` fabrica presentaciones de otras canciones (voz sintética + guitarra con los acordes de la hoja; `VAR=1`: con introducción,
  repeticiones y vueltas al coro); `evals.mjs`, `tuneT.mjs` las miden. `evalC.mjs`: una canción después de otra. `evalD.mjs`: avisos de otra canción.
- En la app de verdad, con el sonido entrando por el micrófono de Chrome: `test/oido/e2e_real.py` y `test/oido/e2e_otra.py`.

## Medir lo que VE la gente (desde la v7.1)
La canción y el nivel (renglón, parte, solo canción, duda) los decide `src/engine/oyente.js`. Estas pruebas lo corren entero, con los retrasos del celular:
- `saca.mjs carpeta nombres…` (Node, sin PyTorch): los sonidos que oye el modelo publicado, o `MOD=otro.int8.onnx`. `DIR=` carpeta de los wav.
- `mezclas.py`: corta SUS grabaciones por partes y las pega en otro orden (`v*` misma canción con vueltas, `c*` cambios de canción, `a*` a capela) → `mez/`.
- `sesion.py semilla carpeta n -8 ids…`: sábados simulados con cualquier lista (voz sintética + guitarra). `habla.py`: rezos y avisos hablados.
- `SES=mez:mezf:^c MODO=fuera,lista VER=1 node vivo.mjs '[{"od":{…}}]'`: canción correcta, cuánto tarda en cambiar, cambios falsos y cuánto señala mal.
  `HAB=habla9 node hablar.mjs`: cambios de canción mientras hablan (tiene que dar 0 en `h*` y `g*`). `salto.mjs`: cuánto tarda en ubicarse al saltar de parte.
  `calib.mjs` + la regresión de `PESOS` (oyente.js): que «seguridad 90 %» sea 90 %. `geo.py` + `pantalla.mjs`: ¿el renglón que cantan está a la vista?
- `largo.mjs [minutos]`: una reunión entera sin reiniciar (2 h): mide que no se ponga lento ni gaste memoria y nombra cada cambio falso. `jf.mjs`: lista los saltos falsos dentro de la canción.
  `mira.mjs sesión desde hasta`: paso a paso, qué cree cada seguidor. `hilo7.mjs` = cómo lo hacía la v7 (necesita sus fuentes en `/home/claude/v7src`).
- Siempre mirar las dos caras: más rápido al cambiar SUELE ser más cambios falsos al hablar.

## Misas y reuniones simuladas (24 dic)
Con una voz que NUNCA se usa para entrenar (`tts_prueba/`: Daniela), para medir sin trampa:
- `misa.py semilla carpeta n snr eco ids,…`: misas con eco de iglesia (1,3 a 2,8 s), la asamblea detrás, guitarra con los acordes de la hoja y alguien que habla entre
  canto y canto; con `eco` 0, una reunión en un salón. `vivo.mjs` las mide con `MODO=misa` (la app sabe qué cantos son de ese momento) o `MODO=gestos` (quien dirige elige cada uno).
- `une.mjs carpeta_vN voz.onnx`: arma el modelo publicado con sus piezas (para `saca.mjs`). `mide.sh etiqueta modelo.int8.onnx`: todo junto (misas, reuniones, sus grabaciones y gente hablando).
- `porque.mjs carpeta fonemas sesión`: paso a paso, por qué tarda en cambiar de canción.
- `habla.py` y `hablar.mjs`: oraciones y avisos, sin y con guitarra suave: los cambios de canción tienen que ser 0.
- `mezcla.py` ahora pone eco de iglesia (38 % de los ejemplos), asambleas y gente que habla cerca.

## Con grabaciones nuevas
Paolo manda el .zip de «Guardar lo que oyó» (o está en su carpeta `Downloads\Cancionero App`): pasar el sonido a wav (16 kHz y 48 kHz),
anotar cuándo empieza y termina cada renglón en `truth.json`, separar la voz, `mio.py`, y seguir entrenando desde los últimos pesos
(rama `oido-modelo` del repositorio). Orden que funcionó el 19 dic: `sep.py`, `w2v.py`, `truth2.py` (revisar a ojo los renglones con puntaje raro), `mio.py`,
`canta.py` + `junta.py`, `habla.py`/`guitarset.py` de `tren/`, y `entrena.py` 55 min dejando AFUERA una grabación para medir (nv bajó de 52 a 38 % de error), y después
26 min más con todas. Sus grabaciones NO se suben al repositorio (es público): solo los tiempos.
