# mide un modelo nuevo contra el publicado, con lo mismo que corre en el celular.   bash mide9.sh etiqueta modelo.int8.onnx
cd /home/claude/ear; K=$1; export MOD=$2; M=$(python3 -c "import json;print(' '.join(json.load(open('mis/truth.json'))))"); R=$(python3 -c "import json;print(' '.join(json.load(open('reu/truth.json'))))")
(DIR=$PWD/mis node saca.mjs mis$K $M; DIR=$PWD/habla node saca.mjs habla$K h0 h1 h2 h3 h4 g0 g1 g2 g3 g4) > saca$K.log 2>&1 &
(DIR=$PWD/reu node saca.mjs reu$K $R; DIR=$PWD/mez node saca.mjs mez$K c00 c01 c02 c03 c04 c05 c06 c07 c08 c09 c10 c11 a00 a01 v00 v01 v02 v03) > sacb$K.log 2>&1 &
wait
(SES="mis:mis$K:^m01" MODO=misa,gestos node vivo.mjs; HAB=habla$K CON=h0,h1,h2,h3,h4 node hablar.mjs) > ra$K.txt 2>&1 &
(SES="reu:reu$K:." MODO=lista,fuera node vivo.mjs; SES="mis:mis$K:^m02" MODO=misa node vivo.mjs; HAB=habla$K CON=g0,g1,g2,g3,g4 node hablar.mjs) > rb$K.txt 2>&1 &
wait
SES="mez:mez$K:^(c0[0-9]|c1[01]|a0[01]|v0[0-3])" MODO=fuera VER=1 node vivo.mjs > rc$K.txt 2>&1
cat ra$K.txt rb$K.txt rc$K.txt > r$K.txt; echo listo
