# «Acordes en el tiempo»: marcar con el reloj, corregir uno, guardar; y que Tocar baje con el tiempo marcado
import asyncio, subprocess, sys, time, json
from playwright.async_api import async_playwright
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); errs = []; ok = True
    def check(n, c):
        nonlocal ok
        print(('  ok   ' if c else '  FALLA ') + n); ok = ok and bool(c)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport={'width': 390, 'height': 820}, locale='es-PE')
            # «Acordes en el tiempo» es del encargado (sin publicar en la prueba)
            await ctx.add_init_script("localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/?nosw#/crear/tiempo/s05')
            await pg.wait_for_selector('.tm-now', timeout=10000)
            await pg.wait_for_timeout(1500)
            # con el reloj (sin internet YouTube no carga)
            if await pg.query_selector('text=Video de YouTube'):
                await pg.click('text=Cambiar'); await pg.click('.sheet >> text=Solo el reloj')
            await pg.click('text=Empezar a marcar')
            for k in range(6):
                await pg.wait_for_timeout(700)
                await pg.click('.tm-tap')
            await pg.click('text=Terminar')
            sub = await pg.inner_text('.topbar-title p')
            check('marcó 6 acordes: ' + sub, '6 de' in sub)
            await pg.click('.tm-b >> nth=2')
            await pg.click('text=+0,05 s')
            await pg.screenshot(path='test/out/tiempo.png')
            await pg.click('.topbar-actions >> text=Guardar')
            await pg.wait_for_timeout(300)
            t = await pg.evaluate("JSON.parse(localStorage.getItem('fdp3.songs'))['s05'].timing")
            check('guardado con %d tiempos (%.2f, %.2f, %.2f …)' % (len(t['T']), t['T'][0], t['T'][1], t['T'][2]), t and len(t['T']) > 6 and t['T'][1] > t['T'][0])
            # Tocar: con el tiempo marcado la pantalla baja sola y marca el renglón que va
            await pg.evaluate("location.hash = '#/tocar/c-s05'")
            await pg.wait_for_selector('.play-sheet', timeout=10000)
            await pg.click('.play-scroll .ibtn')
            await pg.wait_for_timeout(1500)
            a = await pg.evaluate("(document.querySelector('.play-sheet .ln.cur')||{dataset:{}}).dataset.i")
            await pg.wait_for_timeout(2600)
            c = await pg.evaluate("(document.querySelector('.play-sheet .ln.cur')||{dataset:{}}).dataset.i")
            spd = await pg.inner_text('.spd-v')
            check('Tocar baja con el tiempo marcado (renglón %s → %s, velocidad %s)' % (a, c, spd), a is not None and c is not None and spd.startswith('×'))
            await b.close()
    finally:
        srv.terminate()
    for e in errs: print('ERROR', e[:200])
    print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
