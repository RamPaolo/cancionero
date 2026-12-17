# Perfiles de los dibujos para que la letra «rodee» los dibujos sin taparlos (hoja de letras, v6).
# Saca, renglón por renglón, hasta dónde llega el dibujo (tira de nubes y notas a la derecha, enredadera de arriba y
# Jesús con el cordero abajo) y lo guarda en src/ui/paper-shapes.js, en unidades del dibujo (ancho de la hoja = 1568).
import numpy as np, json, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..')
H = os.path.join(ROOT, 'src/public/imagenes/hoja')
STEP = 8                     # cada cuántas unidades del dibujo se guarda un punto
def alpha(f): return np.array(Image.open(os.path.join(H, f)).convert('RGBA'))[:, :, 3]
def right_profile(a, width_u):
    # distancia (u) desde el borde derecho de la hoja hasta lo más a la izquierda que llega el dibujo, por fila
    s = width_u / a.shape[1]
    out = []
    for y in range(a.shape[0]):
        xs = np.nonzero(a[y] > 30)[0]
        out.append(width_u - xs.min() * s if len(xs) else 0.0)
    return np.array(out), s
def resample(prof, s, step=STEP):
    # prof por fila de pixel; s = u por pixel (también en alto) -> puntos cada `step` u (el máximo del tramo)
    n = int(np.ceil(len(prof) * s / step))
    out = []
    for k in range(n):
        y0, y1 = int(k * step / s), int(min(len(prof), np.ceil((k + 1) * step / s)))
        out.append(round(float(prof[y0:max(y1, y0 + 1)].max()), 1))
    return out
enr, s_e = right_profile(alpha('enredadera.webp'), 286.0)          # .pp-right: 286 u de ancho
tira, s_t = right_profile(alpha('tira.webp'), 238.0)               # .pp-strip: 286 - 48 u
ab = alpha('abajo.webp')                                           # Jesús: 1200 px = 1568 u
s_a = 1568 / ab.shape[1]
jes = []
for y in range(ab.shape[0]):
    xs = np.nonzero(ab[y] > 30)[0]
    xs = xs[xs > 400]                                              # solo Jesús y el cordero (no el letrero)
    jes.append(xs.min() * s_a if len(xs) else 1568.0)
jes = np.array(jes)
# Jesús: para cada tramo, lo más a la izquierda (el mínimo)
def resample_min(prof, s, step=STEP):
    n = int(np.ceil(len(prof) * s / step)); out = []
    for k in range(n):
        y0, y1 = int(k * step / s), int(min(len(prof), np.ceil((k + 1) * step / s)))
        out.append(round(float(prof[y0:max(y1, y0 + 1)].min()), 1))
    return out
# alto libre arriba a la izquierda de Jesús: hasta donde empieza el recuadro «Sgte canción»
box = None
for y in range(ab.shape[0]):
    xs = np.nonzero(ab[y, :400] > 30)[0]
    if len(xs) > 40: box = y; break
data = {
    'step': STEP,
    'enr': {'h': round(len(enr) * s_e, 1), 'd': resample(enr, s_e)},
    'tira': {'h': round(len(tira) * s_t, 1), 'd': resample(tira, s_t)},
    'jesus': {'h': round(ab.shape[0] * s_a, 1), 'free': round(box * s_a, 1), 'x': resample_min(jes[:box], s_a)},
}
js = ('/* Perfiles de los dibujos de la hoja (generado por tools/art/hoja/perfiles.py; no editar a mano).\n'
      '   Unidades del dibujo: la hoja mide 1568 de ancho. enr y tira: distancia desde el borde derecho de la hoja hasta lo\n'
      '   más a la izquierda que llega el dibujo, cada `step` unidades hacia abajo. jesus.x: desde el borde izquierdo de la hoja\n'
      '   hasta donde empieza Jesús (con su aureola), desde arriba de la imagen de abajo hasta `free` (el recuadro «Sgte canción»). */\n'
      'export const SHAPES = ' + json.dumps(data, separators=(',', ':')) + ';\n')
open(os.path.join(ROOT, 'src/ui/paper-shapes.js'), 'w').write(js)
print('ok enr', data['enr']['h'], len(data['enr']['d']), 'tira', data['tira']['h'], len(data['tira']['d']), 'jesus', data['jesus']['h'], 'libre', data['jesus']['free'], len(data['jesus']['x']))
print('tira mediana', np.median(data['tira']['d']), 'máx', max(data['tira']['d']), 'enr mediana', np.median(data['enr']['d']), 'máx', max(data['enr']['d']))
print('jesus x', data['jesus']['x'][::6])
