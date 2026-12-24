# Recorre todas las pantallas (celular chico, letra normal y letra grande) y avisa errores y cosas que se salen
import asyncio, subprocess, sys, time, os
# ADMIN=1: como el encargado (con las pantallas de editar)
ADM = "localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));" if os.environ.get('ADMIN') else ''
from playwright.async_api import async_playwright
R = ['/ayuda', '/encargado', '/grupo', '/crear/propuestas', '/', '/cantar', '/cantar/s01', '/cantar/s24', '/lista/Prueba/s05.s06.s07', '/sala/abcdefgh', '/practicar', '/practicar?t=piezas', '/practicar/s01',
     '/practicar/p_ac_pop', '/practicar/afinador', '/practicar/ejercicio/cinco', '/practicar/ejercicio/rango', '/practicar/ejercicio/b-158', '/practicar/notas/p_in_boogie', '/practicar/equipo', '/vivo', '/tocar/libre', '/tocar/misa', '/tocar/c-s05', '/crear', '/crear/repertorios',
     '/crear/repertorio/nueva-misa', '/crear/repertorio/nuevo', '/crear/cancion/s05', '/crear/cancion/nueva', '/crear/ajustes', '/crear/componer', '/crear/tiempo/s05']
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); bad = 0
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream'])
            for (w, fs) in [(360, 100), (320, 130)]:
                ctx = await b.new_context(viewport={'width': w, 'height': 760}, locale='es-PE', device_scale_factor=2)
                await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1']}));" + ADM)
                pg = await ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and 'WebSocket' not in m.text and 'youtube' not in m.text.lower() and 'ERR_' not in m.text else None)
                await pg.goto('http://localhost:8765/?nosw#/')
                await pg.wait_for_selector('.app', timeout=15000)
                if fs != 100: await pg.add_style_tag(content='html{font-size:%d%%}' % fs)
                for r in R:
                    errs.clear()
                    await pg.evaluate("h => { location.hash = '#' + h }", r)
                    await pg.wait_for_timeout(700)
                    over = await pg.evaluate("""() => { const W = document.documentElement.clientWidth; const out = [];
                       for (const el of document.querySelectorAll('.page *')) { const r = el.getBoundingClientRect(); if (r.width && r.right > W + 2 && getComputedStyle(el).position !== 'fixed' && !el.closest('.momentos, .elige-f, .ed-cajas, .tm-strip, .lc-set, .inst-row, .chips-wrap, .tm-track, .paper, .pp-vine')) out.push((el.className || el.tagName) + ' ' + Math.round(r.right - W)); }
                       return [...new Set(out)].slice(0, 4); }""")
                    if errs or over:
                        bad += 1
                        print('%dpx/%d%% %-32s' % (w, fs, r), ('ERRORES: ' + ' | '.join(e[:160] for e in errs[:3])) if errs else '', ('SE SALE: ' + ', '.join(over)) if over else '')
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    print('RESULTADO', 'OK' if not bad else 'REVISAR (%d)' % bad)
asyncio.run(main())
