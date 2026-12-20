# De punta a punta, como un sábado: el celular de quien dirige escucha (su grabación entra por el micrófono) y otro celular sigue la letra.
# Mide lo que VE la gente: ¿está la canción correcta?, ¿se ve en la pantalla el renglón que cantan?, ¿marca algo equivocado?, ¿cuánto se mueve?
#   python3 test/oido/e2e_envivo.py nv s07          (graba nv con la s07 puesta)   VOZ=0: sin el oído de la voz   SES=mez: carpeta de sesiones
import asyncio, subprocess, sys, time, os, json
from playwright.async_api import async_playwright
D = os.environ.get('DIR', '/home/claude/ear'); SES = os.environ.get('SES', ''); B = D + ('/' + SES if SES else ''); T = json.load(open(B + '/truth.json')); VOZ = os.environ.get('VOZ', '1') == '1'
SET = "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), {brokerOverride:['ws://localhost:18833'], instrument:'guitarra'})));"
ADMIN = "localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));"
JS = """() => { const q = (s) => document.querySelector(s), tb = q('.topbar'), a = tb ? tb.getBoundingClientRect().bottom : 0, cd = q('.follow-cand') || q('.play-dock'), b = cd ? cd.getBoundingClientRect().top : innerHeight, v = []; for (const e of document.querySelectorAll('.ln[data-i]')) { const r = e.getBoundingClientRect(); if (r.top >= a - 3 && r.bottom <= b + 3) v.push(+e.dataset.i); }
 const c = q('.ln.cur'), k = q('.blk-cur'); return { t: (q('.pp-title') || q('.topbar-title h1') || {}).textContent, v, cur: c ? +c.dataset.i : null, blk: k ? [...k.querySelectorAll('.ln[data-i]')].map((e) => +e.dataset.i) : null, cand: [...document.querySelectorAll('.follow-cand button, .suggest .btn')].map((e) => e.textContent), y: Math.round(scrollY), st: (q('.play-ear') || {}).textContent }; }"""
book = json.load(open('data/canciones.json')); TIT = {s['id']: s['title'].lower() for s in book['songs']}
def ahora(segs, t):
    for i, g in enumerate(segs):
        if g['s'] <= t <= g['e']: return g.get('song'), {g['line']}
        if i + 1 < len(segs) and g['e'] < t < segs[i + 1]['s'] and g.get('song') == segs[i + 1].get('song'): return g.get('song'), {g['line'], segs[i + 1]['line']}
    return None, None
async def main():
    name, puesta = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else T[sys.argv[1]]['song']; segs = [{**s, 'song': s.get('song') or T[name]['song']} for s in T[name]['segs']]; wav = f'{B}/{name}_48.wav'
    dur = float(os.environ.get('SEG') or subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], capture_output=True, text=True).stdout)
    raiz = '/tmp/sitio_prueba2'; os.makedirs(raiz, exist_ok=True)
    if not os.path.exists(raiz + '/cancionero'): os.symlink(os.path.abspath('dist'), raiz + '/cancionero')
    br = subprocess.Popen(['node', 'test/broker.mjs', '18833'], stdout=subprocess.DEVNULL); srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8773', '-d', raiz], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1); errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={wav}%noloop', '--autoplay-policy=no-user-gesture-required'])
            A = await b.new_context(viewport={'width': 393, 'height': 820}, locale='es-PE', permissions=['microphone'], service_workers='block'); await A.add_init_script(SET + ADMIN + 'window.__oido = [];' + ('' if VOZ else "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), {vozOido:false})));"))
            la = await A.new_page(); la.on('pageerror', lambda e: errs.append('A ' + str(e))); la.on('console', lambda m: errs.append('A ' + m.text) if m.type == 'error' else None); base = 'http://localhost:8773/cancionero/?nosw#'
            if os.environ.get('TARDE') == '1':
                async def lento(r): await asyncio.sleep(3.5); await r.continue_()
                await A.route('**/oido/v*/p*', lento)
            await la.goto(base + '/vivo/dirigir/c-' + puesta); await la.wait_for_selector('.play-sheet .ln')
            # TARDE=1: empieza a escuchar mientras el oído de la voz todavía se está bajando (se tiene que sumar sin cortar)
            if VOZ and os.environ.get('TARDE') != '1': await la.wait_for_function('() => window.__voz && window.__voz.ok', timeout=120000); print('el oído de la voz se bajó y se preparó solo')
            await la.wait_for_timeout(800); await la.keyboard.press('Escape')
            room = await la.evaluate("JSON.parse(localStorage.getItem('fdp3.leaderKey')).room")
            F = await b.new_context(viewport={'width': 360, 'height': 740}, locale='es-PE'); await F.add_init_script(SET); lb = await F.new_page(); lb.on('pageerror', lambda e: errs.append('B ' + str(e)))
            await lb.goto(base + '/sala/' + room); await lb.wait_for_selector('.follow-paper .song-sheet', timeout=15000); await lb.wait_for_timeout(900)
            await la.click('.play-dock .ibtn[aria-label^="Escuchar"]'); await la.wait_for_function('() => window.__oido.some((r) => r.at)'); R = {'quien dirige': [], 'quien sigue': []}; fotos = [float(x) for x in os.environ.get('FOTOS', '').split(',') if x]
            while True:
                at = await la.evaluate('() => window.__oido[window.__oido.length - 1].at')
                if at > dur - 0.4: break
                for k, pg in (('quien dirige', la), ('quien sigue', lb)): R[k].append((at, await pg.evaluate(JS)))
                if fotos and at >= fotos[0]: f = fotos.pop(0); await la.screenshot(path=f'test/out/envivo_{name}_{int(f)}_dirige.png'); await lb.screenshot(path=f'test/out/envivo_{name}_{int(f)}_sigue.png')
                await la.wait_for_timeout(150)
            for k, L in R.items():
                n = can = vis = mal = marca = 0; ant = None; mov = 0; cam = []; last = None
                for at, x in L:
                    if ant is not None and abs(x['y'] - ant) > 60: mov += 1
                    ant = x['y']; tt = (x['t'] or '').lower().split('. ', 1)[-1]
                    if tt != last: cam.append(f'{at:.1f}:{tt[:22]}'); last = tt
                    sg, ln = ahora(segs, at)
                    if not sg: continue
                    n += 1; ok = tt[:14] == TIT[sg][:14]; can += ok; vis += ok and bool(ln & set(x['v'])); m = x['cur'] is not None or x['blk'] is not None; marca += m
                    if m: mal += not ok or not (any(abs(x['cur'] - z) <= 1 for z in ln) if x['cur'] is not None else bool(ln & set(x['blk'])))
                print(f"{k:13} canción correcta {100 * can / n:.0f} % · el renglón que cantan está a la vista {100 * vis / n:.0f} % · marca algo {100 * marca / n:.0f} % del tiempo (equivocado {100 * mal / max(1, marca):.0f} %) · cuadros con movimiento {mov} en {dur:.0f} s\n              {'  '.join(cam)}")
            if VOZ: print('la letra se empezó a entender a los', await la.evaluate('() => (window.__oido.find((r) => r.voz) || {}).at'), 's')
            if os.environ.get('VER'):
                ul = None
                for at, x in R['quien sigue']:
                    s = (x['t'], x['cur'], tuple(x['blk'] or []), tuple(x['cand']), x['y'])
                    if s != ul: ul = s; print(f'   {at:5.1f}', ahora(segs, at), '|', (x['t'] or '')[:20], 'marca', x['cur'], 'parte', x['blk'] and (min(x['blk']), max(x['blk'])), 've', x['v'] and (min(x['v']), max(x['v'])), x['cand'], 'y', x['y'])
            for e in errs[:6]: print('   ERROR', e[:300])
            await b.close()
    finally: srv.terminate(); br.terminate()
asyncio.run(main())
