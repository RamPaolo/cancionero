# Acompañamientos para mezclar con las voces: rasgueos de guitarra (muestras grabadas), piano, bombo, palmas, pandereta
import sys, os, json, numpy as np, scipy.signal as ss, time
SR = 48000; MUE = '/tmp/muest/'; _c = {}
def note(s, m):
    k = (s, m)
    if k not in _c:
        p = f'{MUE}{s}/{m}.f32'; _c[k] = np.fromfile(p, np.float32) if os.path.exists(p) else np.zeros(SR // 4, np.float32)
    return _c[k]
OPEN = {'C': [48, 52, 55, 60, 64], 'D': [50, 57, 62, 66], 'E': [40, 47, 52, 56, 59, 64], 'G': [43, 47, 50, 55, 59, 67], 'A': [45, 52, 57, 61, 64], 'Am': [45, 52, 57, 60, 64], 'Em': [40, 47, 52, 55, 59, 64], 'Dm': [50, 57, 62, 65], 'B7': [47, 51, 57, 59, 66], 'A7': [45, 52, 55, 61, 64], 'D7': [50, 57, 60, 66], 'E7': [40, 47, 50, 56, 59, 64], 'G7': [43, 47, 50, 55, 59, 65]}
def shape(root, minor, rng):
    # cejilla con forma de Mi o de La
    if rng.random() < 0.5:
        b = 40 + (root - 4) % 12; return [b, b + 7, b + 12, b + (15 if minor else 16), b + 19, b + 24]
    b = 45 + (root - 9) % 12; return [b, b + 7, b + 12, b + (15 if minor else 16), b + 19]
N = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
def chord_notes(root, q, rng):
    nm = N[root] + ('m' if q == 'm' else '7' if q == '7' else '')
    if nm in OPEN and rng.random() < 0.85: return OPEN[nm]
    s = shape(root, q == 'm', rng)
    return s
def prog(rng):
    k = rng.integers(12); minor = rng.random() < 0.3
    D = [(0, 'm'), (5, 'm'), (7, ''), (10, ''), (3, ''), (8, '')] if minor else [(0, ''), (5, ''), (7, ''), (9, 'm'), (2, 'm'), (7, '7')]
    w = np.array([4, 2.5, 3, 1.5, 1.2, 1]); w /= w.sum(); out = [(int(k), D[0][1])]
    for _ in range(rng.integers(3, 8)): d = D[rng.choice(6, p=w)]; out.append((int((k + d[0]) % 12), d[1]))
    return out
PAT = ['1-1-1-1-', '1-11-11-', '1-1-11-1', '1--11-1-', '11111111', '1-1111-1', '1---1---', '1-11--11', '--1---1-', '1-x-1-x-', '1x1x1x1x']
def build(rng, dur):
    n = int(dur * SR); y = np.zeros(n + SR * 6, np.float32); bpm = rng.uniform(72, 168); e8 = 30 / bpm; P = prog(rng); bars = rng.choice([1, 1, 2, 2, 4])
    gs = rng.choice(['fluid_guitar_steel', 'fluid_guitar_nylon', 'musyng_guitar_steel'], p=[.45, .2, .35]); ps = rng.choice(['fluid_piano', 'musyng_piano'])
    has_g = rng.random() < 0.85; has_p = (not has_g) or rng.random() < 0.22; has_b = rng.random() < 0.35; has_t = rng.random() < 0.25
    pat = rng.choice(PAT); sw = rng.uniform(0, 0.12) if rng.random() < 0.3 else 0; spread = rng.uniform(0.004, 0.016); ring = rng.uniform(0.8, 3.5); t = rng.uniform(0, 0.5); k = 0; bar = 0; mute = None
    active = []
    while t < dur:
        c = P[(bar // bars) % len(P)]; nt = chord_notes(c[0], c[1], rng); s = pat[k % 8]
        a = int((t + (sw * e8 if k % 2 else 0) + rng.normal(0, 0.006)) * SR); a = max(0, a)
        if has_g and s != '-':
            down = k % 2 == 0; sub = nt if down else nt[-rng.integers(2, 5):][::-1]; v = (1.0 if k % 4 == 0 else 0.75 if down else 0.5) * rng.uniform(0.75, 1.2)
            L = int((0.05 if s == 'x' else ring * e8 * 2) * SR)
            for i, m in enumerate(sub):
                q = note(gs, int(m)); off = a + int(i * spread * SR); w = q[:L] * v * rng.uniform(0.7, 1.15)
                if len(w) < 64: continue
                f = min(len(w), int(0.03 * SR)); w = w.copy(); w[-f:] *= np.linspace(1, 0, f); y[off:off + len(w)] += w[:max(0, len(y) - off)]
            if rng.random() < 0.8:                              # ruido de la uña en las cuerdas
                r = rng.normal(0, 1, int(0.03 * SR)).astype(np.float32) * np.exp(-np.arange(int(0.03 * SR)) / (0.006 * SR)); r = ss.lfilter(*ss.butter(2, [1500, 7000], 'band', fs=SR), r); y[a:a + len(r)] += r.astype(np.float32) * v * rng.uniform(0.02, 0.12)
        if has_p and (k % 2 == 0):
            base = 48 + (c[0] - 0) % 12; tri = [base + 12, base + (15 if c[1] == 'm' else 16), base + 19]
            if k % 8 == 0: tri = [base - 12] + tri
            if k % 4 == 0 or rng.random() < 0.5:
                for m in tri: q = note(ps, int(m)); w = q[:int(e8 * 5 * SR)] * rng.uniform(0.3, 0.6); y[a:a + len(w)] += w[:max(0, len(y) - a)]
        if has_b and (k % 4 == 0 or rng.random() < 0.15):
            L = int(0.35 * SR); tt = np.arange(L) / SR; f0 = rng.uniform(55, 95); b = np.sin(2 * np.pi * f0 * tt * (1 + 0.5 * np.exp(-tt * 40))) * np.exp(-tt * 11) * 0.9; y[a:a + L] += b.astype(np.float32)[:max(0, len(y) - a)]
        if has_t and k % 2 == 1:
            L = int(0.09 * SR); r = ss.lfilter(*ss.butter(2, 4500, 'high', fs=SR), rng.normal(0, 1, L)) * np.exp(-np.arange(L) / (0.02 * SR)) * 0.12; y[a:a + L] += r.astype(np.float32)[:max(0, len(y) - a)]
        t += e8; k += 1
        if k % 8 == 0:
            bar += 1
            if rng.random() < 0.04: t += rng.uniform(0.5, 2)
    y = y[:n]
    # cuerpo de la guitarra / parlante: ecualización al azar
    for _ in range(3):
        f = np.exp(rng.uniform(np.log(90), np.log(5000))); b, a_ = ss.iirpeak(f, rng.uniform(0.6, 3), fs=SR); y = y + (10 ** (rng.uniform(-8, 8) / 20) - 1) * ss.lfilter(b, a_, y)
    y = ss.resample_poly(y, 1, 3); return (y / (np.abs(y).max() + 1e-6) * 0.6).astype(np.float32)
if __name__ == '__main__':
    seed, mins, out = int(sys.argv[1]), float(sys.argv[2]), sys.argv[3]; rng = np.random.default_rng(seed); W = []; t0 = time.time(); tot = 0
    while tot < mins * 60: d = rng.uniform(20, 45); W.append((build(rng, d) * 32767).astype(np.int16)); tot += d
    np.save(out, np.concatenate(W)); print('acompañamientos', round(tot / 60, 1), 'min en', round(time.time() - t0), 's')
