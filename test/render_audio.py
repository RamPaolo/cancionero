# Fabrica el audio de una interpretación con notas de piano grabadas de verdad (FluidR3) y algo de ruido
import json, sys, numpy as np, wave, os
plan = json.load(open(sys.argv[1])); out = sys.argv[2]
SR = 48000; base = os.environ.get('SAMPLES', '/tmp/muest/fluid_piano')
cache = {}
def note(m):
    if m not in cache:
        p = os.path.join(base, '%d.f32' % m)
        cache[m] = np.fromfile(p, dtype=np.float32) if os.path.exists(p) else np.zeros(SR, np.float32)
    return cache[m]
total = int((plan['total'] + 1) * SR)
y = np.zeros(total, np.float32)
beat = float(os.environ.get('BEAT', 0.65))
rng = np.random.default_rng(3)
for ev in plan['plan']:
    t0 = int(ev['t'] * SR); n = int(ev['dur'] * SR)
    # se vuelve a tocar el acorde en cada pulso (como acompaña un pianista)
    k = 0
    while k * beat < ev['dur'] - 0.05:
        st = t0 + int(k * beat * SR)
        ln = min(int(beat * SR * 1.1), t0 + n - st + int(0.08 * SR))
        if ln <= 0: break
        vel = 0.75 + 0.25 * rng.random() if k == 0 else 0.45 + 0.2 * rng.random()
        for i, m in enumerate(ev['notes']):
            if not ev.get('strum') and k > 0 and i == 0: continue   # el bajo solo al empezar el acorde
            s = note(m)
            off = int(i * 0.012 * SR) if ev.get('strum') and k % 2 == 0 else (int((len(ev['notes']) - 1 - i) * 0.010 * SR) if ev.get('strum') else 0)
            seg = np.concatenate([np.zeros(off, np.float32), s[:max(0, ln - off)]]) * vel * (0.9 if i == 0 else 0.6)
            fade = min(len(seg), int(0.06 * SR))
            if fade: seg[-fade:] *= np.linspace(1, 0, fade)
            y[st:st + len(seg)] += seg
        k += 1
y += (rng.standard_normal(total).astype(np.float32) * 0.004)          # ruido de sala
y = y / max(1e-6, np.abs(y).max()) * 0.6
with wave.open(out, 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((y * 32767).astype(np.int16).tobytes())
print('audio', out, round(total / SR, 1), 's')
