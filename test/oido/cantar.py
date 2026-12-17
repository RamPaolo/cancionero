# Fabrica el AUDIO de una interpretación cantada (para probar el oído): voces cantando la letra (voz sintética en
# castellano convertida en canto: alarga las vocales y le pone melodía con las notas del acorde), y si se pide,
# guitarra o piano con muestras grabadas de verdad, la sala (eco) y el micrófono del celular (ruido, graves cortados).
# Uso: python3 test/oido/cantar.py plan.json salida_sin_extension [opciones como JSON]
#   opciones: {"voces": ["es_MX-ald-medium:0"], "acomp": "guitarra"|"piano"|"ambos"|"nada", "vi": 0 (dB voz-instrumento),
#              "eco": 0.35, "ruido": 0.004, "seed": 1}
import sys, json, wave, os, numpy as np, pyworld as pw, warnings
warnings.filterwarnings('ignore')
from piper import PiperVoice
plan = json.load(open(sys.argv[1])); OUTP = sys.argv[2]
O = {'voces': ['es_MX-ald-medium:0'], 'acomp': 'guitarra', 'vi': 0.0, 'eco': 0.35, 'ruido': 0.004, 'seed': 1}
if len(sys.argv) > 3: O.update(json.loads(sys.argv[3]))
SR = 48000; rng = np.random.default_rng(O['seed'])
TTS = '/tmp/ear/tts'; MUE = os.environ.get('MUESTRAS', '/tmp/muest')
total = int(plan['total'] * SR) + SR
def chord_at(t):
    c = None
    for ch in plan['chords']:
        if ch['t'] <= t: c = ch
        else: break
    return c
def resample(x, sr0, sr1):
    n1 = int(round(len(x) * sr1 / sr0))
    return np.interp(np.linspace(0, len(x) - 1, n1), np.arange(len(x)), x).astype(np.float32)
_voices = {}
def tts(name, text):
    if name not in _voices: _voices[name] = PiperVoice.load(f'{TTS}/{name}.onnx')
    v = _voices[name]
    import io
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w: v.synthesize_wav(text, w)
    buf.seek(0)
    with wave.open(buf, 'rb') as r:
        sr = r.getframerate(); x = np.frombuffer(r.readframes(r.getnframes()), np.int16).astype(np.float64) / 32768
    # quita silencios al principio y al final
    e = np.convolve(np.abs(x), np.ones(200) / 200, 'same'); idx = np.nonzero(e > 0.01)[0]
    if len(idx): x = x[max(0, idx[0] - 200): idx[-1] + 400]
    return x, sr
def sing(text, t0, dur, name, shift, low):
    x, sr = tts(name, text)
    fp = 5.0
    f0, tt = pw.harvest(x, sr, frame_period=fp, f0_floor=60, f0_ceil=500)
    sp = pw.cheaptrick(x, f0, tt, sr); ap = pw.d4c(x, f0, tt, sr)
    n0 = len(f0); n1 = max(10, int(dur * 1000 / fp))
    voiced = f0 > 0
    # se alargan sobre todo las vocales (cuadros con voz), como al cantar
    w = np.where(voiced, 1.0, 0.18)
    if n1 > n0:
        k = (n1 - n0) / w.sum(); d = 1 + w * k
    else:
        d = np.full(n0, n1 / n0)
    pos = np.concatenate([[0], np.cumsum(d)])          # inicio de cada cuadro de origen en el tiempo nuevo
    src = np.clip(np.searchsorted(pos, np.arange(n1) + 0.5) - 1, 0, n0 - 1)
    f0n, spn, apn, vn = f0[src].copy(), sp[src].copy(), ap[src].copy(), voiced[src]
    # melodía: una nota por sílaba (~ trozos de la duración de una sílaba), con notas del acorde de ese momento
    rng_lo = 47 + shift if low else 56 + shift
    prev = rng_lo + 6
    i = 0; sps = plan.get('sps', 0.3)
    while i < n1:
        if not vn[i]: f0n[i] = 0; i += 1; continue
        j = i
        while j < n1 and vn[j] and (j - i) * fp / 1000 < sps * 1.3: j += 1
        tm = t0 + (i + j) / 2 * fp / 1000
        ch = chord_at(tm)
        pcs = sorted(set(nn % 12 for nn in (ch['piano'] if ch else [60])))
        cands = [m for m in range(rng_lo, rng_lo + 14) if m % 12 in pcs]
        if not cands: cands = [prev]
        # paso cercano a la nota anterior (a veces un salto)
        cands.sort(key=lambda m: abs(m - prev) + (rng.random() * 3 if rng.random() < 0.3 else 0))
        note = cands[0] if abs(cands[0] - prev) > 0 or len(cands) == 1 or rng.random() < 0.4 else cands[1]
        for q in range(i, j):
            el = (q - i) * fp / 1000
            m = note if el > 0.05 else prev + (note - prev) * el / 0.05
            if el > 0.25: m += 0.25 * np.sin(2 * np.pi * 5.5 * el)
            f0n[q] = 440 * 2 ** ((m - 69) / 12)
        prev = note; i = j
    y = pw.synthesize(f0n, np.ascontiguousarray(spn), np.ascontiguousarray(apn), sr, fp)
    return resample(y, sr, SR)
# --- voces ---
vox = np.zeros(total, np.float32)
for vi, spec in enumerate(O['voces']):
    name, shift = (spec.split(':') + ['0'])[:2]
    low = 'ald' in name
    off = 0 if vi == 0 else rng.uniform(0.02, 0.09)
    gain = 1.0 if vi == 0 else 0.75
    for ln in plan['lines']:
        if not ln['text'].strip(): continue
        y = sing(ln['text'], ln['t'], max(0.4, ln['end'] - ln['t'] - 0.05), name, int(shift), low)
        st = int((ln['t'] + off) * SR)
        y = y[: max(0, total - st)]
        vox[st: st + len(y)] += y * gain
    print('voz', name, flush=True)
def rms_active(y):
    # nivel de lo que suena (sin contar los silencios): RMS de los trozos de 50 ms más fuertes (la mitad de arriba)
    fr = y[: len(y) // 2400 * 2400].reshape(-1, 2400)
    e = np.sqrt((fr ** 2).mean(1)); e = np.sort(e[e > 1e-5])
    return float(e[len(e) // 2:].mean()) if len(e) else 1e-6
vox /= max(1e-6, rms_active(vox))
np.save(OUTP + '_voz.npy', vox.astype(np.float32)) if os.environ.get('STEMS') else None
# --- instrumentos (muestras grabadas) ---
_cache = {}
def note(setn, m):
    k = (setn, m)
    if k not in _cache:
        p = os.path.join(MUE, setn, '%d.f32' % m)
        _cache[k] = np.fromfile(p, dtype=np.float32) if os.path.exists(p) else np.zeros(SR // 2, np.float32)
    return _cache[k]
def strum(y, setn, notes, st, ln, down, vel):
    for i, m in enumerate(notes if down else notes[::-1]):
        s = note(setn, m)
        off = int(i * 0.011 * SR)
        seg = s[: max(0, ln - off)] * vel * 0.55
        fade = min(len(seg), int(0.05 * SR))
        if fade: seg = seg.copy(); seg[-fade:] *= np.linspace(1, 0, fade)
        a = st + off; y[a: a + len(seg)] += seg[: max(0, len(y) - a)]
ins = np.zeros(total, np.float32)
if O['acomp'] != 'nada':
    beat = 60 / O.get('bpm', 92)
    for ch in plan['chords']:
        t0 = int(ch['t'] * SR); dur = ch.get('dur', 2.0); n = int(dur * SR)
        k = 0
        while k * beat / 2 < dur - 0.05:
            st = t0 + int(k * beat / 2 * SR); ln = min(int(beat * SR), t0 + n - st + int(0.05 * SR))
            if ln <= 0: break
            if O['acomp'] in ('guitarra', 'ambos'):
                pat = [1, 0, 1, 1, 0, 1, 1, 1][k % 8]          # rasgueo (abajo/arriba)
                if pat: strum(ins, 'fluid_guitar_steel', ch['notes'], st, ln, k % 2 == 0, (0.8 if k % 2 == 0 else 0.5) * (0.85 + 0.3 * rng.random()))
            if O['acomp'] in ('piano', 'ambos') and k % 2 == 0:
                for i, m in enumerate(ch['piano']):
                    if k > 0 and i == 0: continue
                    s = note('fluid_piano', m); seg = s[: ln * 2] * (0.6 if i == 0 else 0.45) * (0.8 + 0.3 * rng.random())
                    ins[st: st + len(seg)] += seg[: max(0, total - st)]
            k += 1
    ins /= max(1e-6, rms_active(ins))
    if os.environ.get('STEMS'): np.save(OUTP + '_ins.npy', ins.astype(np.float32))
# voz e instrumentos a la misma «fuerza» (RMS de lo que suena) y luego la diferencia pedida (vi, en dB)
g = 10 ** (O['vi'] / 20)
mix = vox * g + ins if O['acomp'] != 'nada' else vox
mix = mix / max(1e-6, np.abs(mix).max())
# --- sala (eco) y celular ---
if O['eco'] > 0:
    ir_n = int(0.9 * SR); tt = np.arange(ir_n) / SR
    ir = rng.standard_normal(ir_n) * np.exp(-tt / 0.16); ir[0] = 0; ir /= np.abs(ir).sum() / 3
    from numpy.fft import rfft, irfft
    L = 1 << int(np.ceil(np.log2(len(mix) + ir_n)))
    wet = irfft(rfft(mix, L) * rfft(ir, L), L)[: len(mix)].astype(np.float32)
    mix = mix * (1 - O['eco']) + wet * O['eco'] / max(1e-6, np.abs(wet).max()) * np.abs(mix).max()
# celular: corta graves (filtro de primer orden), un poco de ruido
from scipy.signal import lfilter
a = np.exp(-2 * np.pi * 110 / SR)
hp = lfilter([1, -1], [1, -a], mix).astype(np.float32)
mix = hp + rng.standard_normal(len(hp)).astype(np.float32) * O['ruido']
mix = mix / max(1e-6, np.abs(mix).max()) * 0.7
for sr_out, suf in ((48000, '.wav'), (16000, '_16k.wav')):
    y = mix if sr_out == SR else resample(mix, SR, sr_out)
    with wave.open(OUTP + suf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr_out); w.writeframes((y * 32767).astype(np.int16).tobytes())
print('audio', OUTP, round(len(mix) / SR, 1), 's')
