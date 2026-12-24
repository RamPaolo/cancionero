# El editor de canciones: varios acordes en una sílaba, con paréntesis (2.ª vuelta), correrlos, cambiar la letra sin perderlos,
# traer los acordes de otra estrofa, deshacer. python3 test/e2e_editor.py
import asyncio, subprocess, sys, time, json
from playwright.async_api import async_playwright
P = 8772
async def main():
    ok = True; errs = []
    def check(n, c):
        nonlocal ok
        print(('  ok   ' if c else '  FALLA ') + n, flush=True); ok = ok and bool(c)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(P), '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); c = await b.new_context(viewport={'width': 375, 'height': 800}, locale='es-PE', has_touch=True, is_mobile=True)
            await c.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1']})); localStorage.setItem('fdp3.admin', JSON.stringify({owner:'R',repo:'c',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));")
            g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e)[:300]))
            await g.goto(f'http://localhost:{P}/?nosw#/crear/cancion/nueva'); await g.wait_for_selector('.ed-letra')
            await g.fill('input[placeholder="Ej.: Alabaré"]', 'Prueba'); await g.click('text=Texto')
            await g.fill('.ed-text', '# CORO 1\nAlabaré a mi Señor\ncon todo mi corazón (x2)\n\nGrande es tu nombre\npor siempre amor'); await g.click('.toolbar >> text=Acordes')
            u = lambda li, n: g.locator('.el-r.t-letra').nth(li).locator('.el-u').nth(n)
            pal = lambda t: g.locator(f'.ed-pal button:text-is("{t}")').first
            texto = lambda: g.evaluate("() => [...document.querySelectorAll('.ed-hoja .el-r')].map((r) => [...r.querySelectorAll('.el-u')].map((u) => { const b = u.querySelector('.ch'); return (b ? '[' + b.textContent.trim() + ']' : '') + u.textContent.replace(b ? b.textContent : '', ''); }).join('') || r.textContent).join('\\n')")
            await u(0, 0).click(); await pal('G').click(); await g.click('.ed-caja.par'); await pal('Em').click(); t = await texto(); check('E (A) en una misma sílaba: %s' % t.split('\n')[1], '[G (Em)]Alabaré' in t)
            await g.click('.ed-caja.par .ed-mas'); await pal('Am').click(); t = await texto(); check('varios en el paréntesis: %s' % t.split('\n')[1], '[G (Em Am)]' in t)
            await g.locator('.ed-caja').nth(2).click(); await pal('C').click(); t = await texto(); check('y un segundo paréntesis: %s' % t.split('\n')[1], '[G (Em Am) (C)]' in t)
            await pal('F').click(); t = await texto(); check('tocar otro acorde cambia el elegido: %s' % t.split('\n')[1], '(Em Am) (F)]' in t)
            await g.locator('.ed-caja').nth(2).locator('.ed-ac i').click(); await g.locator('.ed-caja').nth(1).locator('.ed-ac i').last.click(); t = await texto(); check('quitar con ×: %s' % t.split('\n')[1], '[G (Em)]Alabaré' in t)
            await g.click('.ed-ok'); await u(0, 3).click(); await pal('C').click(); t = await texto(); check('en otra sílaba: %s' % t.split('\n')[1], '[C]ré' in t)
            await g.click('.ed-lug .ibtn[aria-label="Correr a la derecha"]'); t = await texto(); check('correr una letra: %s' % t.split('\n')[1], 'r[C]é' in t); await g.click('.ed-lug .ibtn[aria-label="Correr a la izquierda"]'); await g.click('.ed-ok')
            await g.click('text=Otro…') if await g.query_selector('.ed-dock') else None
            await u(1, 0).click(); await g.click('.ed-pal .arma'); await g.fill('.sheet .input', 'D/F#'); await g.click('.sheet >> text=Poner'); t = await texto(); check('uno escrito a mano: %s' % t.split('\n')[2], '[D/F#]con' in t); await g.click('.ed-ok')
            # cambiar la letra: los acordes se quedan en su sílaba
            await g.locator('.el-r.t-letra').nth(0).locator('.el-mas').click(); await g.fill('.sheet input', 'Te alabaré a mi gran Señor'); await g.click('.sheet >> text=Listo'); t = await texto(); check('cambió la letra y los acordes siguen en su sílaba: %s' % t.split('\n')[1], '[G (Em)]alaba[C]ré' in t)
            # la segunda estrofa, con los acordes de la primera
            await g.locator('.el-r.t-letra').nth(2).locator('.el-mas').click(); await g.click('.sheet >> text=Toda esta estrofa'); t = await texto(); check('trajo los acordes de la otra estrofa: %s / %s' % tuple(t.split('\n')[4:6]), '[G (Em)]' in t.split('\n')[4] and '[D/F#]por' in t.split('\n')[5])
            antes = await texto(); await g.click('button[aria-label="Deshacer"]'); d = await texto(); await g.click('button[aria-label="Rehacer"]'); check('deshacer y rehacer', d != antes and await texto() == antes)
            await g.locator('.el-r.t-letra').nth(1).locator('.el-mas').click(); await g.click('.sheet >> text=Aquí termina el coro'); check('fin de parte: rayita', await g.locator('.el-r.t-cierre').count() == 1)
            await g.click('.topbar-actions >> text=Guardar'); await g.wait_for_timeout(500); src = await g.evaluate("() => Object.values(JSON.parse(localStorage.getItem('fdp3.songs')))[0].src"); print(src); check('se guardó como en su cancionero', '[G (Em)]alaba[C]ré' in src and '\n#\n' in src)
            await g.click('.toolbar >> text=Pegar de internet'); await g.fill('.sheet textarea', 'E (A)      B7 (B7 E)\nSanto, santo es el Señor'); await g.click('.sheet >> text=Convertir y agregar'); t = await texto(); check('pegado de internet, «E (A)» queda en un solo lugar: %s' % t.split('\n')[-1], '[E (A)]Santo' in t and '(B7 E)]' in t)
            await b.close()
    finally: srv.terminate()
    check('sin errores en la página: %s' % errs[:2], not errs); print('RESULTADO', 'OK' if ok else 'CON FALLAS')
asyncio.run(main())
