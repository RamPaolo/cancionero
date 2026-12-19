# Pesos del oído de la voz (para seguir entrenándolo)

`voz-f1-fp16.safetensors`: el modelo de la versión 7 del cancionero (19 dic 2026), en media precisión. Cómo se entrenó y cómo seguir:
rama `codigo`, carpeta `tools/oido/estudio/LEEME.md` (cargar con `tren/net.py`: `Oido().load(...)`, convirtiendo a float32).

Parte de `zipformer-streaming-robust-es-v0` de Bookbot (Apache 2.0) y se adaptó con habla peruana de Google (OpenSLR 73, CC BY-SA 4.0), GuitarSet
(CC BY 4.0), voces sintéticas de Piper y grabaciones propias del ministerio. Licencia: CC BY-SA 4.0.
