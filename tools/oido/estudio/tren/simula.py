# «Presentaciones» simuladas de otras canciones del cancionero, para probar el seguidor en más que las 4 grabaciones reales:
# voz sintética cantando renglón por renglón + guitarra rasgueada con los acordes de la hoja (cada uno en su sílaba)
import sys, json, io, os, wave, numpy as np, scipy.signal as ss, soundfile as sf, warnings
warnings.filterwarnings('ignore'); sys.path[:0] = ['/home/claude/ear/tren', '/home/claude/ear']
from canta import canta, quita_sil, TTS; from acomp import note, OPEN, shape, N as NN, PAT, SR; from mezcla import eq, sala, act
from piper import PiperVoice; from piper.config import SynthesisConfig
S = {s['id']: s for s in json.load(open('/home/claude/ear/songs.json'))}; SAL = os.environ.get('SALIDA', 'sim'); VAR = os.environ.get('VAR') == '1'; os.makedirs(SAL, exist_ok=True)
def nombre(c):
    q = 'm' if (c['root'] + 3) % 12 in c['pcs'] and (c['root'] + 4) % 12 not in c['pcs'] else '7' if (c['root'] + 10) % 12 in c['pcs'] else ''
    return NN[c['root']] + q, c['root'], q
def rasgueo(chs, dur, bpm, rng):
    """chs: [(t, acorde)]"""
    y = np.zeros(int((dur + 4) * SR), np.float32); e8 = 30 / bpm; pat = PAT[rng.integers(5)]; gs = rng.choice(['fluid_guitar_steel', 'musyng_guitar_steel']); k = 0; t = chs[0][0] if chs else 0.2
    while t < dur:
        cur = [c for a, c in chs if a <= t + 0.06]; nm, root, q = nombre(cur[-1] if cur else chs[0][1]); nt = OPEN.get(nm) or shape(root, q == 'm', rng); s = pat[k % 8]
        if rng.random() < 0.5 and nt[0] > 45: nt = [40] + nt                                  # la sexta al aire, como rasguea Paolo
        if s == '1':
            down = k % 2 == 0; sub = nt if down else nt[-3:][::-1]; v = (1.0 if k % 4 == 0 else 0.7) * rng.uniform(0.8, 1.15); a = int(max(0, t + rng.normal(0, 0.008)) * SR)
            for i, m in enumerate(sub):
                w = note(gs, int(m))[:int(e8 * 4 * SR)].copy() * v; f = min(len(w), 1400); w[-f:] *= np.linspace(1, 0, f); o = a + int(i * 0.009 * SR); y[o:o + len(w)] += w[:max(0, len(y) - o)]
            r = rng.normal(0, 1, 1400).astype(np.float32) * np.exp(-np.arange(1400) / 260); r = ss.lfilter(*ss.butter(2, [1500, 7000], 'band', fs=SR), r); y[a:a + 1400] += r.astype(np.float32) * v * 0.08
        t += e8; k += 1
    return y
if __name__ == '__main__':
    seed, snr = int(sys.argv[1]), float(sys.argv[2]); rng = np.random.default_rng(seed); ids = sys.argv[3].split(','); V = [f[:-5] for f in sorted(os.listdir(TTS)) if f.endswith('.onnx')]; TR = json.load(open(SAL + '/truth.json')) if os.path.exists(SAL + '/truth.json') else {}
    for sid in ids:
        s = S[sid]; seq = []; par = []
        for o, bid in enumerate(s['order']):
            b = next(x for x in s['blocks'] if x['id'] == bid); grp = []
            for li in b['lines']:
                l = s['lines'][li]
                if l['type'] != 'lyric' or not l['ph']: continue
                grp.append(li)
                if l.get('rep', 1) > 1: seq += [g for _ in range(l['rep']) for g in grp]; grp = []
            seq += grp; par.append(len(seq))
        if VAR:                       # como en vivo: a veces repiten una parte, o vuelven al coro, o empiezan por otra parte
            P0 = [0] + par; partes = [seq[a:b] for a, b in zip(P0, P0[1:]) if b > a]; k = 0 if rng.random() < 0.7 else int(rng.integers(len(partes))); seq = []
            while len(seq) < 18 and k < len(partes):
                seq += partes[k][:8]; u = rng.random(); k = k + 1 if u < 0.65 else k if u < 0.85 else int(rng.integers(len(partes)))
        seq = seq[:18 if VAR else 16]; bpm = rng.uniform(84, 132); beat = 60 / bpm; med = np.median([len(s['lines'][q]['ph']) for q in seq]); base = 8 * beat
        while base < 3.4: base *= 2
        while base > 6.5: base /= 2
        v = PiperVoice.load(TTS + V[rng.integers(len(V))] + '.onnx'); t = 1.2 + rng.uniform(0, 1.5); segs = []; chs = []; t0 = t; voz = np.zeros(int(200 * 16000), np.float32); cen = rng.uniform(115, 260)
        if VAR:                       # introducción: la guitarra sola con los acordes del primer renglón o dos
            for li in seq[:int(rng.integers(1, 3))]:
                ch = s['lines'][li]['ch'] or [c for l in s['lines'] for c in l.get('ch', [])][:1]
                for q, c in enumerate(ch): chs.append((t + base * q / len(ch), c))
                t += base
        for li in seq:
            l = s['lines'][li]; P = l['ph']; r = len(P) / med; D = base * (0.5 if r < 0.55 else 1 if r < 1.7 else 2)
            buf = io.BytesIO()
            with wave.open(buf, 'wb') as w: v.synthesize_wav(' '.join(l['text'].split()), w, syn_config=SynthesisConfig(length_scale=1.05))
            buf.seek(0)
            with wave.open(buf) as z: sr = z.getframerate(); x = np.frombuffer(z.readframes(z.getnframes()), np.int16) / 32768.0
            x = quita_sil(x, sr); x = ss.resample_poly(x, 320, 441) if sr == 22050 else x; y = canta(x, 16000, rng, dur=float(np.clip(D * rng.uniform(0.72, 0.9), len(x) / 16000 * 0.9, D * 0.97)), center=cen); y = y / (act(y)); a = int(t * 16000); voz[a:a + len(y)] += y; d = len(y) / 16000
            n = len(P)
            for c in l['ch']:
                j = next((q for q, p in enumerate(P) if p['i'] >= c['i']), n); chs.append((t + (j / n * d if j < n else d + 0.05), c))
            segs.append({'line': li, 's': round(t, 2), 'e': round(t + d, 2)}); t += D * rng.normal(1, 0.015)
        dur = t + 1.5; g = rasgueo(chs, dur, bpm, rng) if chs else np.zeros(int((dur + 4) * SR), np.float32); n = int(dur * SR); vz = ss.resample_poly(voz[:int(dur * 16000)], 3, 1)[:n]; vz = np.pad(vz, (0, n - len(vz))); vz = np.convolve(vz, [1.0])
        g = g[:n]; x = vz * 10 ** (snr / 20) + (g / act(g) if chs else 0); x = x + rng.normal(0, 0.004, n); x = np.tanh(x / np.abs(x).max() * 1.6) * 0.95
        sf.write(f'{SAL}/{sid}_48.wav', x.astype(np.float32), SR, subtype='PCM_16'); sf.write(f'{SAL}/{sid}.wav', ss.resample_poly(x, 1, 3).astype(np.float32), 16000, subtype='PCM_16'); TR[sid] = {'song': sid, 'segs': segs}
        print(sid, s['title'][:30], len(segs), 'renglones', round(dur), 's', round(bpm), 'bpm', len({c[1]['c'] for c in chs}), 'acordes', flush=True); json.dump(TR, open(SAL + '/truth.json', 'w'))
