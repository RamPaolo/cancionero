# Prueba de «En vivo» (Tocar compartiendo): quien dirige elige canciones y renglones; quien sigue la ve igual
import asyncio, subprocess, sys, time, json
from playwright.async_api import async_playwright
SET = json.dumps({'brokerOverride': ['ws://localhost:18831']})
INIT = "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), %s)));" % SET
# quien dirige es el encargado (sin publicar en las pruebas)
ADMIN = "localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));"
async def hold(page, sel):
    box = await page.locator(sel).first.bounding_box()
    await page.mouse.move(box['x'] + 20, box['y'] + box['height'] / 2)
    await page.mouse.down(); await page.wait_for_timeout(650); await page.mouse.up()
async def cur_text(page):
    el = await page.query_selector('.ln.cur')
    return (await el.inner_text()) if el else None
async def main():
    br = subprocess.Popen(['node', 'test/broker.mjs', '18831'], stdout=subprocess.DEVNULL)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.0)
    errs, ok = [], True
    def check(name, cond):
        nonlocal ok
        print(('  ok   ' if cond else '  FALLA ') + name); ok = ok and bool(cond)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            A = await b.new_context(viewport={'width': 412, 'height': 860}, locale='es-PE', has_touch=False)
            await A.add_init_script(INIT + ADMIN)
            la = await A.new_page(); la.on('pageerror', lambda e: errs.append('A ' + str(e)))
            await la.goto('http://localhost:8765/?nosw#/vivo/dirigir/libre')
            await la.wait_for_selector('text=Elige la primera canción', timeout=10000)
            await la.click('.empty >> text=Buscar canción')
            await la.fill('.sheet input[type=search]', 'alabaré')
            await la.click('.sheet .song-row >> nth=0')
            await la.wait_for_timeout(900)
            await la.keyboard.press('Escape')
            room = await la.evaluate("JSON.parse(localStorage.getItem('fdp3.leaderKey')).room")
            print('sala', room)
            B = await b.new_context(viewport={'width': 390, 'height': 800}, locale='es-PE')
            await B.add_init_script(INIT)
            lb = await B.new_page(); lb.on('pageerror', lambda e: errs.append('B ' + str(e)))
            t0 = time.time()
            await lb.goto('http://localhost:8765/?nosw#/sala/' + room)
            await lb.wait_for_selector('.follow-paper .song-sheet', timeout=10000)
            check('quien sigue ve la hoja de letras en %.1f s (%s)' % (time.time() - t0, await lb.inner_text('.pp-title')), 'Alabar' in await lb.inner_text('.pp-title'))
            await hold(la, '.play-sheet .ln-ly:has-text("Juan vio el número")')
            await la.wait_for_timeout(800)
            c1 = await cur_text(lb)
            check('mantener presionado un renglón lo marca para todos: %s' % c1, c1 and 'Juan vio' in c1)
            # bajar la pantalla de quien dirige mueve la de todos
            await la.evaluate('window.scrollTo(0, document.documentElement.scrollHeight)')
            await la.wait_for_timeout(1200)
            # sin escuchar no se sabe el renglón: quien sigue ve el mismo pedazo que mira quien dirige, sin nada marcado
            VE = "() => { const a = document.querySelector('.topbar').getBoundingClientRect().bottom, d = document.querySelector('.play-dock'), b = d ? d.getBoundingClientRect().top : innerHeight; return [...document.querySelectorAll('.ln[data-i]')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= a - 3 && r.bottom <= b + 3; }).map((e) => +e.dataset.i); }"
            va, vb = await la.evaluate(VE), await lb.evaluate(VE); c2 = await cur_text(lb)
            check('al bajar quien dirige, quien sigue ve ese pedazo (%s de %s renglones) y no se marca nada: %s' % (len(set(va) & set(vb)), len(va), c2), len(set(va[: max(1, len(va) // 2)]) & set(vb)) >= max(1, len(va) // 2) - 1 and not c2)
            # tono para todos
            await la.click('.key-pill')
            await la.click('.sheet .stepper button >> nth=1')
            await la.keyboard.press('Escape')
            await la.wait_for_timeout(600)
            # músico con piano y números
            C = await b.new_context(viewport={'width': 390, 'height': 800}, locale='es-PE')
            await C.add_init_script(INIT + "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), {instrument:'piano', notation:'num'})));")
            lc = await C.new_page(); lc.on('pageerror', lambda e: errs.append('C ' + str(e)))
            await lc.goto('http://localhost:8765/?nosw#/sala/' + room + '?como=musico')
            await lc.wait_for_selector('.follow-chords', timeout=10000)
            now = await lc.inner_text('.follow-chords .pr-chord:not(.next) b')
            check('músico (piano, números) ve el acorde de ahora: %s' % now, bool(now.strip()))
            await lc.screenshot(path='test/out/vivo_musico.png')
            # otra canción (se agrega a la lista y pasa a ella)
            await la.click('.topbar-actions .ibtn[aria-label^="Canciones de hoy"]')
            await la.click('.sheet >> text=Agregar canción')
            await la.fill('.sheet input[type=search]', 'gozo')
            await la.click('.sheet .song-row >> nth=0')
            await la.wait_for_timeout(1000)
            t2 = await lb.inner_text('.pp-title')
            check('canción nueva en quien sigue: %s' % t2, 'Gozo' in t2)
            # volver a la anterior con el botón y luego a la siguiente con el teclado (pedal)
            await la.click('.play-dock .ibtn[aria-label="Canción anterior"]')
            await la.wait_for_timeout(900)
            t3 = await lb.inner_text('.pp-title')
            check('canción anterior: %s' % t3, 'Alabar' in t3)
            sig = await lb.inner_text('.pp-next')
            check('quien sigue ve «Sgte canción»: %s' % sig, 'Gozo' in sig)
            for _ in range(12):
                await la.keyboard.press('PageDown'); await la.wait_for_timeout(250)
            await la.wait_for_timeout(900)
            t4 = await lb.inner_text('.pp-title')
            check('con el pedal (PageDown) llega al final y pasa a la siguiente: %s' % t4, 'Gozo' in t4)
            await lb.screenshot(path='test/out/vivo_sigue.png')
            await la.screenshot(path='test/out/vivo_dirige.png')
            D = await b.new_context(viewport={'width': 390, 'height': 800}, locale='es-PE')
            await D.add_init_script(INIT + "localStorage.setItem('fdp3.group', JSON.stringify({liveRoom: '%s'}));" % room)
            ld = await D.new_page(); ld.on('pageerror', lambda e: errs.append('D ' + str(e)))
            await ld.goto('http://localhost:8765/?nosw#/')
            await ld.wait_for_selector('.live-banner', timeout=10000)
            check('inicio de otra persona muestra el aviso: ' + (await ld.inner_text('.live-banner')).replace('\n', ' · '), True)
            await ld.click('.live-banner')
            await ld.wait_for_selector('.follow-paper .song-sheet', timeout=10000)
            check('tocó el aviso y sigue: ' + await ld.inner_text('.pp-title'), True)
            peers = (await la.inner_text('.vivo-strip small')).strip()
            check('conectados según quien dirige: ' + peers, int(peers.split()[0]) >= 2 if peers[0].isdigit() else False)
            await b.close()
    finally:
        srv.terminate(); br.terminate()
    for e in errs: print('ERROR', e[:300])
    print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
