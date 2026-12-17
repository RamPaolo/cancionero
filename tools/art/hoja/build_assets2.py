# Piezas de la hoja de letras sacadas del dibujo de Paolo (sin redibujar: solo se quitan los textos).
import sys, json, os
sys.path.insert(0, '/home/claude/art')
import numpy as np, cv2
from scipy import ndimage as ndi
import extract as E
im = E.im.copy()
Lf = im.astype(int).mean(axis=2)
OUT = '/home/claude/art/out'; os.makedirs(OUT, exist_ok=True)
PAPER = np.array([249, 251, 251], np.uint8)       # BGR de #fbfbf9 (el papel de la app)
geo = {'W': 1568}

def save(name, img, q=88):
    cv2.imwrite(f'{OUT}/{name}.webp', img, [cv2.IMWRITE_WEBP_QUALITY, q]); cv2.imwrite(f'{OUT}/{name}.png', img)

def shiftmap(img, mask):
    out = np.zeros_like(img)
    cv2.xphoto.inpaint(img, (255 - mask).astype(np.uint8), out, cv2.xphoto.INPAINT_SHIFTMAP)
    return out

def interior(seed, tol, box):
    """región del color de la semilla dentro del recuadro; devuelve (región, huecos = texto)"""
    x0, y0, x1, y1 = box
    sub = im[y0:y1, x0:x1].astype(int)
    c = im[seed[1], seed[0]].astype(int)
    ok = (np.abs(sub - c).max(axis=2) < tol) & (Lf[y0:y1, x0:x1] > 120)
    n, lab = cv2.connectedComponents(ok.astype(np.uint8), connectivity=4)
    reg = lab == lab[seed[1] - y0, seed[0] - x0]
    filled = ndi.binary_fill_holes(reg)
    return reg, filled

def remove_text(box, seed, tol, flat=None):
    """quita el texto de un recuadro: los huecos dentro del color de fondo se rellenan con su textura"""
    x0, y0, x1, y1 = box
    reg, filled = interior(seed, tol, box)
    holes = filled & ~reg
    m = cv2.dilate(holes.astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    inner = cv2.erode(filled.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    m = (m > 0) & (inner > 0)
    sub = im[y0:y1, x0:x1]
    if flat is not None:
        sub[m] = flat
    else:
        sub[:] = shiftmap(sub.copy(), m.astype(np.uint8) * 255)
    ys, xs = np.where(filled)
    return [int(xs.min() + x0), int(ys.min() + y0), int(xs.max() + x0), int(ys.max() + y0)]

# ---- textos de las etiquetas (antes de recortar las piezas) ----
geo['auth'] = remove_text((150, 198, 592, 314), (500, 225), 22)
# la «P» de «Pepe» toca el borde de abajo: se quita todo lo oscuro dentro del recuadro (sin tocar el borde)
_r = im[206:303, 166:578]
_m = (_r.astype(int).mean(axis=2) < 200).astype(np.uint8) * 255
_m = cv2.dilate(_m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
im[206:303, 166:578] = shiftmap(_r.copy(), _m)
geo['key'] = remove_text((1062, 244, 1515, 346), (1450, 300), 30)
geo['label'] = remove_text((34, 2104, 458, 2222), (300, 2122), 34, flat=(255, 255, 255))
_reg, _filled = interior((300, 2122), 34, (34, 2104, 458, 2222))
_in = cv2.erode(_filled.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(bool)
im[2104:2222, 34:458][_in] = 255
geo['marquee'] = remove_text((40, 2244, 535, 2448), (300, 2425), 30)
print('recuadros', geo['auth'], geo['key'], geo['label'], geo['marquee'])

# ---- 1) banda roja ----
band = cv2.imread('/home/claude/art/band_shift.png')[0:214]
save('banda', band, 82)

# ---- 2) cinta: transparente arriba (banda), papel opaco abajo ----
y0, y1 = 165, 356
rib = np.load('/tmp/rib_keep.npy')[: y1 - y0]
sub = im[y0:y1].copy()
paper = E.paperish[y0:y1]
bar = cv2.dilate(E.dark[y0:y1], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
ok = paper & (bar == 0)
n, lab = cv2.connectedComponents(ok.astype(np.uint8), connectivity=4)
seeds = [(700, 350), (300, 352), (1000, 352), (120, 352), (900, 330)]
pap = np.isin(lab, list({lab[y - y0, x] for (x, y) in seeds if ok[y - y0, x]} - {0}))
# restos de letras («Entrada») dentro del papel → papel
cand = ndi.binary_fill_holes(pap) & ~pap
pap2 = pap | (cand & (np.arange(sub.shape[0])[:, None] > 150))
sub[pap2] = PAPER
bgra = np.dstack([sub, np.full(sub.shape[:2], 255, np.uint8)])
alpha = np.where(rib, 255, 0).astype(np.uint8)
alpha = cv2.GaussianBlur(alpha, (3, 3), 0.7)
bgra[..., 3] = np.maximum(alpha, np.where(rib, 255, 0)).astype(np.uint8) if False else alpha
bgra[rib & ~cv2.erode(rib.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool), 3] = 235
bgra[cv2.erode(rib.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool), 3] = 255
# la «S» del título toca el espiral: lo que está encima del espiral es banda (transparente)
for x in range(0, 152):
    col = Lf[176:260, x]; rgb = E.im[176:260, x].astype(int)
    isdark = col < 110
    isred = (rgb[:, 2] > 140) & (rgb[:, 2] - rgb[:, 1] > 35)
    y = 0
    while y < len(col) and not isdark[y]: y += 1           # hasta el primer trazo oscuro
    ya = y
    while y < len(col) and isdark[y]: y += 1
    yb = y                                                   # debajo del trazo: ¿interior del espiral?
    if yb < len(col) and not isred[yb]:
        cut = max(ya, yb - 7) + 176
        bgra[: cut - y0, x, 3] = 0
    else:
        bgra[: 176 - y0, x, 3] = 0
bgra[: 179 - y0, 0:176, 3] = 0
save('cinta', bgra, 90)
geo['ribbon'] = [y0, y1]

# ---- 3) enredadera de notas ----
vx0, vx1, vy0, vy1 = 1282, 1568, 356, 1720
vs = im[vy0:vy1, vx0:vx1].copy()
erase = [(1282, 438, 1447, 706), (1282, 1030, 1362, 1118), (1282, 1412, 1421, 1492), (1282, 1618, 1430, 1720)]
for (a, b, c, d) in erase:
    vs[b - vy0:d - vy0, a - vx0:c - vx0] = 255
rgba = E.color_to_alpha(vs, np.ones(vs.shape[:2], bool))
h = rgba.shape[0]
fade = np.ones(h, np.float32); fade[h - 110:] = np.linspace(1, 0, 110) ** 1.3
rgba[..., 3] = (rgba[..., 3].astype(np.float32) * fade[:, None]).astype(np.uint8)
save('enredadera', rgba, 86)
geo['vine'] = [vx0, vy0, vx1, vy1]

# ---- 4) abajo: Jesús, cordero, línea del marco, etiqueta y letrero ----
bx0, by0, bx1, by1 = 0, 1520, 1568, 2526
canvas = np.zeros((by1 - by0, bx1 - bx0, 4), np.uint8)
j = cv2.imread('/tmp/jesus_rgba2.png', cv2.IMREAD_UNCHANGED)        # 548..1568 x 1380..2600 (del original)
canvas[:, 548:1568] = j[by0 - 1380: by1 - 1380]
lx0, lx1, ly0, ly1 = 0, 566, 2098, 2526
ls = im[ly0:ly1, lx0:lx1].copy()
paperL = E.paperish[ly0:ly1, lx0:lx1]
bar = cv2.dilate(E.dark[ly0:ly1, lx0:lx1], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
ok = paperL & (bar == 0)
n, lab = cv2.connectedComponents(ok.astype(np.uint8), connectivity=4)
seeds = [(5, 2110), (8, 2500), (480, 2120), (300, 2522), (20, 2240), (545, 2105)]
bgl = np.isin(lab, list({lab[y - ly0, x - lx0] for (x, y) in seeds if ok[y - ly0, x - lx0]} - {0}))
bandL = np.zeros_like(bgl); bandL[: 2106 - ly0, 24:66] = True
rgbaL = E.color_to_alpha(ls, bgl | bandL)
rgbaL[bgl | bandL, 3] = 0
dst = canvas[ly0 - by0:ly1 - by0, lx0:lx1]
aj = dst[..., 3:4].astype(np.float32) / 255
al = rgbaL[..., 3:4].astype(np.float32) / 255
oa = aj + al * (1 - aj)
col = (dst[..., :3] * aj + rgbaL[..., :3] * al * (1 - aj)) / np.maximum(oa, 1e-3)
canvas[ly0 - by0:ly1 - by0, lx0:lx1, :3] = col.astype(np.uint8)
canvas[ly0 - by0:ly1 - by0, lx0:lx1, 3] = (oa[..., 0] * 255).astype(np.uint8)
save('abajo', canvas, 88)
geo['bottom'] = [bx0, by0, bx1, by1]
col = Lf[2400:2480, 1535:1560].mean(axis=1)
geo['line'] = [2400 + i for i, v in enumerate(col) if v < 128]

# ---- 5) franja izquierda del marco (tira que se repite) ----
strip = im[1150:1250, 24:68].copy()
save('franja', np.dstack([strip, np.full(strip.shape[:2], 255, np.uint8)]), 90)
geo['strip'] = [24, 68]
json.dump(geo, open(f'{OUT}/geo.json', 'w'), indent=1)
print(json.dumps(geo))
