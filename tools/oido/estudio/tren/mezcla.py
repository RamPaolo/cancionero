# Fabrica ejemplos: voz (hablada, cantada sintética, la de Paolo) + guitarra/piano encima, como llega al celular
import numpy as np, json, scipy.signal as ss, os
P = '/home/claude/ear/prep/'
def rs(x, r):
    """cambia velocidad y tono juntos (r > 1: más rápido y agudo)"""
    n = max(8, int(len(x) / r)); return np.interp(np.arange(n) * r, np.arange(len(x)), x).astype(np.float32)
def act(x):
    k = len(x) // 800
    if k < 2: return float(np.sqrt((x ** 2).mean()) + 1e-9)
    e = (x[:k * 800].reshape(k, 800) ** 2).mean(1); e = np.sort(e)[k // 2:]; return float(np.sqrt(e.mean()) + 1e-9)
def eq(x, rng, hp=(60, 220), g=8, n=2):
    sos = [ss.butter(1, rng.uniform(*hp), 'high', fs=16000, output='sos')]
    for _ in range(n):
        f = np.exp(rng.uniform(np.log(150), np.log(6500))); q = rng.uniform(0.5, 2); A = 10 ** (rng.uniform(-g, g) / 40); w = 2 * np.pi * f / 16000; al = np.sin(w) / (2 * q)
        b = np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]); a = np.array([1 + al / A, -2 * np.cos(w), 1 - al / A]); sos.append(np.r_[b / a[0], a / a[0]][None])
    return ss.sosfilt(np.concatenate(sos), x).astype(np.float32)
def sala(x, rng):
    rt = rng.uniform(0.12, 0.55); n = int(rt * 16000); t = np.arange(n) / 16000; h = rng.normal(0, 1, n) * np.exp(-6.9 * t / rt); h[:int(0.002 * 16000)] = 0; h *= rng.uniform(0.1, 0.9) / (np.sqrt((h ** 2).sum()) + 1e-9); h[0] = 1
    return ss.fftconvolve(x, h.astype(np.float32))[:len(x)].astype(np.float32)
def iglesia(rng, lejos):
    """eco de iglesia o de salón grande (respuesta al impulso): cola larga que se apaga antes en los agudos. lejos: 0 (cerca) a 1"""
    rt = float(np.exp(rng.uniform(np.log(0.7), np.log(3.2)))); n = int(rt * 1.05 * 16000); t = np.arange(n) / 16000; h = np.zeros(n, np.float32)
    for lo, hi, k in ((60, 700, rng.uniform(1, 1.3)), (700, 2500, 1.0), (2500, 7500, rng.uniform(0.4, 0.8))): h += (ss.sosfilt(ss.butter(1, [lo, hi], 'band', fs=16000, output='sos'), rng.normal(0, 1, n)) * np.exp(-6.9 * t / (rt * k))).astype(np.float32)
    h[:int(rng.uniform(0.004, 0.03) * 16000)] = 0; drr = rng.uniform(4, 12) - 11 * lejos; h *= 10 ** (-drr / 20) / (np.sqrt((h ** 2).sum()) + 1e-9); h[0] = 1; return h
class Mezcla:
    def __init__(s, mios, guits, seed=0):
        s.rng = np.random.default_rng(seed); L = lambda f: np.load(P + f, mmap_mode='r')
        s.habla = (L('habla.npy'), json.load(open(P + 'habla.json'))); s.canto = (L('canto.npy'), json.load(open(P + 'canto.json')))
        s.hc = (L('hablac.npy'), json.load(open(P + 'hablac.json'))) if os.path.exists(P + 'hablac.json') else None
        M = json.load(open(P + 'mio.json')); s.mio = {f: (np.load(P + f'mio_{f}.npy'), M[f]) for f in mios}; s.guit = [L(f'guit_{f}.npy') for f in guits]
        s.gs = L('guitarset.npy'); s.ac = L('acomp.npy')
        by = {}
        for i, m in enumerate(s.canto[1]): by.setdefault(m['s'], {}).setdefault(m['l'], []).append(i)
        s.by = by; s.sid = list(by)
    def it(s, src, i): m = src[1][i]; return src[0][m['o']:m['o'] + m['n']].astype(np.float32) / 32768, m['ph']
    def coro(s, y, p, L, sid, li, prob=0.4):
        """suma 1 a 4 voces más cantando el MISMO renglón (li) en y[p:p+L], como cuando canta el grupo"""
        r = s.rng; c = s.by.get(sid, {}).get(li)
        if not c or r.random() > prob: return
        gentio = r.random() < 0.35                       # una asamblea: más voces, más lejos y cada una a su tiempo
        for _ in range(int(r.integers(3, 8)) if gentio else int(r.integers(1, 5))):
            x, _ph = s.it(s.canto, c[r.integers(len(c))]); q = len(x) / L
            if q < 0.6 or q > 1.7: continue
            x = rs(x, q); x = x / act(x) * 10 ** ((r.uniform(-15, -5) if gentio else r.uniform(-12, -2)) / 20); x = eq(x, r, g=6, n=1) if r.random() < 0.5 else x; o = p + int((abs(r.normal(0.09, 0.08)) if gentio else r.normal(0.03, 0.05)) * 16000); a = max(0, -o); o = max(0, o); m = min(len(x) - a, len(y) - o)
            if m > 800: y[o:o + m] += x[a:a + m] * s._niv
    def voz(s, n):
        """pista de voz de n muestras y sus fonemas"""
        r = s.rng; u = r.random(); y = np.zeros(n, np.float32); ph = []; p = int(r.uniform(0, 0.9) * 16000)
        if u < 0.34 and s.mio:
            f = list(s.mio)[r.integers(len(s.mio))]; x, seg = s.mio[f]; k = r.integers(len(seg)); sp = float(np.exp(r.uniform(-0.14, 0.14)))
            while k < len(seg):
                g = seg[k]; nx = seg[k + 1]['s'] if k + 1 < len(seg) else g['e'] + 0.4; a = max(0, int((g['s'] - 0.12) * 16000)); b = int(min(g['e'] + 0.2, nx - 0.02) * 16000); q = rs(x[a:b].astype(np.float32) / 32768, sp)
                if p + len(q) > n: break
                s._niv = act(q); y[p:p + len(q)] += q; i0, i1 = int(0.12 * 16000 / sp), int((g['e'] - g['s'] + 0.12) * 16000 / sp); s.coro(y, p + i0, max(1600, i1 - i0), g.get('so'), g['li']); ph += g['ph']; p += int((nx - g['s']) * 16000 / sp); k += 1
            if ph: return y / (act(y[y != 0] if (y != 0).any() else y)), ph
            p = 4000
        kind = 'canto' if u < 0.74 else 'habla'
        if kind == 'canto':
            sid = s.sid[r.integers(len(s.sid))]; ls = sorted(s.by[sid]); k = r.integers(len(ls)); sp = float(np.exp(r.uniform(-0.12, 0.12))); tries = 0
            while tries < 8:
                c = s.by[sid][ls[k % len(ls)]]; x, q = s.it(s.canto, c[r.integers(len(c))]); x = rs(x, sp)
                if p + len(x) > n: 
                    tries += 4; k += 1; continue
                s._niv = act(x); y[p:p + len(x)] += x; s.coro(y, p, len(x), sid, ls[k % len(ls)]); ph += q; p += len(x) + int(r.choice([0.03, 0.1, 0.4, 1.0]) * r.uniform(0.3, 1.5) * 16000); k += 1 if r.random() < 0.8 else r.integers(1, 9); tries += 0
                if r.random() < 0.06: break
        else:
            src = s.hc if s.hc is not None and r.random() < 0.6 else s.habla; sp = float(np.exp(r.uniform(-0.16, 0.12))); tries = 0
            while tries < 5:
                x, q = s.it(src, r.integers(len(src[1]))); x = rs(x, sp)
                if p + len(x) > n: tries += 1; continue
                y[p:p + len(x)] += x; ph += q; p += len(x) + int(r.uniform(0.1, 1.0) * 16000)
        z = y[y != 0]; return (y / act(z) if len(z) else y), ph
    def fondo(s, n):
        r = s.rng; u = r.random(); src = s.guit[r.integers(len(s.guit))] if (u < 0.45 and s.guit) else s.gs if u < 0.66 else s.ac; sp = float(np.exp(r.uniform(-0.2, 0.2))); m = int(n * sp) + 8
        if len(src) <= m: src = np.concatenate([src, src, src])
        a = r.integers(0, len(src) - m); x = rs(src[a:a + m].astype(np.float32) / 32768, sp)[:n]; x = np.pad(x, (0, n - len(x)))
        if r.random() < 0.6: x = eq(x, r)
        return x / act(x)
    def ejemplo(s, n):
        r = s.rng; sil = r.random() < 0.05
        v, ph = (np.zeros(n, np.float32), []) if sil else s.voz(n); ig = False
        seco = v
        if not sil:
            if r.random() < 0.7: v = eq(v, r, g=7)
            ig = r.random() < 0.38; h = None
            if ig: h = iglesia(r, r.uniform(0, 1)); v = ss.fftconvolve(v, h)[:n].astype(np.float32)
            elif r.random() < 0.6: v = sala(v, r)
        # ¿hay alguien cantando en cada cuadro de 40 ms? (para saber cuándo es solo guitarra)
        k = n // 640; e = np.sqrt((seco[:k * 640].reshape(k, 640) ** 2).mean(1)); hay = e > 0.09; hay = hay | np.r_[hay[1:], False] | np.r_[False, hay[:-1]]
        u = r.random()
        if u < 0.13 and not sil: x = v
        else:
            snr = r.uniform(-18, -5) if u < 0.72 else r.uniform(-5, 8); f = s.fondo(n)
            if ig: f = ss.fftconvolve(f, iglesia(r, r.uniform(0, 0.5)))[:n].astype(np.float32); f = f / act(f); snr = max(snr, -14)      # en la iglesia todo suena con eco
            x = v * 10 ** (snr / 20) + f
            if r.random() < 0.12:                                      # gente que habla cerca, bajito
                q, _q = s.it(s.habla, r.integers(len(s.habla[1]))); q = q[:n]; o = int(r.integers(0, max(1, n - len(q)))); x[o:o + len(q)] += q / act(q) * 10 ** ((snr + r.uniform(-16, -7)) / 20)
        x = x + r.normal(0, 1, n).astype(np.float32) * 10 ** (r.uniform(-60, -32) / 20) * act(x)
        if r.random() < 0.5: x = eq(x, r, hp=(40, 160), g=5, n=1)
        pk = np.abs(x).max() + 1e-9
        if r.random() < 0.3: x = np.tanh(x / pk * r.uniform(1, 4)); pk = np.abs(x).max()          # micrófono saturado
        return (x / pk * 10 ** (r.uniform(-18, -0.5) / 20)).astype(np.float32), ph, hay.astype(np.float32)
if __name__ == '__main__':
    import time, soundfile as sf
    m = Mezcla(['vf1', 'vf2', 'vaA'], ['vf1', 'vf2'], 1); t = time.time(); L = []
    for k in range(30): x, ph, hay = m.ejemplo(160000); L.append(len(ph)); sf.write(f'/tmp/ej{k}.wav', x, 16000) if k < 6 else None
    print('ms por ejemplo', (time.time() - t) / 30 * 1000, L)
