# Canto sintético: lee renglones del cancionero (u otros textos) con voces en castellano y los «canta» (alarga las vocales, melodía, vibrato)
import sys, json, io, wave, numpy as np, pyworld as pw, warnings, time, os
warnings.filterwarnings('ignore')
import scipy.signal as ss
TTS = '/home/claude/ear/tts/'
def quita_sil(x, sr, th=0.01):
    k = int(sr * 0.01); e = np.sqrt(np.convolve(x ** 2, np.ones(k) / k, 'same')); i = np.nonzero(e > th)[0]
    return x[max(0, i[0] - k):i[-1] + 2 * k] if len(i) else x
def canta(x, sr, rng, dur=None, stretch=None, center=None, cant=1.0):
    """x: voz hablada (float64). Devuelve voz cantada a 16 kHz"""
    fp = 5.0; x = np.ascontiguousarray(x.astype(np.float64))
    f0, t = pw.dio(x, sr, frame_period=fp, f0_floor=65, f0_ceil=500); f0 = pw.stonemask(x, f0, t, sr)
    sp = pw.cheaptrick(x, f0, t, sr); ap = pw.d4c(x, f0, t, sr); v = f0 > 0
    v = ss.medfilt(v.astype(float), 5) > 0.5
    n0 = len(f0); med = np.median(f0[f0 > 0]) if (f0 > 0).any() else 150.0
    e = sp.sum(1); e = e / (np.percentile(e, 95) + 1e-12)
    w = np.where(v, 0.35 + np.minimum(1, e), 0.12)          # se alarga lo sonoro y fuerte (las vocales)
    # distinto largo por sílaba
    seg = np.cumsum(rng.random(n0) < 0.035); lg = rng.lognormal(0, 0.55, seg.max() + 1); w = w * lg[seg]
    n1 = int(n0 * stretch) if dur is None else int(dur * 1000 / fp); n1 = max(n1, int(n0 * 0.8))
    d = 1 + w * (n1 - n0) / w.sum() if n1 > n0 else np.full(n0, n1 / n0)
    pos = np.concatenate([[0], np.cumsum(d)]); src = np.clip(np.searchsorted(pos, np.arange(len(pos) and int(pos[-1])) + 0.5) - 1, 0, n0 - 1); n1 = len(src)
    f = f0[src].copy(); vn = v[src]
    c = center if center is not None else med * 2 ** rng.uniform(-0.15, 0.5)
    root = 69 + 12 * np.log2(c / 440); scale = np.array([0, 2, 4, 5, 7, 9, 11]) if rng.random() < 0.7 else np.array([0, 2, 3, 5, 7, 8, 10])
    tonic = rng.integers(12); notes = [m for m in range(int(root) - 8, int(root) + 9) if (m - tonic) % 12 in scale]
    cur = min(range(len(notes)), key=lambda i: abs(notes[i] - root)); i = 0; prev = notes[cur]; note_len = rng.uniform(0.22, 0.6)
    vib = rng.uniform(0, 0.5); vr = rng.uniform(4.8, 6.3); det = rng.normal(0, 0.12)
    out = np.zeros(n1)
    while i < n1:
        if not vn[i]: i += 1; continue
        j = i; L = int(note_len * 1000 / fp * rng.choice([1, 1, 1, 2]))
        while j < n1 and vn[j] and j - i < L: j += 1
        cur = int(np.clip(cur + rng.choice([-2, -1, -1, 0, 0, 1, 1, 2, 3]), 0, len(notes) - 1)); nt = notes[cur]
        el = np.arange(j - i) * fp / 1000; g = np.minimum(1, el / 0.06); m = prev + (nt - prev) * g + det + np.where(el > 0.25, vib * np.sin(2 * np.pi * vr * el) * np.minimum(1, (el - 0.25) * 4), 0)
        out[i:j] = 440 * 2 ** ((m - 69) / 12); prev = nt; i = j
    if cant < 1: 
        ok = (out > 0) & (f > 0); out[ok] = np.exp(cant * np.log(out[ok]) + (1 - cant) * np.log(f[ok]))
    y = pw.synthesize(out, np.ascontiguousarray(sp[src]), np.ascontiguousarray(ap[src]), sr, fp)
    if sr != 16000: y = ss.resample_poly(y, 16000, sr) if sr % 100 == 0 else y
    return y.astype(np.float32)
if __name__ == '__main__':
    from piper import PiperVoice
    from piper.config import SynthesisConfig
    seed = int(sys.argv[1]); nvar = int(sys.argv[2]); outp = sys.argv[3]; tlim = float(sys.argv[4])
    rng = np.random.default_rng(seed); S = json.load(open('/home/claude/ear/songs.json')); L = {}
    for s in S:
        for i, l in enumerate(s['lines']):
            if l.get('ph') and len(l['ph']) >= 3: L.setdefault(' '.join(l['text'].split()), (s['id'], i, [p['p'] for p in l['ph']]))
    L = list(L.items()); print(len(L), 'renglones distintos', flush=True)
    V = [f[:-5] for f in sorted(os.listdir(TTS)) if f.endswith('.onnx')]; P = {}
    jobs = [(k, q) for q in range(nvar) for k in range(len(L))]; o = []; rng.shuffle(jobs)
    W = []; M = []; off = 0; t0 = time.time()
    for n, (k, q) in enumerate(jobs):
        if time.time() - t0 > tlim: break
        tx, (sid, li, ph) = L[k]; vn = V[rng.integers(len(V))]
        if vn not in P: P[vn] = PiperVoice.load(TTS + vn + '.onnx')
        v = P[vn]; spk = int(rng.integers(v.config.num_speakers)) if v.config.num_speakers > 1 else None
        buf = io.BytesIO()
        with wave.open(buf, 'wb') as w: v.synthesize_wav(tx, w, syn_config=SynthesisConfig(speaker_id=spk, length_scale=float(rng.uniform(0.95, 1.25)), noise_scale=0.6, noise_w_scale=0.8))
        buf.seek(0)
        with wave.open(buf) as r: sr = r.getframerate(); x = np.frombuffer(r.readframes(r.getnframes()), np.int16) / 32768.0
        x = quita_sil(x, sr)
        if len(x) < sr * 0.3: continue
        if sr != 16000: x = ss.resample_poly(x, 320, 441) if sr == 22050 else x; sr = 16000
        rate = rng.uniform(0.11, 0.24); dur = np.clip(len(ph) * rate, len(x) / sr * 1.0, 9)
        y = canta(x, sr, rng, dur=dur, cant=rng.choice([1.0, 1.0, 0.7]))
        y = y / (np.abs(y).max() + 1e-6) * 0.5
        W.append((y * 32767).astype(np.int16)); M.append({'o': off, 'n': len(y), 'ph': ph, 'v': vn, 's': sid, 'l': li}); off += len(y)
        if n % 200 == 0: print(n, round(off / 16000 / 60, 1), 'min', round(time.time() - t0), 's', flush=True)
    np.save(outp + '.npy', np.concatenate(W)); json.dump(M, open(outp + '.json', 'w')); print('fin', len(M), round(off / 16000 / 3600, 2), 'h', flush=True)
