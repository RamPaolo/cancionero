# Capturas de pantalla de la app (celular) y errores de consola
import asyncio, sys, json, subprocess, time, os
from playwright.async_api import async_playwright
BASE = 'http://localhost:8765/'
ROUTES = sys.argv[1].split(',') if len(sys.argv) > 1 else ['/', '/cantar', '/cantar/s05?de=popurri1', '/practicar', '/practicar/s05', '/vivo', '/crear', '/crear/repertorio/nueva-misa', '/crear/ajustes']
W, H = (int(os.environ.get('W', 390)), int(os.environ.get('H', 844)))
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream'])
            ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, locale='es-PE', color_scheme=os.environ.get('SCHEME', 'light'))
            pre = os.environ.get('PRE')
            if pre: await ctx.add_init_script(pre)
            pg = await ctx.new_page()
            pg.on('console', lambda m: errs.append((m.type, m.text)) if m.type in ('error', 'warning') else None)
            pg.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
            await pg.goto(BASE + '?nosw')
            await pg.wait_for_selector('.app', timeout=15000)
            for r in ROUTES:
                await pg.evaluate("h => { location.hash = '#' + h }", r)
                await pg.wait_for_timeout(int(os.environ.get('WAIT', 900)))
                name = r.strip('/').replace('/', '_').replace('?', '_').replace('=', '-') or 'inicio'
                await pg.screenshot(path=f'test/out/{name}.png', full_page=os.environ.get('FULL') == '1')
            await b.close()
    finally:
        srv.terminate()
    for e in errs: print('CONSOLE', e[0], e[1][:300])
    print('ok', len(ROUTES))
asyncio.run(main())
