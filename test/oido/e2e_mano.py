# Mientras escucha, si quien dirige mueve la pantalla (tocando abajo, con el pedal o deslizando), el oído la respeta un rato y después vuelve a
# donde van; y mantener presionado un renglón lo lleva ahí. Con una canción larga («Valiente») y su grabación como micrófono.
import asyncio, subprocess, sys, time, os
from playwright.async_api import async_playwright
D = os.environ.get('DIR', '/home/claude/ear')
async def main():
    raiz = '/tmp/sitio_prueba2'; os.makedirs(raiz, exist_ok=True)
    if not os.path.exists(raiz + '/cancionero'): os.symlink(os.path.abspath('dist'), raiz + '/cancionero')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8774', '-d', raiz], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8); ok = True; errs = []
    def check(n, c):
        nonlocal ok; print(('  ok   ' if c else '  FALLA ') + n); ok = ok and bool(c)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={D}/va_48.wav%noloop', '--autoplay-policy=no-user-gesture-required'])
            ctx = await b.new_context(viewport={'width': 360, 'height': 700}, locale='es-PE', permissions=['microphone'], service_workers='block'); await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra'})); window.__oido = [];")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto('http://localhost:8774/cancionero/?nosw#/tocar/c-s10'); await pg.wait_for_selector('.play-sheet .ln'); await pg.wait_for_function('() => window.__voz && window.__voz.ok', timeout=120000)
            await pg.click('.play-dock .ibtn[aria-label^="Escuchar"]'); await pg.wait_for_timeout(18000); y = lambda: pg.evaluate('() => Math.round(scrollY)')
            y0 = await y(); await pg.mouse.click(180, 560); await pg.wait_for_timeout(1500); y1 = await y(); await pg.wait_for_timeout(3000); y2 = await y()
            check(f'tocar abajo baja y se queda (de {y0} a {y1}, 3 s después {y2})', y1 > y0 + 150 and abs(y2 - y1) < 40)
            await pg.wait_for_timeout(6000); y3 = await y(); n = await pg.evaluate("() => { const e = document.querySelector('.ln.cur') || document.querySelector('.blk-cur .ln'); const r = e && e.getBoundingClientRect(); return r && r.top > 40 && r.bottom < innerHeight; }")
            check(f'después vuelve a donde van ({y3}), y el renglón que suena se ve', n)
            li = await pg.evaluate("() => { const e = [...document.querySelectorAll('.ln-ly[data-i]')].find((x) => x.getBoundingClientRect().top > 400); const r = e.getBoundingClientRect(); return [+e.dataset.i, r.left + 40, r.top + r.height / 2]; }")
            await pg.mouse.move(li[1], li[2]); await pg.mouse.down(); await pg.wait_for_timeout(620); cur = await pg.evaluate("() => +(document.querySelector('.ln.cur') || { dataset: {} }).dataset.i"); await pg.mouse.up(); check(f'mantener presionado el renglón {li[0]} lo marca al instante ({cur})', cur == li[0])
            await b.close()
    finally: srv.terminate()
    for e in errs[:4]: print('ERROR', e[:300])
    print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
