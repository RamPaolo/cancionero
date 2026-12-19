# GuitarSet (CC BY 4.0): guitarra acústica real → 16 kHz
import zipfile, io, numpy as np, soundfile as sf, scipy.signal as ss
Z = zipfile.ZipFile('/home/claude/ear/data/guitarset.zip'); W = []; n = 0
for f in sorted(Z.namelist()):
    if not f.endswith('.wav'): continue
    comp = '_comp_' in f
    if not comp and hash(f) % 3: continue        # sobre todo acompañamiento (rasgueo), un tercio de los solos
    x, sr = sf.read(io.BytesIO(Z.read(f)), dtype='float32'); x = ss.resample_poly(x, 160, 441).astype(np.float32); x = x / (np.abs(x).max() + 1e-6) * 0.6; W.append((x * 32767).astype(np.int16)); n += 1
W = np.concatenate(W); np.save('/home/claude/ear/prep/guitarset.npy', W); print(n, round(len(W) / 16000 / 60, 1), 'min')
