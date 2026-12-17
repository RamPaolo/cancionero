import numpy as np, cv2
im = cv2.imread('model.jpg')                      # BGR, 1568x2640
H, W = im.shape[:2]
L = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(int)
B, G, R = [im[:, :, i].astype(int) for i in range(3)]
mx = np.maximum(np.maximum(R, G), B); mn = np.minimum(np.minimum(R, G), B)
sat = mx - mn
dark = (L < 120).astype(np.uint8)
paperish = ((mn > 214) & (sat < 34)) | ((B > 200) & (G > 195) & (R > 150) & (B >= R) & (sat < 90))   # blanco o celeste claro

def flood_bg(x0, y0, x1, y1, seeds, barrier_grow=5, region=None):
    """fondo (papel) conectado a las semillas dentro del recuadro, sin cruzar los trazos oscuros"""
    sub_paper = paperish[y0:y1, x0:x1].astype(np.uint8)
    bar = cv2.dilate(dark[y0:y1, x0:x1], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (barrier_grow, barrier_grow)))
    ok = (sub_paper > 0) & (bar == 0)
    n, lab = cv2.connectedComponents(ok.astype(np.uint8), connectivity=4)
    keep = set(lab[y - y0, x - x0] for (x, y) in seeds if ok[y - y0, x - x0])
    keep.discard(0)
    bg = np.isin(lab, list(keep))
    return bg

def color_to_alpha(bgr, bgmask, soft=None):
    """GIMP «color a alfa» con blanco, solo en el fondo; el resto opaco. Devuelve BGRA"""
    f = bgr.astype(np.float32)
    a = (255 - f.min(axis=2)) / 255.0
    a = np.clip(a * 1.08, 0, 1)                     # el papel casi blanco queda del todo transparente
    a[a < 0.035] = 0
    out = np.zeros(bgr.shape[:2] + (4,), np.float32)
    safe = np.maximum(a, 1e-3)[..., None]
    col = (f - 255 * (1 - a[..., None])) / safe
    col = np.clip(col, 0, 255)
    out[..., :3] = np.where(bgmask[..., None], col, f)
    out[..., 3] = np.where(bgmask, a * 255, 255)
    return out.astype(np.uint8)

if __name__ == '__main__':
    print('ok')
