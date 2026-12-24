# Misas simuladas para medir sin trampa: iglesia con eco largo, una voz que no se usó para entrenar (tts_prueba), la gente detrás (varias voces
# desfasadas y más bajas), guitarra con los acordes de la hoja y, entre canto y canto, alguien hablando (oraciones, lecturas).
#   python3 misa.py semilla salida n_sesiones snr eco(0-1) ids,ids…      eco 0: reunión en un salón
import sys, json, os, numpy as np, scipy.signal as ss, soundfile as sf, warnings
warnings.filterwarnings('ignore'); sys.path[:0] = ['/home/claude/ear/tren', '/home/claude/ear']
import sesion as Z; from sesion import S, partes, frase, PV; from mezcla import act, rs; from simula import rasgueo, SR
from piper import PiperVoice
TP = '/home/claude/ear/tts_prueba/'
def eco(x, sr, rng, rt, drr):
    """eco de iglesia: cola que se apaga en rt segundos (los agudos antes), directa/eco = drr dB"""
    n = int(rt * 1.1 * sr); t = np.arange(n) / sr; h = np.zeros(n, np.float32)
    for lo, hi, k in ((60, 700, 1.15), (700, 2500, 1.0), (2500, 7500, 0.55)): h += (ss.sosfilt(ss.butter(2, [lo, min(hi, sr * 0.45)], 'band', fs=sr, output='sos'), rng.normal(0, 1, n)) * np.exp(-6.9 * t / (rt * k))).astype(np.float32)
    h[:int(rng.uniform(0.008, 0.025) * sr)] = 0; h *= 10 ** (-drr / 20) / (np.sqrt((h ** 2).sum()) + 1e-9); h[0] = 1
    return ss.fftconvolve(x, h)[:len(x)].astype(np.float32)
if __name__ == '__main__':
    seed, SAL, N, snr, ec, ids = int(sys.argv[1]), sys.argv[2], int(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]), sys.argv[6].split(','); os.makedirs(SAL, exist_ok=True); rng = np.random.default_rng(seed); V = [f[:-5] for f in sorted(os.listdir(TP)) if f.endswith('.onnx')]
    TR = json.load(open(SAL + '/truth.json')) if os.path.exists(SAL + '/truth.json') else {}; pool = []; P = '/home/claude/ear/prep/'
    CW, CM = np.load(P + 'canto.npy', mmap_mode='r'), json.load(open(P + 'canto.json')); by = {}
    for i, m in enumerate(CM): by.setdefault((m['s'], m['l']), []).append(i)
    HW, HM = np.load(P + 'habla.npy', mmap_mode='r'), json.load(open(P + 'habla.json'))
    for q in range(N):
        v = V[(seed + q) % len(V)]
        if v not in PV: PV[v] = PiperVoice.load(TP + v + '.onnx')
        nm = f'{"m" if ec else "r"}{seed:02d}{q:02d}'; t = 1.0; segs = []; tramos = []; voz = np.zeros(16000 * 420, np.float32); gente = np.zeros(16000 * 420, np.float32); habla = np.zeros(16000 * 420, np.float32); cen = rng.uniform(120, 260); k = int(rng.integers(4, 6))
        while len(pool) < k: pool += list(rng.permutation(ids))
        canc = pool[:k]; pool = pool[k:]
        for sid in canc:
            s = S[sid]; PP = partes(s); seq = []; i = 0
            for _ in range(int(rng.integers(1, 3)) if len(PP) > 1 else 1):
                seq += PP[i]; u = rng.random(); i = min(len(PP) - 1, i + 1) if u < 0.65 else i if u < 0.8 else int(rng.integers(len(PP)))
            seq = seq[:9]; bpm = rng.uniform(66, 104) if ec else rng.uniform(88, 132); beat = 60 / bpm; med = np.median([len(s['lines'][x]['ph']) for x in seq]); base = 8 * beat
            while base < 3.4: base *= 2
            while base > 6.6: base /= 2
            chs = []; t0 = t
            if rng.random() < 0.6:
                for c in (s['lines'][seq[0]]['ch'] or [])[:2]: chs.append((t, c)); t += base / 2
            for li in seq:
                l = s['lines'][li]; ph = l['ph']; r = len(ph) / med; D = base * (0.5 if r < 0.55 else 1 if r < 1.7 else 2); y = frase(v, ' '.join(l['text'].split()), D * rng.uniform(0.76, 0.94), cen, rng); a = int(t * 16000); voz[a:a + len(y)] += y; d = len(y) / 16000; n = len(ph)
                c0 = by.get((sid, li), [])
                for _ in range(int(rng.integers(2, 6)) if c0 else 0):                    # la gente: cada uno a su tiempo, más lejos
                    m = CM[c0[rng.integers(len(c0))]]; x = CW[m['o']:m['o'] + m['n']].astype(np.float32) / 32768; x = rs(x, len(x) / len(y)); x = x / act(x) * 10 ** (rng.uniform(-15, -7) / 20); b = a + int(abs(rng.normal(0.10, 0.09)) * 16000); gente[b:b + len(x)] += x
                for c in l['ch']: j = next((z for z, p in enumerate(ph) if p['i'] >= c['i']), n); chs.append((t + (j / n * d if j < n else d + 0.05), c))
                segs.append({'line': li, 's': round(t, 2), 'e': round(t + d, 2), 'song': sid}); t += max(D, d + 0.05)
            tramos.append((t0, t, chs, bpm))
            if rng.random() < (0.7 if ec else 0.35):                                      # hablan entre canto y canto
                t += 1.0; fin = t + rng.uniform(4, 9)
                while t < fin: m = HM[rng.integers(len(HM))]; x = HW[m['o']:m['o'] + m['n']].astype(np.float32) / 32768; x = x / act(x) * 0.9; a = int(t * 16000); habla[a:a + len(x)] += x; t += len(x) / 16000 + 0.3
                t += 0.8
            else: t += rng.choice([0.3, 1.5, 3.0])
        dur = t + 1; n = int(dur * SR); g = np.zeros(n + SR * 6, np.float32)
        for a, b, chs, bpm in tramos:
            if not chs: continue
            y = rasgueo([(x - a, c) for x, c in chs], b - a, bpm, rng); y = y[:int((b - a + 0.6) * SR)]; o = int(a * SR); g[o:o + len(y)] += y / act(y)
        g = g[:n]; m16 = int(dur * 16000); rt = rng.uniform(1.3, 2.8) if ec else 0.35; V1, V2, V3 = voz[:m16], gente[:m16], habla[:m16]
        V1 = eco(V1, 16000, rng, rt, rng.uniform(-1, 6) if ec else 12); V2 = eco(V2, 16000, rng, rt, rng.uniform(-6, 0) if ec else 8); V3 = eco(V3, 16000, rng, rt, rng.uniform(-2, 4) if ec else 12)
        g = eco(g, SR, rng, rt, 9 if ec else 16); vz = ss.resample_poly(V1 + V2 + V3, 3, 1)[:n]; vz = np.pad(vz, (0, n - len(vz)))
        x = vz * 10 ** (snr / 20) + g + rng.normal(0, 0.006, n); x = np.tanh(x / np.abs(x).max() * 1.5) * 0.95
        sf.write(f'{SAL}/{nm}_48.wav', x.astype(np.float32), SR, subtype='PCM_16'); TR[nm] = {'song': canc[0], 'segs': segs, 'dur': round(dur, 1), 'rt': round(rt, 1)}; json.dump(TR, open(SAL + '/truth.json', 'w')); print(nm, v, ' '.join(canc), round(dur), 's eco', round(rt, 1), flush=True)
