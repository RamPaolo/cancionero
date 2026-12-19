# En la app de verdad: tiene puesta una canción y cantan OTRA que no está en la lista (grabación real como micrófono).
# Debe preguntar «¿Están tocando…?» y, si nadie toca la pantalla, pasar sola y quedar en el renglón correcto.
#   python3 test/oido/e2e_otra.py nh s16        (graba nh = s07, con la s16 puesta)
import asyncio, subprocess, sys, time, os, json
from playwright.async_api import async_playwright
D = os.environ.get('DIR', '/home/claude/ear'); T = json.load(open(D + '/truth.json')); name, puesta = sys.argv[1], sys.argv[2]
async def main():
    raiz = '/tmp/sitio_prueba'; os.makedirs(raiz, exist_ok=True)
    if not os.path.exists(raiz + '/cancionero'): os.symlink(os.path.abspath('dist'), raiz + '/cancionero')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8772', '-d', raiz], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={D}/{name}_48.wav%noloop', '--autoplay-policy=no-user-gesture-required'])
            ctx = await b.new_context(viewport={'width': 400, 'height': 800}, locale='es-PE', permissions=['microphone'], service_workers='block')
            await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra'})); window.__oido = [];")
            pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); base = 'http://localhost:8772/cancionero/#'
            await pg.goto(base + '/crear/ajustes'); await pg.click('.voz-card button', timeout=15000); await pg.wait_for_selector('text=Entender la letra cantada', timeout=120000)
            await pg.goto(base + '/vivo/dirigir/' + ('libre' if puesta == '-' else 'c-' + puesta)); await pg.wait_for_selector('.play-dock'); await pg.wait_for_timeout(4500)
            await pg.click('.play-dock .ibtn[aria-label^="Escuchar"]'); t0 = time.time(); visto = None; paso = None
            while time.time() - t0 < float(os.environ.get('SEG', 24)):
                await pg.wait_for_timeout(400); q = await pg.evaluate("() => ({ s: (document.querySelector('.suggest') || {}).textContent, t: (document.querySelector('.topbar-title h1') || {}).textContent, l: (document.querySelector('.song-sheet .ln.cur') || { dataset: {} }).dataset.i })"); el = time.time() - t0
                if q['s'] and not visto: visto = (el, q['s']); await pg.screenshot(path='test/out/otra_pregunta.png')
                if q['t'] and T[name]['song'] in (await pg.evaluate("() => (window.__oido[window.__oido.length - 1] || {song: {}}).song?.id || ''")) and not paso: paso = (el, q['t']); await pg.screenshot(path='test/out/otra_paso.png')
            g = next((x for x in T[name]['segs'] if x['s'] <= el <= x['e'] + 0.6), None)
            print('preguntó:', visto, '\npasó sola:', paso, '\nahora en:', q['t'], 'renglón', q['l'], '· canta el', g and g['line'], '\nerrores', errs[:3]); await b.close()
    finally: srv.terminate()
asyncio.run(main())
