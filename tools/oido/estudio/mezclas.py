# Sesiones armadas con SUS grabaciones: se cortan por partes (entre renglón y renglón) y se vuelven a pegar en otro orden,
# como en vivo: vueltas al coro, partes saltadas, repeticiones, y otra canción sin avisar.
#   python3 mezclas.py        → mez/{v00…,c00…}_48.wav + mez/truth.json
import json, os, numpy as np, soundfile as sf
T = json.load(open('truth.json')); SR = 48000; OUT = 'mez'; os.makedirs(OUT, exist_ok=True)
PART = {'mp': [(0, 2), (3, 6), (7, 8), (9, 10), (11, 12)], 'vf1': [(0, 2), (3, 3), (4, 5)], 'vf2': [(0, 3), (4, 7)], 'nh': [(0, 1), (2, 3), (4, 5), (6, 7), (8, 9), (10, 11), (12, 13)],
        'nv': [(0, 1), (2, 3), (4, 5), (6, 7), (8, 9), (10, 11)], 'nv2': [(12, 13), (14, 15), (16, 18), (19, 21)], 'va': [(0, 1), (2, 3), (4, 6), (7, 9), (10, 11), (12, 13), (14, 16)],
        'vaA': [(0, 1), (2, 3), (4, 6), (7, 9), (10, 11), (12, 13), (14, 16)], 'nhA': [(0, 1), (2, 3), (4, 5), (6, 7)]}
SONG = {'mp': 's16', 'vf1': 's15', 'vf2': 's15', 'nh': 's07', 'nv': 's07', 'nv2': 's09', 'va': 's10', 'vaA': 's10', 'nhA': 's07'}
W = {}
def wav(n):
    n = {'nv2': 'nv'}.get(n, n)
    if n not in W: W[n] = sf.read(f'{n}_48.wav', dtype='float32')[0]
    return W[n]
def trozo(n, p):
    """(sonido, segs relativos) de una parte"""
    S = T['nv' if n == 'nv2' else n]['segs']; i, j = PART[n][p]
    a = max(0, (S[i - 1]['e'] + S[i]['s']) / 2 if i else S[i]['s'] - 0.6); a = max(a, S[i]['s'] - 0.8); b = (S[j]['e'] + S[j + 1]['s']) / 2 if j + 1 < len(S) else S[j]['e'] + 0.6; b = min(b, S[j]['e'] + 1.2)
    x = wav(n)[int(a * SR):int(b * SR)]; return x, [{'line': S[k]['line'], 's': S[k]['s'] - a, 'e': S[k]['e'] - a, 'song': SONG[n]} for k in range(i, j + 1)]
def pega(seq):
    y = np.zeros(0, np.float32); segs = []; f = int(0.02 * SR)
    for n, p in seq:
        x, S = trozo(n, p); off = max(0, len(y) - f) / SR
        if len(y) > f: r = np.linspace(0, 1, f, dtype=np.float32); y = np.concatenate([y[:-f], y[-f:] * (1 - r) + x[:f] * r, x[f:]])
        else: y = x.copy()
        segs += [{**s, 's': round(s['s'] + off, 2), 'e': round(s['e'] + off, 2)} for s in S]
    return y, segs
if __name__ == '__main__':
    rng = np.random.default_rng(7); TR = {}
    G = {'s07': [('nh', p) for p in range(7)] + [('nv', p) for p in range(6)], 's15': [('vf1', p) for p in range(3)] + [('vf2', p) for p in range(2)], 's16': [('mp', p) for p in range(5)], 's10': [('va', p) for p in range(7)], 's09': [('nv2', p) for p in range(4)]}
    def vuelta(sid, n, empieza0=True, salto=0.45):
        P = G[sid]; k = 0 if empieza0 else int(rng.integers(len(P))); out = [P[k]]
        while len(out) < n:
            if rng.random() < salto: k2 = int(rng.integers(len(P)))
            else: k2 = k + 1
            if k2 >= len(P): k2 = 0
            k = k2; out.append(P[k])
        return out
    def guarda(nm, seq, extra={}):
        y, S = pega(seq); sf.write(f'{OUT}/{nm}_48.wav', np.clip(y, -1, 1), SR, subtype='PCM_16'); TR[nm] = {'song': S[0]['song'], 'segs': S, 'seq': seq, 'dur': round(len(y) / SR, 1), **extra}
    for q in range(20):                                                   # v: la misma canción con otro orden
        sid = ['s07', 's15', 's16', 's10', 's07'][q % 5]; guarda(f'v{q:02d}', vuelta(sid, int(rng.integers(7, 11)), rng.random() < 0.8))
    for q in range(24):                                                   # c: varias canciones, sin el orden planeado
        ids = list(rng.permutation(['s07', 's15', 's16', 's10', 's09']))[:int(rng.integers(3, 5))]; seq = []
        for s in ids: seq += vuelta(s, int(rng.integers(3, 6)), rng.random() < 0.65, 0.3)
        guarda(f'c{q:02d}', seq)
    for q in range(6):                                                    # a: a capela, con cambio
        seq = []
        for n in (['vaA', 'nhA'] if q % 2 else ['nhA', 'vaA']): seq += [(n, p) for p in sorted(rng.choice(len(PART[n]), int(rng.integers(2, len(PART[n]) + 1)), replace=False))]
        guarda(f'a{q:02d}', seq)
    json.dump(TR, open(OUT + "/truth.json", "w"), default=float); print(len(TR), 'sesiones', round(sum(t['dur'] for t in TR.values()) / 60, 1), 'min')
