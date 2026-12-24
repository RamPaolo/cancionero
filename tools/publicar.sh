#!/bin/bash
# Publica dist/ en la rama main, sin pisar lo que Paolo haya cambiado desde la app (cancionero.json y respaldo/).
#   bash tools/publicar.sh "mensaje"      (SITIO: carpeta con la rama main; por defecto ../cancionero)
set -e
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"; SITIO="${SITIO:-$RAIZ/../cancionero}"; cd "$SITIO"
(cd "$RAIZ" && npm run -s revisa) || { echo "¡OJO! Hay nombres sin definir o sin usar: arréglalos antes de publicar"; exit 1; }          # (el 24 dic se publicó una versión a la que le faltaba un nombre, y la misa con micrófono fallaba)
git fetch -q --depth 20 origin main; git checkout -q main; git reset -q --hard origin/main
# ¿quién tiene el cancionero más nuevo? (la versión es la hora). Lo que publicó él desde la app nunca se pisa
QUIEN=$(python3 - "$RAIZ/data/canciones.json" <<'P'
import json,sys
a=json.load(open('cancionero.json')); b=json.load(open(sys.argv[1])); va,vb=a.get('version',''),b.get('version','')
print('igual' if a==b else 'mio' if vb>va else 'dos' if b.get('pubBy')=='claude' and b.get('desde')!=va else 'suyo')
P
)
case "$QUIEN" in
  suyo) echo "El cancionero publicado cambió desde la app: se usa ese"; cp cancionero.json "$RAIZ/data/canciones.json"; (cd "$RAIZ" && npm test 2>&1 | grep -E "^not ok|# fail" && node tools/build.mjs | tail -1);;
  dos) echo "¡OJO! Él cambió el cancionero después de que se tocó data/canciones.json: junta los dos a mano (tools/pdf/detalles.py) y vuelve a publicar"; exit 1;;
esac
python3 - "$SITIO" "$RAIZ/dist" <<'P'
import re,os,shutil,sys
M,D=sys.argv[1:]; viejos=set(re.findall(r'"((?:js|css)/[^"]+)"',open(M+'/sw.js').read()))      # los de la versión publicada se dejan (hay quien todavía no actualizó)
for d in ('js','css'):
    for f in os.listdir(f'{M}/{d}'):
        if f'{d}/{f}' not in viejos: os.remove(f'{M}/{d}/{f}')
n=0
for r,_,fs in os.walk(D):
    for f in fs:
        s=os.path.join(r,f); t=os.path.join(M,os.path.relpath(s,D)); os.makedirs(os.path.dirname(t),exist_ok=True)
        if not os.path.exists(t) or open(s,'rb').read()!=open(t,'rb').read(): shutil.copyfile(s,t); n+=1
print('archivos nuevos o cambiados:',n)
P
git add -A; git commit -q -m "$1"; git -c push.negotiate=true push -q origin main 2>&1 | grep -v negotiat || true; V=$(sed -E 's/.*"build":"([0-9]+)".*/\1/' version.json); echo "subido $V"
for i in $(seq 1 25); do sleep 10; if curl -s -m 10 "https://rampaolo.github.io/cancionero/version.json?v=$RANDOM" | grep -q "$V"; then echo "en vivo $(TZ=America/Lima date +%H:%M:%S)"; exit 0; fi; done; echo "todavía no se ve en la página"; exit 1
