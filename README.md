# Pesos del oído de la voz (para seguir entrenándolo)

`voz-g2-fp16.safetensors`: el oído v8 (versión 7.2 del cancionero, 19 dic 2026, noche), en media precisión. Sigue al de la versión 7, con 80 minutos
más de entrenamiento (sus grabaciones con bombo y pandereta, y varias voces cantando juntas). Cómo se entrenó y cómo seguir:
rama `codigo`, carpeta `tools/oido/estudio/LEEME.md` (cargar con `tren/net.py`: `Oido().load(...)`, convirtiendo a float32).

Parte de `zipformer-streaming-robust-es-v0` de Bookbot (Apache 2.0) y se adaptó con habla peruana de Google (OpenSLR 73, CC BY-SA 4.0), GuitarSet
(CC BY 4.0), voces sintéticas de Piper y grabaciones propias del ministerio. Licencia: CC BY-SA 4.0.

**24 dic 2026: v9** (el archivo es el mismo, con los pesos nuevos; el de v8 está en el commit anterior). 75 min más de entrenamiento desde v8, con 7 horas nuevas de canto sintético, eco de iglesia, asambleas y gente hablando.
