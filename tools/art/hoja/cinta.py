# Cinta (arriba a la izquierda): se completa el borde de abajo de la cinta blanca, que el recorte anterior cortaba
# en seco (bajaba más allá del renglón 356 del dibujo entre x≈44 y x≈412), y se quitan dos restos de la «S» del
# título de ejemplo que asomaban encima del espiral. No se redibuja nada: son los píxeles del dibujo de Paolo.
# Uso: python3 cinta.py <modelo.jpeg> <cinta.webp actual> <salida.webp>
import sys, numpy as np, cv2
MODEL, CUR, OUT = sys.argv[1:4]
im = cv2.imread(MODEL)
L = im.astype(int).mean(axis=2)
cur = cv2.imread(CUR, cv2.IMREAD_UNCHANGED)                  # 1200 x 146, del dibujo (renglones 165..356)
S = cur.shape[1] / 1568.0
Y0 = 165
# 1) restos encima del espiral: el borde de arriba del espiral es una curva suave; se ajusta con las columnas limpias
#    y se borra lo que asoma por encima (dos puntitas de la «S» del título de ejemplo)
A = cur[:, :, 3]
cols = [x for x in list(range(2, 21)) + list(range(34, 100)) + list(range(116, 124))]
tops = []
for x in cols:
    idx = np.where(A[:36, x] >= 128)[0]
    tops.append(idx[0] if len(idx) else np.nan)
cols = np.array(cols); tops = np.array(tops, float); okk = ~np.isnan(tops)
fit = np.polyfit(cols[okk], tops[okk], 4)
for x in range(0, 126):
    yt = np.polyval(fit, x)
    for y in range(0, 36):
        if y < yt - 1.2: A[y, x] = 0
        elif y < yt: A[y, x] = min(A[y, x], int(255 * (y - (yt - 1.2)) / 1.2))
# un puntito oscuro que quedó dentro del recuadro de «Autor»
box = cur[99:110, 194:210, :3]
dk = (box.astype(int).mean(axis=2) < 140).astype(np.uint8) * 255
box[:] = cv2.inpaint(np.ascontiguousarray(box), cv2.dilate(dk, np.ones((3, 3), np.uint8)), 3, cv2.INPAINT_TELEA)
# 1b) el sombreado celeste de la cinta (el recorte anterior lo había vuelto papel blanco): donde quedó papel y en el
#     dibujo hay celeste claro, vuelve el del dibujo
PAPER = np.array([249, 251, 251])
rr = np.arange(cur.shape[0]); cc = np.arange(cur.shape[1])
gx, gy = np.meshgrid(((cc + 0.5) / S - 0.5).astype(np.float32), (Y0 + (rr + 0.5) / S - 0.5).astype(np.float32))
orig = cv2.remap(im, gx, gy, cv2.INTER_LINEAR).astype(int)
isp = (cur[:, :, :3].astype(int).min(axis=2) >= 232) & (cur[:, :, 3] >= 200)
blue = (orig[:, :, 0] - orig[:, :, 2] >= 8) & (orig.mean(axis=2) > 140)
fix = isp & blue
cur[fix, :3] = orig[fix].astype(np.uint8)
print('sombreado devuelto en', int(fix.sum()), 'px')
# 2) borde de abajo de la cinta: primer trazo oscuro que empieza en el renglón 340 o más abajo (columna por columna)
edge = np.full(1568, -1.0)
for x in range(40, 430):
    col = L[340:420, x] < 110
    idx = np.where(col)[0]
    if len(idx): edge[x] = 340 + idx[0] + 5.5                    # el trazo mide ~5 px
ok = edge > 0
xs = np.arange(1568)
edge[~ok] = np.interp(xs[~ok], xs[ok], edge[ok])
edge = cv2.GaussianBlur(edge.reshape(1, -1).astype(np.float32), (1, 0), sigmaX=2.5).ravel()
edge[:44] = 0; edge[414:] = 0                                    # fuera de ahí el borde ya está en la cinta
Y1 = 410
newh = round((Y1 - Y0) * S)
out = np.zeros((newh, cur.shape[1], 4), np.uint8)
out[: cur.shape[0]] = cur
r0 = cur.shape[0]
# renglones nuevos: mapeo exacto renglón → dibujo (misma escala que la cinta)
rows = np.arange(r0, newh)
oy = Y0 + (rows + 0.5) / S - 0.5
ox = (np.arange(cur.shape[1]) + 0.5) / S - 0.5
mx, my = np.meshgrid(ox.astype(np.float32), oy.astype(np.float32))
rgb = cv2.remap(im, mx, my, cv2.INTER_LINEAR)
ed = np.interp(ox, xs, edge)[None, :]
alpha = np.clip((ed - my) * 0.9 + 0.5, 0, 1) * 255
alpha[:, (ox < 44) | (ox > 414)] = 0
out[r0:, :, :3] = rgb
out[r0:, :, 3] = alpha.astype(np.uint8)
cv2.imwrite(OUT, out, [cv2.IMWRITE_WEBP_QUALITY, 90])
cv2.imwrite(OUT.replace('.webp', '.png'), out)
print('cinta', out.shape, 'renglones nuevos', newh - r0, '(debajo de la banda; en la hoja se superpone al cuerpo)')
