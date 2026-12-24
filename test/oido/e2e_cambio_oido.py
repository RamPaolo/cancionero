# Un celular con la app y el oído de la voz ANTERIORES: se actualiza la app, sigue entendiendo la letra con el oído que ya tenía, baja el nuevo callado
# y la próxima vez usa el nuevo.     VIEJA=/home/claude/cancionero python3 test/oido/e2e_cambio_oido.py
import asyncio, subprocess, sys, time, os, re
from playwright.async_api import async_playwright
_d = open('src/oido/descarga.js').read(); NUE = re.search(r"VER = '(\w+)'", _d).group(1); ANT = re.search(r"ANTES = \['(\w+)'", _d).group(1); VIEJA = os.environ.get('VIEJA', '/home/claude/cancionero'); R = '/tmp/sitio_act2'; os.makedirs(R, exist_ok=True); L = R + '/cancionero'
def pon(d):
    if os.path.islink(L): os.remove(L)
    os.symlink(os.path.abspath(d), L)
EST = "async () => ({ ok: (JSON.parse(localStorage.getItem('fdp3.oido7') || '{}')).ok, caches: (await caches.keys()).filter((k) => k.startsWith('fdp3-oido')), voz: window.__voz || null })"
async def main():
    pon(VIEJA); srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8786', '-d', R], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8); ok = True; errs = []
    def check(n, c):
        nonlocal ok; print(('  ok   ' if c else '  FALLA ') + n); ok = ok and bool(c)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 393, 'height': 830}, locale='es-PE'); await ctx.route('https://raw.githubusercontent.com/**', lambda r: r.abort()); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); U = 'http://localhost:8786/cancionero/'
            await pg.goto(U); await pg.evaluate("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra'}))"); await pg.reload(); await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=25000)
            await pg.goto(U + '#/tocar/c-s10'); await pg.wait_for_function('() => window.__voz && window.__voz.ok', timeout=60000); e = await pg.evaluate(EST); check(f'antes: oído {e["ok"]} {e["caches"]}', e['ok'] == ANT)
            pon('dist'); await pg.wait_for_timeout(1000); await pg.goto(U); await pg.reload()
            for _ in range(4):                                   # la versión nueva se pone sola al volver a abrir la app, o con el aviso «Actualizar»
                if await pg.locator('.toast button:has-text("Actualizar")').count(): await pg.click('.toast button:has-text("Actualizar")')
                await pg.wait_for_timeout(2500); await pg.goto(U); await pg.reload()
            lento = True
            async def ruta(r):
                if lento: await asyncio.sleep(1.2)
                await r.continue_()
            await ctx.route(f'**/oido/{NUE}/p*', ruta)
            await pg.goto(U + '#/tocar/c-s10'); await pg.reload(); await pg.wait_for_function('() => window.__voz', timeout=30000); e = await pg.evaluate(EST); check(f'recién actualizada: entiende la letra con el que ya tenía ({e["ok"]}, listo: {e["voz"]})', e['ok'] == ANT and e['voz']['ok'])
            await pg.wait_for_function("() => (JSON.parse(localStorage.getItem('fdp3.oido7') || '{}')).ok === '" + NUE + "'", timeout=60000); await pg.wait_for_timeout(500); e = await pg.evaluate(EST); check(f'bajó el nuevo callado y borró el viejo: {e["ok"]} {e["caches"]}', e['caches'] == ['fdp3-oido-' + NUE])
            lento = False; await pg.reload(); await pg.wait_for_function('() => window.__voz', timeout=30000); e = await pg.evaluate(EST); check(f'la próxima vez usa el nuevo (listo: {e["voz"]})', e['voz']['ok'] and e['ok'] == NUE); await b.close()
    finally: srv.terminate()
    print('errores', errs[:4]); print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
