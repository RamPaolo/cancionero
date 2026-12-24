# v8 (24 dic): Paolo pidió quitar la barra celeste delgada del borde izquierdo. La barra era un dibujo aparte (franja.webp, que ya no
# se usa), pero en las piezas vecinas quedaban restos de donde se juntaba: aquí se limpian SOLO esos píxeles, con su propio dibujo.
#  - abajo.webp: la esquina de arriba a la izquierda del recuadro «Sgte canción» (la raya de la barra seguía para arriba): se copia,
#    en espejo, la esquina de arriba a la derecha del mismo recuadro;
#  - cinta.webp: el trocito de raya debajo de la curva de la cinta, y el hueco que tapaba la barra.
# Uso: python3 tools/art/hoja/sinbarra.py cinta_antes.webp abajo_antes.webp carpeta_salida
import sys, numpy as np
from PIL import Image, ImageDraw
C, A, OUT = sys.argv[1:4]; Z = 8
def capa(tam, dibuja):
    """dibuja en grande y achica: bordes suaves. Devuelve 0..1"""
    m = Image.new('L', (tam[0] * Z, tam[1] * Z), 0); dibuja(ImageDraw.Draw(m)); return np.asarray(m.resize(tam, Image.LANCZOS), np.float32) / 255
def guarda(im, orig, zona, f):
    """guarda con calidad 97: fuera de la zona, la diferencia media con el dibujo de antes es de 0,4 de 255 (no se ve)"""
    x0, y0, x1, y1 = zona; r = orig.copy(); r[y0:y1, x0:x1] = im[y0:y1, x0:x1]
    r = r.clip(0, 255).astype(np.uint8); r[r[..., 3] == 0] = 0
    Image.fromarray(r, 'RGBA').save(f, quality=97, method=6, alpha_quality=100, exact=False)
# ---- recuadro «Sgte canción»
o = np.asarray(Image.open(A).convert('RGBA'), np.float32); im = o.copy()
IZQ, DER = 24.6, 351.4                                    # bordes de afuera de las dos rayas verticales (medidos a media altura del recuadro)
y0, y1, x0, x1 = 440, 480, 18, 58                          # solo este cuadradito
for y in range(y0, y1):
    k = np.clip((y1 - 1 - y) / 8, 0, 1)                    # en las últimas filas se funde con la raya de siempre
    for x in range(x0, x1):
        q = IZQ + DER - x; a = int(np.floor(q)); t = q - a
        A0, A1 = o[y, a], o[y, a + 1]; al = A0[3] * (1 - t) + A1[3] * t
        rgb = (A0[:3] * A0[3] * (1 - t) + A1[:3] * A1[3] * t) / max(al, 1e-3)
        m = k * np.clip((x1 - 1 - x) / 6, 0, 1)            # y hacia la derecha también, con la raya de arriba
        b = o[y, x]; na = b[3] * (1 - m) + al * m
        im[y, x, :3] = (b[:3] * b[3] * (1 - m) + rgb * al * m) / max(na, 1e-3); im[y, x, 3] = na
guarda(im, o, (x0, y0, x1, y1), f'{OUT}/abajo.webp')
# ---- cinta: la raya negra de abajo, seguida, entre x = 20 y x = 44
o = np.asarray(Image.open(C).convert('RGBA'), np.float32); im = o.copy(); H = im.shape[0]
osc = lambda x: [y for y in range(118, 175) if im[y, x, 3] > 200 and im[y, x, :3].sum() < 180]
borde = {}
for x in list(range(12, 24)) + list(range(40, 60)):
    ys = osc(x)
    if ys: borde[x] = (min(ys), max(ys) + 1)
X = np.array(sorted(borde)); up = np.polyfit(X, [borde[x][0] for x in X], 3); lo = np.polyfit(X, [borde[x][1] for x in X], 3)
xa, xb = 22, 42; ya, yb = 128, 164; w, h = xb - xa, yb - ya
xs = np.linspace(xa, xb, 60); poli = [(float((x - xa) * Z), float((np.polyval(up, x) - ya) * Z)) for x in xs] + [(float((x - xa) * Z), float((np.polyval(lo, x) - ya) * Z)) for x in xs[::-1]]
neg = capa((w, h), lambda d: d.polygon(poli, fill=255)); p = im[ya:yb, xa:xb]
for j in range(w):                                         # debajo de la raya: nada (se ve el papel)
    fin = np.polyval(lo, xa + j + .5) - ya
    for i in range(h):
        if i + 0.5 > fin + 0.6: p[i, j, 3] = 0
p[..., :3] = p[..., :3] * (1 - neg[..., None]); p[..., 3] = np.maximum(p[..., 3], 255 * neg)
# a la izquierda, debajo de la curva, el dibujo tapa de blanco el rojo de la banda: eso se queda, pero del color del papel (#fbfbf9)
fondo = max(y for y in range(H) if o[y, 4, 3] > 200)                                                       # hasta dónde llegaba lo blanco
for x in range(0, xb):
    fin = (max(osc(x)) + 1) if x < xa and osc(x) else np.polyval(lo, x + .5)
    for y in range(int(np.ceil(fin + 0.4)), fondo + 1): im[y, x] = (251, 251, 249, 255)
guarda(im, o, (0, ya - 20, xb, H), f'{OUT}/cinta.webp')
