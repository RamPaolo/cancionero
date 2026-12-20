# De la versión publicada a la nueva, como en el celular: se abre la de antes (queda guardada, con favoritas y ajustes), se
# publica la nueva, aparece el aviso, se toca «Actualizar» y todo sigue ahí; luego baja el oído.
#   VIEJA=/home/claude/cancionero python3 test/e2e_actualizar.py     SOLA=1: no tocan «Actualizar»; al volver a abrir se pone sola (VIEJA: una ≥ 7.2)
import asyncio, subprocess, sys, time, os, json
from playwright.async_api import async_playwright
VIEJA = os.environ.get('VIEJA', '/home/claude/cancionero'); R = '/tmp/sitio_act'; os.makedirs(R, exist_ok=True); L = R + '/cancionero'
def pon(d):
    if os.path.islink(L): os.remove(L)
    os.symlink(os.path.abspath(d), L)
async def main():
    pon(VIEJA); srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8785', '-d', R], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8); ok = True; errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 393, 'height': 830}, locale='es-PE'); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); U = 'http://localhost:8785/cancionero/'
            await pg.goto(U); await pg.evaluate("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra', playScale: 1.1}))"); await pg.reload()
            await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=25000); await pg.wait_for_timeout(1500); v0 = await pg.evaluate("fetch('version.json').then((r) => r.json())"); print('antes:', v0['app'])
            pon('dist'); await pg.wait_for_timeout(1200); await pg.reload(); await pg.wait_for_timeout(500)
            aviso = None
            for i in range(40):
                await pg.wait_for_timeout(500); t = await pg.evaluate("() => document.body.innerText"); k = [x for x in t.split('\n') if 'versi' in x.lower() or 'Actualizar' in x]
                if k: aviso = k; break
            print('aviso:', aviso); ok &= bool(aviso)
            if os.environ.get('SOLA') == '1':                             # no tocan nada: en medio de Tocar no molesta, y al volver a abrir se pone sola
                await pg.goto(U + '#/tocar/c-s10'); await pg.wait_for_timeout(600); m = await pg.evaluate("() => !!document.querySelector('.update-bar')"); print('aviso en Tocar:', m); ok &= not m or v0['app'] < '2026-12-19 20'
                await pg.close(); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(U); await pg.wait_for_timeout(4500)
            elif aviso: await pg.click('text=Actualizar'); await pg.wait_for_timeout(3500)
            v1 = await pg.evaluate("fetch('version.json').then((r) => r.json())"); js = await pg.evaluate("() => [...document.scripts].map((s) => s.src).join(' ')"); st = await pg.evaluate("localStorage.getItem('fdp3.settings')"); print('ahora:', v1['app'], '| ajustes:', st); ok &= v1['app'] != v0['app'] and '1.1' in st
            await pg.goto(U + '#/crear/ajustes'); await pg.wait_for_selector('.voz-card'); t = await pg.evaluate("() => document.querySelector('.voz-card').textContent"); print('oído:', t[-70:]); ok &= 'Descargar (' in t or os.environ.get('SOLA') == '1'             # (al pasar por Tocar ya se bajó solo)
            if 'Descargar (' in t: await pg.click('.voz-card button')
            await pg.wait_for_selector('text=Entender la letra cantada', timeout=60000); print('oído descargado'); await pg.screenshot(path='test/out/ajustes_voz.png')
            await b.close()
    finally: srv.terminate()
    print('errores', errs[:4]); print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
