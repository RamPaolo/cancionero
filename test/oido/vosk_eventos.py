# Pasa un audio por Vosk (el mismo reconocedor que usa la app en el navegador) y guarda lo que va entendiendo,
# como lo recibe la app: resultados parciales y finales con su momento (segundos de audio).
# Uso: python3 vosk_eventos.py audio gramatica.json salida.json [desde_seg] [hasta_seg]
import sys, json, subprocess
from vosk import Model, KaldiRecognizer, SetLogLevel
SetLogLevel(-1)
MODEL = '/tmp/ear/models/vosk-model-small-es-0.42'
audio, gram, out = sys.argv[1], sys.argv[2], sys.argv[3]
t0 = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
dur = (float(sys.argv[5]) - t0) if len(sys.argv) > 5 else None
cmd = ['ffmpeg', '-v', 'quiet', '-ss', str(t0)] + (['-t', str(dur)] if dur else []) + ['-i', audio, '-ac', '1', '-ar', '16000', '-f', 's16le', '-']
data = subprocess.run(cmd, capture_output=True).stdout
g = json.load(open(gram)) if gram != '-' else None
rec = KaldiRecognizer(Model(MODEL), 16000, json.dumps(g, ensure_ascii=False)) if g else KaldiRecognizer(Model(MODEL), 16000)
rec.SetWords(True)
ev = []; step = 3200   # 0,1 s como en la app
last = ''
for i in range(0, len(data), step):
    t = t0 + (i + step) / 32000
    if rec.AcceptWaveform(data[i:i + step]):
        r = json.loads(rec.Result())
        ev.append({'t': round(t, 2), 'type': 'result', 'text': r.get('text', ''), 'words': [{'w': w['word'], 's': round(w['start'] + t0, 2), 'e': round(w['end'] + t0, 2), 'c': round(w.get('conf', 1), 2)} for w in r.get('result', [])]})
        last = ''
    else:
        p = json.loads(rec.PartialResult()).get('partial', '')
        if p != last:
            ev.append({'t': round(t, 2), 'type': 'partial', 'text': p}); last = p
r = json.loads(rec.FinalResult())
ev.append({'t': round(t0 + len(data) / 32000, 2), 'type': 'result', 'text': r.get('text', ''), 'words': [{'w': w['word'], 's': round(w['start'] + t0, 2), 'e': round(w['end'] + t0, 2), 'c': round(w.get('conf', 1), 2)} for w in r.get('result', [])]})
json.dump(ev, open(out, 'w'), ensure_ascii=False)
print('ok', audio.split('/')[-1], len(ev), 'eventos', sum(len(e.get('words', [])) for e in ev if e['type'] == 'result'), 'palabras')
