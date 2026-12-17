#!/bin/bash
# Prepara el modelo de voz en castellano para el «oído de la voz» (Vosk small es 0.42, Apache 2.0, ~40 MB) en
# .cache/oido/modelo-es.tar.gz (el formato que usa vosk-browser: .tar.gz con la carpeta del modelo adentro).
# Lo usa tools/build.mjs (lo copia a dist/oido/). Solo baja lo que falta.
set -e
cd "$(dirname "$0")/../.."
mkdir -p .cache/oido && cd .cache/oido
[ -f modelo-es.tar.gz ] && { echo "ya está: .cache/oido/modelo-es.tar.gz"; exit 0; }
curl -sL -o m.zip https://alphacephei.com/vosk/models/vosk-model-small-es-0.42.zip
unzip -q -o m.zip && rm m.zip
tar --owner=0 --group=0 -czf modelo-es.tar.gz vosk-model-small-es-0.42 && rm -rf vosk-model-small-es-0.42
ls -la modelo-es.tar.gz
