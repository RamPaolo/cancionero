# Ordena las palabras del reconocedor de la más usada a la menos usada en castellano (lista de frecuencias «wordfreq»,
# pip install wordfreq). La app prefiere piezas comunes al partir palabras que el reconocedor no conoce («llena me» y no
# «yen ame»). Uso: node tools/oido/palabras.mjs && python3 tools/oido/ordenar.py  → tools/oido/palabras.txt
import os
from wordfreq import zipf_frequency
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
ws = [w for w in open(os.path.join(R, '.cache/oido/palabras.txt'), encoding='utf-8').read().split('\n') if w]
ws.sort(key=lambda w: (-zipf_frequency(w, 'es'), w))
open(os.path.join(R, 'tools/oido/palabras.txt'), 'w', encoding='utf-8').write('\n'.join(ws) + '\n')
print(len(ws), 'palabras ordenadas; las primeras:', ' '.join(ws[:12]))
