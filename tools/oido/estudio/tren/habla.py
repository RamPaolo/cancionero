# Habla peruana (OpenSLR 73, CC BY-SA 4.0) → 16 kHz, sin silencios largos, con fonemas
import zipfile, io, numpy as np, soundfile as sf, scipy.signal as ss, json, subprocess, sys
D = '/home/claude/ear/data/'; W = []; M = []; off = 0; tx = {}
for s in ('female', 'male'):
    for l in open(D + f'pe_{s}.tsv', encoding='utf8'):
        p = l.rstrip('\n').split('\t'); tx[p[0].strip()] = (p[-1].strip(), s)
open('/tmp/tx.tsv', 'w').write('\n'.join(k + '\t' + v[0] for k, v in tx.items()))
subprocess.run(['node', '/home/claude/ear/tren/g2p_lote.mjs', '/tmp/tx.tsv', '/tmp/tx.json'], check=True); PH = json.load(open('/tmp/tx.json'))
for s in ('female', 'male'):
    Z = zipfile.ZipFile(D + f'es_pe_{s}.zip')
    for n in Z.namelist():
        if not n.endswith('.wav'): continue
        k = n.split('/')[-1][:-4]
        if k not in PH: continue
        x, sr = sf.read(io.BytesIO(Z.read(n)), dtype='float32'); x = x if x.ndim == 1 else x.mean(1); x = ss.resample_poly(x, 1, sr // 16000) if sr != 16000 else x
        e = np.sqrt(np.convolve(x ** 2, np.ones(400) / 400, 'same')); i = np.nonzero(e > max(0.004, e.max() * 0.03))[0]
        if not len(i): continue
        x = x[max(0, i[0] - 1600):i[-1] + 2400]; x = x / (np.abs(x).max() + 1e-6) * 0.5
        W.append((x * 32767).astype(np.int16)); M.append({'o': off, 'n': len(x), 'ph': PH[k], 'v': k[:9]}); off += len(x)
np.save('/home/claude/ear/prep/habla.npy', np.concatenate(W)); json.dump(M, open('/home/claude/ear/prep/habla.json', 'w')); print(len(M), 'frases', round(off / 16000 / 3600, 2), 'h', len({m['v'] for m in M}), 'voces')
