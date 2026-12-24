# SUS grabaciones (mezclas de mez/) como si sonaran en una iglesia: eco, la gente cantando lo mismo detrás y ruido. Para comparar oídos en las condiciones de una misa.
#   python3 iglesia.py mez igl c00,c01,…
import sys, json, os, numpy as np, scipy.signal as ss, soundfile as sf
sys.path[:0] = ['/home/claude/ear/tren', '/home/claude/ear']
from misa import eco; from mezcla import act, rs
A, B, N = sys.argv[1], sys.argv[2], sys.argv[3].split(','); os.makedirs(B, exist_ok=True); T = json.load(open(A + '/truth.json')); rng = np.random.default_rng(42); P = 'prep/'
CW, CM = np.load(P + 'canto.npy', mmap_mode='r'), json.load(open(P + 'canto.json')); by = {}
for i, m in enumerate(CM): by.setdefault((m['s'], m['l']), []).append(i)
O = {}
for n in N:
    x, sr = sf.read(f'{A}/{n}_48.wav', dtype='float32'); t = T[n]; L = len(x); g = np.zeros(L // 3 + 16000 * 8, np.float32); ref = act(ss.resample_poly(x, 1, 3).astype(np.float32))
    for s in t['segs']:
        c0 = by.get((s.get('song') or t['song'], s['line']), []); a, d = int(s['s'] * 16000), max(1600, int((s['e'] - s['s']) * 16000))
        for _ in range(int(rng.integers(3, 7)) if c0 else 0): m = CM[c0[rng.integers(len(c0))]]; y = CW[m['o']:m['o'] + m['n']].astype(np.float32) / 32768; y = rs(y, len(y) / d); y = y / act(y) * ref * 10 ** (rng.uniform(-18, -9) / 20); b = a + int(abs(rng.normal(0.10, 0.09)) * 16000); g[b:b + len(y)] += y[:len(g) - b]
    rt = float(rng.uniform(1.5, 2.8)); X = eco(x, sr, rng, rt, float(rng.uniform(1, 6))); G = ss.resample_poly(eco(g[:L // 3 + 1], 16000, rng, rt, -3), 3, 1)[:L]; z = X + np.pad(G, (0, L - len(G))) + rng.normal(0, ref * 0.02, L); z = z / np.abs(z).max() * 0.9
    sf.write(f'{B}/{n}_48.wav', z.astype(np.float32), sr, subtype='PCM_16'); O[n] = {**t, 'rt': round(rt, 1)}; print(n, round(L / sr), 's eco', round(rt, 1), flush=True)
json.dump(O, open(B + '/truth.json', 'w'))
