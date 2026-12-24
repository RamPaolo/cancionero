# -*- coding: utf-8 -*-
"""Baja muestras REALES de instrumentos (grabaciones de pianos, un teclado Casio y guitarras) para probar el oído
del micrófono con sonidos de verdad y no solo con el piano simulado.
Fuentes (públicas, en GitHub): Tonejs/audio (Salamander Grand Piano: Yamaha C5 grabado nota por nota; teclado Casio)
y gleitz/midi-js-soundfonts (pianos y guitarras de los bancos FluidR3, MusyngKite y FatBoy).
Cada nota queda en muestras/<juego>/<midi>.f32 (mono, 48 kHz, float32, primeros 5 s).
Uso: python3 test/bajar_muestras.py   (tarda 1-2 minutos; solo baja lo que falta; para test/e2e_mic.py)."""
import os, subprocess, concurrent.futures as cf, urllib.request
BASE = os.environ.get('MUESTRAS', '/tmp/muest')   # fuera del proyecto (son ~20 MB)
FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
SHARPS_TJ = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B']
GL = 'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/'
TJ = 'https://raw.githubusercontent.com/Tonejs/audio/master/'
def gl_name(m): return FLATS[m % 12] + str(m // 12 - 1)
SETS = {
    # nombre: (url de la nota midi o None si no existe, rango)
    'fluid_piano': (lambda m: GL + 'FluidR3_GM/acoustic_grand_piano-mp3/' + gl_name(m) + '.mp3', range(28, 97)),
    'musyng_piano': (lambda m: GL + 'MusyngKite/acoustic_grand_piano-mp3/' + gl_name(m) + '.mp3', range(28, 97)),
    'fatboy_piano': (lambda m: GL + 'FatBoy/acoustic_grand_piano-mp3/' + gl_name(m) + '.mp3', range(28, 97)),
    'fluid_bright': (lambda m: GL + 'FluidR3_GM/bright_acoustic_piano-mp3/' + gl_name(m) + '.mp3', range(28, 97)),
    'fluid_honky': (lambda m: GL + 'FluidR3_GM/honkytonk_piano-mp3/' + gl_name(m) + '.mp3', range(28, 97)),
    'fluid_epiano': (lambda m: GL + 'FluidR3_GM/electric_piano_1-mp3/' + gl_name(m) + '.mp3', range(28, 97)),
    # Salamander: solo cada 3 semitonos (La, Do, Re#, Fa#); las demás se sacan corriendo el tono de la vecina
    'salamander': (lambda m: TJ + 'salamander/' + SHARPS_TJ[m % 12] + str(m // 12 - 1) + '.mp3' if m % 12 in (0, 3, 6, 9) else None, range(21, 109)),
    # Casio de Tone.js: sus nombres van dos octavas abajo (su «C2» suena como el Do central)
    'casio': (lambda m: TJ + 'casio/' + SHARPS_TJ[m % 12] + str(m // 12 - 3) + '.mp3', range(45, 75)),
    'fluid_guitar_steel': (lambda m: GL + 'FluidR3_GM/acoustic_guitar_steel-mp3/' + gl_name(m) + '.mp3', range(40, 89)),
    'fluid_guitar_nylon': (lambda m: GL + 'FluidR3_GM/acoustic_guitar_nylon-mp3/' + gl_name(m) + '.mp3', range(40, 89)),
    'bajo_dedos': (lambda m: GL + 'FluidR3_GM/electric_bass_finger-mp3/' + gl_name(m) + '.mp3', range(28, 60)),
    'bajo_acustico': (lambda m: GL + 'MusyngKite/acoustic_bass-mp3/' + gl_name(m) + '.mp3', range(28, 60)),
    'musyng_guitar_steel': (lambda m: GL + 'MusyngKite/acoustic_guitar_steel-mp3/' + gl_name(m) + '.mp3', range(40, 89)),
}
def job(name, m, url):
    d = os.path.join(BASE, name); out = os.path.join(d, '%d.f32' % m)
    if os.path.exists(out) and os.path.getsize(out) > 1000: return 'ya'
    tmp = out + '.mp3'
    try:
        with urllib.request.urlopen(url, timeout=40) as r: data = r.read()
        open(tmp, 'wb').write(data)
        subprocess.run(['ffmpeg', '-v', 'error', '-i', tmp, '-ac', '1', '-ar', '48000', '-t', '5', '-f', 'f32le', '-y', out], check=True)
        os.remove(tmp)
        return 'ok'
    except Exception as e:
        if os.path.exists(tmp): os.remove(tmp)
        return 'falla ' + str(e)[:60]
KEEP = set(os.environ.get('JUEGOS', 'fluid_piano,fluid_guitar_steel').split(','))
if __name__ == '__main__':
    tasks = []
    for name, (fn, rng) in [(k,v) for k,v in SETS.items() if k in KEEP]:
        os.makedirs(os.path.join(BASE, name), exist_ok=True)
        for m in rng:
            u = fn(m)
            if u: tasks.append((name, m, u))
    res = {}
    with cf.ThreadPoolExecutor(12) as ex:
        for (name, m, u), r in zip(tasks, ex.map(lambda t: job(*t), tasks)):
            res.setdefault(name, []).append((m, r))
    for name, lst in res.items():
        bad = [m for m, r in lst if r.startswith('falla')]
        print('%-20s %d notas, %d fallaron %s' % (name, len(lst) - len(bad), len(bad), bad[:12]))
