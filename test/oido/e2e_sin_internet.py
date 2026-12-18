# Prueba del oído de la voz SIN INTERNET, como en el celular: se abre la app (queda guardada), se descarga el oído de la
# voz desde Ajustes, se corta internet, se vuelve a abrir la app y En vivo escucha a alguien cantando a capela.
# Uso: PRUEBA=T1 python3 test/oido/e2e_sin_internet.py   (audio /tmp/ear/set/T1.wav, de test/oido/cantar.py)
import asyncio, subprocess, sys, time, os
from playwright.async_api import async_playwright
P = os.environ.get('PRUEBA', 'T1'); WAV = f"{os.environ.get('DIR', '/tmp/ear/set')}/{P}.wav"
async def main():
    # servida en una carpeta (/cancionero/), como en GitHub Pages
    raiz = '/tmp/sitio_prueba'; os.makedirs(raiz, exist_ok=True)
    if not os.path.exists(raiz + '/cancionero'): os.symlink(os.path.abspath('dist'), raiz + '/cancionero')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8769', '-d', raiz], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); errs = []; ok = True
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
                                               '--use-file-for-fake-audio-capture=%s%%noloop' % WAV, '--autoplay-policy=no-user-gesture-required'])
            ctx = await b.new_context(viewport={'width': 400, 'height': 800}, locale='es-PE', permissions=['microphone'])
            await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra'}));")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8769/cancionero/#/crear/ajustes')
            await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=20000)
            await pg.click('.voz-card button')
            await pg.wait_for_selector('text=Seguir la letra cantada', timeout=120000)
            print('ok   se descargó el oído de la voz')
            await ctx.set_offline(True)
            await pg.goto('http://localhost:8769/cancionero/#/vivo/dirigir/libre')
            await pg.wait_for_selector('text=Elige la primera canción', timeout=15000)
            print('ok   la app abre sin internet')
            await pg.click('.play-dock .ibtn[aria-label^="Escuchar"]')
            seen = None
            for i in range(40):
                await pg.wait_for_timeout(1000)
                ear = await pg.evaluate("() => (document.querySelector('.play-ear') || {}).textContent || ''")
                title = await pg.evaluate("() => (document.querySelector('.topbar-title h1') || {}).textContent || ''")
                if '«' in ear and 'Siguiendo la letra' in ear: seen = (i + 1, title, ear); break
            if seen: print('ok   sin internet sigue la letra cantada a los %d s: %s | %s' % (seen[0], seen[1], seen[2][:90]))
            else: ok = False; print('MAL  no siguió la letra sin internet:', ear[:120])
            await pg.screenshot(path='test/out/voz_sin_internet.png')
            await b.close()
    finally: srv.terminate()
    for e in errs[:5]: ok = False; print('ERROR', e[:200])
    print('RESULTADO', 'OK' if ok else 'FALLA')
asyncio.run(main())
