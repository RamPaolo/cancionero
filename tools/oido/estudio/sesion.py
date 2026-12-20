# Sesiones simuladas como un sábado: canciones de una lista en cualquier orden (y alguna que no está), con voz sintética cantando y guitarra
# rasgueada con los acordes de la hoja. Con saltos de parte, repeticiones, entradas por el coro y casi sin pausa entre canciones.
#   python3 sesion.py semilla salida n_sesiones snr ids,ids…
import sys, json, io, os, wave, numpy as np, scipy.signal as ss, soundfile as sf, warnings
warnings.filterwarnings('ignore'); sys.path[:0] = ['/home/claude/ear/tren', '/home/claude/ear']
from canta import canta, quita_sil, TTS; from mezcla import act; from simula import nombre, rasgueo, SR
from piper import PiperVoice; from piper.config import SynthesisConfig
S = {s['id']: s for s in json.load(open('/home/claude/ear/songs.json'))}; PV = {}
def partes(s):
    out = []
    for bid in s['order']:
        b = next(x for x in s['blocks'] if x['id'] == bid); seq = []; grp = []
        for li in b['lines']:
            l = s['lines'][li]
            if l['type'] != 'lyric' or not l['ph']: continue
            grp.append(li)
            if l.get('rep', 1) > 1: seq += [g for _ in range(l['rep']) for g in grp]; grp = []
        seq += grp
        while seq: out.append(seq[:6]); seq = seq[6:]
    return out
def frase(v, txt, dur, cen, rng):
    b = io.BytesIO()
    with wave.open(b, 'wb') as w: PV[v].synthesize_wav(txt, w, syn_config=SynthesisConfig(length_scale=1.05))
    b.seek(0)
    with wave.open(b) as z: sr = z.getframerate(); x = np.frombuffer(z.readframes(z.getnframes()), np.int16) / 32768.0
    x = quita_sil(x, sr); x = ss.resample_poly(x, 320, 441) if sr == 22050 else x
    y = canta(x, 16000, rng, dur=float(np.clip(dur, len(x) / 16000 * 0.9, 12)), center=cen); return y / act(y)
if __name__ == '__main__':
    seed, SAL, N, snr, ids = int(sys.argv[1]), sys.argv[2], int(sys.argv[3]), float(sys.argv[4]), sys.argv[5].split(','); os.makedirs(SAL, exist_ok=True); rng = np.random.default_rng(seed); V = [f[:-5] for f in sorted(os.listdir(TTS)) if f.endswith('.onnx')]
    TR = json.load(open(SAL + '/truth.json')) if os.path.exists(SAL + '/truth.json') else {}; pool = []
    for q in range(N):
        v = V[(seed + q) % len(V)]
        if v not in PV: PV[v] = PiperVoice.load(TTS + v + '.onnx')
        nm = f's{seed:02d}{q:02d}'; t = 1.0; segs = []; tramos = []; voz = np.zeros(16000 * 400, np.float32); cen = rng.uniform(115, 250); k = int(rng.integers(4, 6))
        while len(pool) < k: pool += list(rng.permutation(ids))
        canc = pool[:k]; pool = pool[k:]
        for sid in canc:
            s = S[sid]; P = partes(s); seq = []; i = 0 if rng.random() < 0.75 else int(rng.integers(len(P)))
            for _ in range(int(rng.integers(1, 3)) if len(P) > 1 else 1):
                seq += P[i]; u = rng.random(); i = min(len(P) - 1, i + 1) if u < 0.6 else i if u < 0.75 else int(rng.integers(len(P)))
            seq = seq[:9]; bpm = rng.uniform(88, 132); beat = 60 / bpm; med = np.median([len(s['lines'][x]['ph']) for x in seq]); base = 8 * beat
            while base < 3.2: base *= 2
            while base > 6: base /= 2
            chs = []; t0 = t
            if rng.random() < 0.5:                                         # un compás o dos de guitarra antes de cantar
                for c in (s['lines'][seq[0]]['ch'] or [])[:2]: chs.append((t, c)); t += base / 2
            for li in seq:
                l = s['lines'][li]; ph = l['ph']; r = len(ph) / med; D = base * (0.5 if r < 0.55 else 1 if r < 1.7 else 2); y = frase(v, ' '.join(l['text'].split()), D * rng.uniform(0.74, 0.92), cen, rng); a = int(t * 16000); voz[a:a + len(y)] += y; d = len(y) / 16000; n = len(ph)
                for c in l['ch']: j = next((z for z, p in enumerate(ph) if p['i'] >= c['i']), n); chs.append((t + (j / n * d if j < n else d + 0.05), c))
                segs.append({'line': li, 's': round(t, 2), 'e': round(t + d, 2), 'song': sid}); t += max(D, d + 0.05)
            tramos.append((t0, t, chs, bpm)); t += rng.choice([0.0, 0.3, 1.5])
        dur = t + 1; n = int(dur * SR); g = np.zeros(n + SR * 6, np.float32)
        for a, b, chs, bpm in tramos:
            if not chs: continue
            y = rasgueo([(x - a, c) for x, c in chs], b - a, bpm, rng); y = y[:int((b - a + 0.6) * SR)]; o = int(a * SR); g[o:o + len(y)] += y / act(y)
        g = g[:n]; vz = ss.resample_poly(voz[:int(dur * 16000)], 3, 1)[:n]; vz = np.pad(vz, (0, n - len(vz))); x = vz * 10 ** (snr / 20) + g + rng.normal(0, 0.004, n); x = np.tanh(x / np.abs(x).max() * 1.6) * 0.95
        sf.write(f'{SAL}/{nm}_48.wav', x.astype(np.float32), SR, subtype='PCM_16'); TR[nm] = {'song': canc[0], 'segs': segs, 'dur': round(dur, 1)}; json.dump(TR, open(SAL + '/truth.json', 'w')); print(nm, v, ' '.join(canc), round(dur), 's', flush=True)
