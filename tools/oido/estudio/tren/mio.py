# Las grabaciones de Paolo: voz (a capela o separada) por renglones con sus fonemas, y su guitarra sola (separada)
import sys, json, numpy as np, soundfile as sf, subprocess
sys.path.insert(0, '/home/claude/ear'); from truth2 import S
T = json.load(open('/home/claude/ear/truth_raw.json')); T['nh']['segs'][12]['s'] = 62.5; T.update(json.load(open('/home/claude/ear/truth_raw2.json'))); T['va']['segs'][0]['s'] = 7.1; T['nv']['segs'][-1]['e'] = 94.4
L = []; 
for f, (sid, segs) in S.items():
    for k, (li, tx) in enumerate(segs): L.append(f'{f}:{k}\t{tx}')
open('/tmp/mio.tsv', 'w').write('\n'.join(L)); subprocess.run(['node', 'tren/g2p_lote.mjs', '/tmp/mio.tsv', '/tmp/mio.json'], check=True); PH = json.load(open('/tmp/mio.json'))
out = {}
for f, (sid, segs) in S.items():
    src = f + '.wav' if f in ('nhA', 'vaA') else f'sep/{f}_voz.wav'; x, _ = sf.read(src, dtype='float32')
    G = T[f]['segs']; it = []
    for k in range(len(segs)): li = segs[k][0]; so, li = li.split(':') if isinstance(li, str) else (sid, li); it.append({'s': G[k]['s'], 'e': G[k]['e'], 'ph': PH[f'{f}:{k}'], 'li': int(li), 'so': so})
    x = x / (np.abs(x).max() + 1e-6) * 0.5; np.save(f'prep/mio_{f}.npy', (x * 32767).astype(np.int16)); out[f] = it
    if f not in ('nhA', 'vaA'):
        g, _ = sf.read(f'sep/{f}_resto.wav', dtype='float32'); g = g / (np.abs(g).max() + 1e-6) * 0.6; np.save(f'prep/guit_{f}.npy', (g * 32767).astype(np.int16))
json.dump(out, open('prep/mio.json', 'w')); print({k: len(v) for k, v in out.items()})
