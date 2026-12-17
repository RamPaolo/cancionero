# Actualización: un celular con la versión 3 (la publicada) recibe la nueva sin perder lo suyo y funciona sin internet
import asyncio, subprocess, sys, time, os
from playwright.async_api import async_playwright
OLD = '/home/claude/v3gh'; NEW = '/home/claude/app/dist'; LINK = '/tmp/sitio'
def point(to):
    if os.path.islink(LINK): os.remove(LINK)
    os.symlink(to, LINK)
async def main():
    point(OLD)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8770', '-d', LINK], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); errs = []; ok = True
    def check(n, c):
        nonlocal ok
        print(('  ok   ' if c else '  FALLA ') + n); ok = ok and bool(c)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport={'width': 390, 'height': 800}, locale='es-PE')
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8770/')
            await pg.wait_for_selector('.app', timeout=15000)
            await pg.wait_for_function('navigator.serviceWorker.controller !== null', timeout=15000)
            # lo de esta persona: una favorita, un repertorio y una canción editada
            await pg.evaluate("""() => { localStorage.setItem('fdp3.favs', JSON.stringify(['s05']));
              localStorage.setItem('fdp3.setlists', JSON.stringify([{id:'r1', name:'Reunión del sábado', kind:'reunion', date:'2026-12-19', items:[{songId:'s05'},{songId:'s06'}]}])); }""")
            check('versión 3 instalada y controlada por su service worker', True)
            point(NEW)
            await pg.reload()
            t0 = time.time()
            await pg.wait_for_selector('.update-bar', timeout=40000)
            check('avisa «Hay una versión nueva» en %.1f s' % (time.time() - t0), True)
            await pg.click('.update-bar button')
            await pg.wait_for_selector('.home-top', timeout=20000)
            check('después de «Actualizar» abre la versión nueva', True)
            fav = await pg.evaluate("localStorage.getItem('fdp3.favs')")
            rep = await pg.inner_text('.today') if await pg.query_selector('.today') else ''
            check('se conservan las favoritas (%s) y el repertorio del sábado aparece en el inicio' % fav, 's05' in (fav or '') and 'Reunión del sábado' in rep)
            await ctx.set_offline(True)
            await pg.reload(); await pg.wait_for_selector('.home-top', timeout=10000)
            await pg.evaluate("location.hash = '#/cantar/s05'")
            await pg.wait_for_selector('.paper .pp-title', timeout=10000)
            img = await pg.evaluate("[...document.querySelectorAll('.paper img')].every(i => i.complete && i.naturalWidth > 0)")
            check('sin internet abre la hoja de letras con sus dibujos: %s' % img, img)
            await ctx.set_offline(False)
            await b.close()
    finally:
        srv.terminate()
    for e in errs: print('ERROR', e[:200])
    print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
