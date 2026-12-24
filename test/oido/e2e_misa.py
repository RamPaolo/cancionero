# Tocar › Misa con el micrófono prendido y SIN elegir nada: una misa simulada (eco, gente, alguien que habla entre canto y canto; ver tools/oido/estudio/misa.py).
# ¿Pone solo el canto que empiezan, y en su momento?      python3 test/oido/e2e_misa.py [carpeta=mis] [sesión=m0102]      SEG=…
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
P = 8779; D = '/home/claude/ear/' + (sys.argv[1] if len(sys.argv) > 1 else 'mis') + '/'; N = sys.argv[2] if len(sys.argv) > 2 else 'm0102'; T = json.load(open(D + 'truth.json'))[N]; SEG = float(os.environ.get('SEG') or T['dur'] - 2)
TIT = {s['id']: s['title'] for s in json.load(open('data/canciones.json'))['songs']}
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(P), '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8); errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={D}{N}_48.wav%noloop', '--autoplay-policy=no-user-gesture-required'])
            c = await b.new_context(viewport={'width': 393, 'height': 820}, permissions=['microphone'], service_workers='block'); await c.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], nameAsked:1, instrument:'guitarra'})); localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false})); window.__oido = [];"); g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e)[:300]))
            await g.goto(f'http://localhost:{P}/?nosw#/tocar/misa'); await g.wait_for_function('() => window.__voz && window.__voz.ok', timeout=120000); await g.click('.play-dock .ibtn[aria-label^="Escuchar"]'); await g.wait_for_function('() => window.__oido.some((r) => r.at)'); ult = None; n = bien = 0; prim = {}
            while True:
                r = await g.evaluate("() => { const o = window.__oido[window.__oido.length - 1], q = (s) => (document.querySelector(s) || {}).textContent || ''; return { at: o.at, tit: q('.topbar-title h1'), mom: q('.mom.on, .mom[aria-current=true], .mom.cur'), cand: [...document.querySelectorAll('.follow-cand button, .cand button')].map((x) => x.textContent).slice(0, 3), momentos: [...document.querySelectorAll('.mom')].map((x) => x.textContent) }; }")
                if r['at'] > SEG: break
                s = next((x for x in T['segs'] if x['s'] <= r['at'] <= x['e']), None)
                if s: n += 1; ok = TIT[s['song']].lower()[:12] in r['tit'].lower(); bien += ok; ok and prim.setdefault(s['song'], r['at'])
                k = (r['tit'], r['mom'])
                if k != ult: ult = k; print(f"  {r['at']:6.1f}  pantalla: {r['tit'][:34]:34} | momento: {r['mom'][:40]:40} | cantan: {TIT[s['song']][:30] if s else '-'}", flush=True)
                await asyncio.sleep(.2)
            ini = {}; [ini.setdefault(s['song'], s['s']) for s in T['segs']]; print(f'{N}: canción correcta {100 * bien / max(1, n):.0f} % del tiempo que cantan ·', ', '.join(f"{k} {'+%.1f s' % (prim[k] - v) if k in prim else 'nunca'}" for k, v in ini.items()), errs[:3]); print('  momentos al final:', r['momentos']); await g.screenshot(path='test/out/misa_oido.png'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
