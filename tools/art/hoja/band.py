import numpy as np, cv2, time, sys
im = cv2.imread('model.jpg')
H0 = 232
band = im[0:H0].copy()
b, g, r = [band[:, :, i].astype(int) for i in range(3)]
red = (r > 150) & (r - g > 45) & (r - b > 40)
mask = (~red).astype(np.uint8) * 255
# a bit of growth to catch antialiased edges of the letters
mask = cv2.dilate(mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
# isolated red specks inside letters count as mask too: close small holes
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
cv2.imwrite('band_mask.png', mask)
print('mask frac', (mask > 0).mean())
t = time.time()
telea = cv2.inpaint(band, mask, 6, cv2.INPAINT_TELEA)
print('telea', time.time() - t); cv2.imwrite('band_telea.png', telea)
t = time.time()
out = np.zeros_like(band)
inv = (255 - mask)  # xphoto expects mask of KNOWN pixels (non-zero = valid)
cv2.xphoto.inpaint(band, inv, out, cv2.xphoto.INPAINT_SHIFTMAP)
print('shiftmap', time.time() - t); cv2.imwrite('band_shift.png', out)
