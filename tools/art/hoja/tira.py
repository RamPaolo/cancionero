# Tira del marco derecho en bucle (dibujo de Paolo, «patrón de la tira», 17 dic) unida a la enredadera del dibujo.
# No se redibuja nada: se recorta la tira entre sus tapas, se busca la unión más pareja de abajo con arriba y se
# cierra el bucle con un corrimiento suave de la parte de abajo (unos px) y un fundido corto en la textura celeste.
# Arriba, la enredadera del dibujo original termina en sus dos líneas; la tira empieza corrida a la izquierda para
# que sus dos líneas sigan a las de la enredadera y vuelve poco a poco a su sitio (tramo de unión).
# Uso: python3 tira.py <modelo.jpeg> <patron.jpeg> <carpeta de salida>
import sys, json, numpy as np, cv2
MODEL, TILE, OUT = sys.argv[1:4]
W = 1568                                    # ancho del dibujo (unidades de la hoja)
SCALE = 0.8                                 # las piezas se guardan al 80 % (como la enredadera)

def c2a(bgr):
    """«color a alfa» con blanco (el papel queda transparente; celeste y trazos, igual sobre el papel)"""
    f = bgr.astype(np.float32)
    a = (255 - f.min(axis=2)) / 255.0
    a = np.clip(a * 1.08, 0, 1); a[a < 0.035] = 0
    safe = np.maximum(a, 1e-3)[..., None]
    col = np.clip((f - 255 * (1 - a[..., None])) / safe, 0, 255)
    return np.dstack([col, a * 255]).astype(np.uint8)

def shift_rows(img, s):
    """corre cada renglón y a la derecha s[y] px (con decimales), rellenando con blanco"""
    h, w = img.shape[:2]
    mx = np.tile(np.arange(w, dtype=np.float32), (h, 1)) - np.asarray(s, np.float32)[:, None]
    my = np.tile(np.arange(h, dtype=np.float32)[:, None], (1, w))
    return cv2.remap(img, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))

smooth = lambda t: t * t * (3 - 2 * t)

# ---------- 1) la tira de Paolo, a la escala del dibujo ----------
tile = cv2.imread(TILE)
tile = cv2.resize(tile, (W, round(tile.shape[0] * W / tile.shape[1])), interpolation=cv2.INTER_CUBIC)
X0 = 1330                                   # desde aquí a la derecha (la nota roja de afuera y la panza de la tira)
L = tile.astype(int).mean(axis=2)
# tapas de arriba y abajo (líneas horizontales) → se busca la unión entre renglones limpios cerca de cada tapa
def border_x(y):
    row = L[y, 1400:1540] < 110
    idx = np.where(row)[0]
    return 1400 + idx[0] if len(idx) else None
YA, YB = 117, 2395                           # renglones parecidos (borde ~1482/1478, línea de adentro ~1495)
ya, yb = round(YA * W / 1560), round(YB * W / 1560)
# mejor par cerca de esos renglones: menor diferencia (con corrimiento horizontal) en una franja de 24 renglones
G = cv2.GaussianBlur(tile, (5, 5), 0).astype(np.float32)
best = None
for a in range(ya - 10, ya + 11):
    for b in range(yb - 14, yb + 15):
        for s in range(-8, 9):
            A = G[a:a + 24, X0 + 20:W - 4]
            B = G[b:b + 24, X0 + 20 + s:W - 4 + s] if s <= 4 else None
            if B is None or B.shape != A.shape: continue
            c = float(np.abs(A - B).mean())
            if best is None or c < best[0]: best = (c, a, b, s)
cost, ya, yb, sh = best
print('unión', dict(costo=round(cost, 2), arriba=ya, abajo=yb, corrimiento=sh))
period = yb - ya
strip = tile[ya:yb, X0:W].copy()             # un período de la tira
# cierre del bucle: los últimos 260 renglones se corren poco a poco hasta coincidir con el primero (−sh px)
n = 260
s = np.zeros(period, np.float32)
s[-n:] = -sh * smooth(np.linspace(0, 1, n))
strip = shift_rows(strip, s)
# fundido corto de la textura: los últimos 10 renglones se mezclan con los que siguen al primero
nf = 10
nxt = tile[yb:yb + nf, X0:W].astype(np.float32)          # lo que en el dibujo sigue (ya corrido por sh)
first = tile[ya:ya + nf, X0:W].astype(np.float32)
w = smooth(np.linspace(0, 1, nf))[:, None, None]
strip[-nf:] = (strip[-nf:].astype(np.float32) * (1 - w) + shift_rows(tile[ya - nf:ya, X0:W], np.zeros(nf)).astype(np.float32) * w).astype(np.uint8)

# ---------- 2) la enredadera del dibujo y el tramo de unión ----------
model = cv2.imread(MODEL)                                # 1568 x 2640
VX0, VY0, VY1 = 1282, 356, 1720
vs = model[VY0:VY1, VX0:W].copy()
for (a_, b_, c_, d_) in [(1282, 438, 1447, 706), (1282, 1030, 1362, 1118), (1282, 1412, 1421, 1492), (1282, 1618, 1430, 1720)]:
    vs[b_ - VY0:d_ - VY0, a_ - VX0:c_ - VX0] = 255       # (lo mismo que se borró antes: letras del dibujo)
# dónde terminan las dos líneas de la enredadera (último renglón) y dónde empiezan las de la tira
def lines_at(img_row, x0):
    r = img_row.astype(int).mean(axis=1) < 110
    idx = np.where(r)[0]
    if not len(idx): return []
    runs, s0 = [], idx[0]
    for i, j in zip(idx[:-1], idx[1:]):
        if j != i + 1: runs.append((x0 + s0, x0 + i)); s0 = j
    runs.append((x0 + s0, x0 + idx[-1]))
    return runs
vl = lines_at(model[VY1 - 4, 1400:1500], 1400)
tl = lines_at(strip[0, :], X0)
print('enredadera abajo', vl, '| tira arriba', tl)
dx = (vl[0][0] + vl[0][1]) / 2 - (tl[0][0] + tl[0][1]) / 2      # cuánto correr la tira al empezar
T = 330                                                         # largo del tramo de unión
trans = np.vstack([strip, strip])[:T].copy()                    # la tira desde su comienzo
trans = cv2.copyMakeBorder(trans, 0, 0, X0 - VX0, 0, cv2.BORDER_CONSTANT, value=(255, 255, 255))   # al ancho de la enredadera
st = dx * (1 - smooth(np.linspace(0, 1, T)))
trans = shift_rows(trans, st)
# fundido entre el final de la enredadera y el comienzo del tramo (24 renglones)
nb = 24
va = c2a(vs); ta = c2a(trans)
# el celeste de la tira (más fuerte que el de la enredadera) aparece de a poco en los primeros 160 renglones
tf = ta.astype(np.float32)
cel = (tf[:, :, 0] - tf[:, :, 2] > 12) & (tf[:, :, :3].mean(axis=2) > 120)
ramp = 0.35 + 0.65 * smooth(np.clip(np.arange(T) / 220.0, 0, 1))
tf[:, :, 3] = np.where(cel, tf[:, :, 3] * ramp[:, None], tf[:, :, 3])
ta = tf.astype(np.uint8)
top = va.astype(np.float32); bot = ta.astype(np.float32)
def is_wash(x):
    """celeste suave (aguada), no trazos ni notas"""
    rgb = x[..., :3]
    mx, mn = rgb.max(axis=-1), rgb.min(axis=-1)
    return (rgb[..., 0] - rgb[..., 2] > 10) & (rgb.mean(axis=-1) > 125) & (mx - mn < 110)
# la aguada de la enredadera se apaga en sus últimos 150 renglones (la de la tira entra en su lugar)
F = 150
t = smooth(np.linspace(0, 1, F))[:, None]
wz = is_wash(top[-F:])
top[-F:, :, 3] = np.where(wz, top[-F:, :, 3] * (1 - 0.85 * t), top[-F:, :, 3])
# unión: trazos y notas de la enredadera encima; lo demás, fundido
w = smooth(np.linspace(0, 1, nb))[:, None, None]
A_, B_ = top[-nb:], bot[:nb]
ink = (~is_wash(A_)) & (A_[..., 3] > 60) & (A_[..., :3].mean(axis=-1) < 200)
aa = A_[..., 3:4] / 255; ab = B_[..., 3:4] / 255
oa = aa + ab * (1 - aa)
over_rgb = (A_[..., :3] * aa + B_[..., :3] * ab * (1 - aa)) / np.maximum(oa, 1e-3)
over_ink = np.dstack([over_rgb, oa * 255])
fade = A_ * (1 - w) + B_ * w
over = np.where(ink[..., None], over_ink, fade)
vine = np.vstack([top[:-nb], over, bot[nb:]]).astype(np.uint8)
# la tira que se repite empieza donde termina el tramo de unión (mismo renglón de la tira)
k = T % period
loop = np.vstack([strip[k:], strip[:k]])
loopa = c2a(loop)
print('enredadera', vine.shape, 'tira', loopa.shape, 'corrimiento inicial', round(dx, 1))

def clean_specks(rgba, max_area=40):
    """puntitos sueltos (manchas del papel) fuera de la tira: se borran"""
    m = (rgba[:, :, 3] > 50).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    small = np.isin(lab, [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] <= max_area])
    rgba[small, 3] = 0
    return rgba
vine = clean_specks(vine); loopa = clean_specks(loopa)

def save(name, rgba, q):
    h, w_ = rgba.shape[:2]
    small = cv2.resize(rgba, (round(w_ * SCALE), round(h * SCALE)), interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{OUT}/{name}.webp', small, [cv2.IMWRITE_WEBP_QUALITY, q])
    cv2.imwrite(f'{OUT}/{name}.png', small)
    return small.shape
geo = {'vine': [VX0, VY0, W, VY0 + vine.shape[0]], 'vine_px': save('enredadera', vine, 86)[:2],
       'strip': [X0, W, period], 'strip_px': save('tira', loopa, 84)[:2], 'shift': round(dx, 1), 'join': [ya, yb, sh]}
json.dump(geo, open(f'{OUT}/tira-geo.json', 'w'), indent=1)
print(json.dumps(geo))
