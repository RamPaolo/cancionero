# Quien dirige: salir y volver sin perder el en vivo, mirar su propia sala, terminar desde cualquier pantalla, cerrar la app sin querer;
# la misa eligiendo en el momento; ordenar y quitar; y «dos del grupo eligen la misma canción». Con un servidor que NO guarda los
# mensajes (como broker.emqx.io desde dic 2026).     python3 test/e2e_dirigir.py
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
P, Q = 8771, 18837
U = f'http://localhost:{P}/?nosw#'
INIT = "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), {brokerOverride:['ws://localhost:%d'], vozOido:false})));" % Q
ADMIN = "localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));"
SALA = "() => { const v = document.querySelector('.follow-paper .pp-title'); return (v ? v.textContent.trim() : '') + ' | ' + (document.querySelector('.follow-status .conn')||{textContent:''}).textContent.trim() + ' | ' + ((document.querySelector('.follow-off h2')||{}).textContent || ''); }"
async def main():
    ok = True; errs = []
    def check(name, cond):
        nonlocal ok
        print(('  ok   ' if cond else '  FALLA ') + name, flush=True); ok = ok and bool(cond)
    br = subprocess.Popen(['node', 'test/broker.mjs', str(Q), 'sinretener'], stdout=subprocess.DEVNULL)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(P), '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    foto = os.environ.get('FOTO')
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def cel(admin=False, extra=''):
                c = await b.new_context(viewport={'width': 375, 'height': 800}, locale='es-PE', has_touch=True, is_mobile=True, device_scale_factor=2 if foto else 1); await c.add_init_script(INIT + (ADMIN if admin else '') + extra)
                g = await c.new_page(); g.on('pageerror', lambda e: errs.append(str(e)[:300])); return g
            la = await cel(True)
            await la.goto(U + '/vivo'); await la.wait_for_selector('.rep-row')
            await la.click('.rep-row:has-text("Misa") >> text=En vivo'); await la.wait_for_selector('.momentos')
            room = await la.evaluate("JSON.parse(localStorage.getItem('fdp3.leaderKey')).room")
            lb, lc = await cel(), await cel()
            await lb.goto(U + '/sala/' + room); await lc.goto(U + '/sala/' + room); await lb.wait_for_timeout(1500)
            check('misa sin canto todavía: «%s»' % (await lb.inner_text('.follow-wait p')), 'Apenas elijan' in await lb.inner_text('.follow-wait p'))
            async def ve(pg, seg, *partes):
                t0 = time.time(); x = ''
                while time.time() - t0 < seg:
                    x = await pg.evaluate(SALA)
                    if all(q in x for q in partes): return True, x, time.time() - t0
                    await asyncio.sleep(.1)
                return False, x, seg
            # ---- la misa, en el momento
            await la.click('.elige .song-row >> nth=0'); r = await ve(lb, 4, 'Tomado de la mano', 'En vivo'); check('Entrada: el grupo ve «%s» en %.1f s' % (r[1], r[2]), r[0])
            await la.click('.mom >> text=Perdón'); await la.wait_for_timeout(700); x = await lb.evaluate(SALA); check('pasó a Perdón sin elegir: el grupo sigue viendo el canto de entrada', 'Tomado de la mano' in x)
            check('en Perdón se ofrecen los suyos: %s' % (await la.locator('.elige .song-row b').all_inner_texts())[:4], 'Apu Taytayku' in ' '.join(await la.locator('.elige .song-row').all_inner_texts()))
            foto and await la.screenshot(path='test/out/misa_elige.png')
            await la.click('.elige .song-row:has-text("Apu Taytayku")'); r = await ve(lb, 4, 'Apu Taytayku'); check('eligió en quechua: el grupo ve «%s» en %.1f s' % (r[1], r[2]), r[0])
            await la.click('.mom.on'); await la.wait_for_selector('.sheet .elige'); await la.click('.sheet .song-row:has-text("Ten piedad")'); r = await ve(lb, 4, 'Ten piedad'); check('cambió el canto del mismo momento: «%s»' % r[1], r[0])
            n = await la.locator('.mom').count(); await la.click('.mom.mas'); await la.click('.sheet .fila-2:has-text("Apu Taytayku") >> .ibtn'); await la.wait_for_timeout(400)
            m = await la.locator('.mom').all_inner_texts(); check('otro canto para después en el mismo momento: %s' % m[:5], 'Perdón 2' in m and len(m) == n + 1 and 'Ten piedad' in await la.inner_text('.topbar h1'))
            sig = await la.inner_text('.play-next'); check('abajo dice qué sigue: %s' % sig.replace('\n', ' · '), 'Apu' in sig)
            await la.click('.play-next'); r = await ve(lb, 4, 'Apu Taytayku'); check('siguiente: «%s»' % r[1], r[0])
            await la.click('.play-next'); t = await la.inner_text('.topbar h1'); check('hoy (Adviento) se salta el Gloria si no va, o lo ofrece si va: sigue «%s»' % t, t in ('Aleluya', 'Gloria'))
            # ---- quitar y ordenar en vivo
            await la.click('button[aria-label^="Canciones de hoy"]'); await la.wait_for_selector('.hoy-row'); foto and await la.screenshot(path='test/out/misa_lista.png')
            await la.click('.hoy-row:has-text("Apu Taytayku") >> .ibtn'); await la.wait_for_timeout(400); check('quitó uno de la lista', 'Perdón 2' not in await la.locator('.mom').all_inner_texts())
            await la.click('.toast button'); await la.wait_for_timeout(300); check('«Deshacer» lo devuelve', 'Perdón 2' in await la.locator('.mom').all_inner_texts())
            asa = la.locator('.hoy-row:has-text("Tomado de la mano") .asa'); bx = await asa.bounding_box(); h = (await la.locator('.orow').first.bounding_box())['height']
            await la.mouse.move(bx['x'] + 15, bx['y'] + 20); await la.mouse.down(); await la.mouse.move(bx['x'] + 15, bx['y'] + 20 + h * .6, steps=4); await la.mouse.move(bx['x'] + 15, bx['y'] + 20 + h * 1.05, steps=4); await la.wait_for_timeout(150); await la.mouse.up(); await la.wait_for_timeout(300)
            f = await la.locator('.hoy-row .sr-t b').all_inner_texts(); check('arrastrando ≡ cambia el orden: %s' % f[:3], f[0] == 'Ten piedad' and f[1] == 'Tomado de la mano')
            await la.locator('.hoy-row:has-text("Tomado de la mano") .asa').focus(); await la.keyboard.press('ArrowUp'); await la.wait_for_timeout(200); f = await la.locator('.hoy-row .sr-t b').all_inner_texts(); check('y con las flechas del teclado vuelve', f[0] == 'Tomado de la mano')
            await la.click('.hoy-t:has-text("Ten piedad")'); r = await ve(lb, 4, 'Ten piedad'); check('desde la lista se va a cualquiera: «%s»' % r[1], r[0])
            # ---- sale con el botón de atrás del celular: sigue en vivo, y la franja está en toda la app
            await la.go_back(); await la.wait_for_timeout(500); fr = (await la.inner_text('.vivo-strip')).replace('\n', ' '); check('salió con «atrás»: la franja dice «%s»' % fr, 'Estás en vivo' in fr and 'Terminar' in fr)
            await la.evaluate("location.hash = '#/sala/%s'" % room); await la.wait_for_timeout(1500); x = await la.evaluate(SALA); check('mira su propia sala: ve lo mismo que el grupo (%s) y no dice «sin señal»' % x, 'Ten piedad' in x and 'señal' not in x)
            foto and await la.screenshot(path='test/out/dirige_su_sala.png')
            r = await ve(lb, 3, 'Ten piedad', 'En vivo'); check('y el grupo no se cortó: «%s»' % r[1], r[0])
            await la.click('.vivo-strip >> text=Volver'); await la.wait_for_selector('.momentos'); await la.wait_for_timeout(400); check('«Volver»: sigue en su canto y con su lista (%s)' % await la.inner_text('.topbar h1'), 'Ten piedad' in await la.inner_text('.topbar h1') and 'Perdón 2' in await la.locator('.mom').all_inner_texts())
            # ---- llega alguien tarde (el servidor no guarda nada)
            ld = await cel(); t0 = time.time(); await ld.goto(U + '/sala/' + room); r = await ve(ld, 6, 'Ten piedad', 'En vivo'); check('llega alguien tarde y ve la canción en %.1f s' % (time.time() - t0), r[0])
            # ---- dos eligen la misma
            for g in (lb, lc):
                await g.click('button[aria-label="Canciones de hoy"]'); await g.click('.sheet .song-row:has-text("Tomado de la mano")'); await g.click('text=Es la que están cantando')
                if g is lb: await la.wait_for_timeout(800); x = await la.inner_text('.topbar h1'); check('uno solo no cambia nada', 'Ten piedad' in x)
            await la.wait_for_timeout(800); x = await la.inner_text('.topbar h1'); av = await la.inner_text('.toast') if await la.query_selector('.toast') else ''; check('con dos, cambia para quien dirige: %s · «%s»' % (x, av.replace('\n', ' ')), 'Tomado' in x and '2 del grupo' in av)
            r = await ve(ld, 4, 'Tomado de la mano'); check('y para todos', r[0]); await la.click('.toast button'); r = await ve(ld, 4, 'Ten piedad'); check('«Deshacer» vuelve a la de antes', r[0])
            # ---- se cierra la app sin terminar, y vuelve a abrirla
            ctx = la.context; await la.close(); la = await ctx.new_page(); la.on('pageerror', lambda e: errs.append(str(e)[:300])); await la.goto(U + '/'); await la.wait_for_selector('.vivo-strip'); fr = (await la.inner_text('.vivo-strip')).replace('\n', ' '); check('cerró la app: al abrirla dice «%s»' % fr, 'quedó abierto' in fr)
            foto and await la.screenshot(path='test/out/quedo_abierto.png')
            await la.click('.vivo-strip >> text=Volver'); await la.wait_for_selector('.momentos'); r = await ve(ld, 5, 'Ten piedad', 'En vivo'); check('«Volver» sigue donde estaba (%s)' % await la.inner_text('.topbar h1'), r[0] and 'Ten piedad' in await la.inner_text('.topbar h1'))
            await la.click('.vivo-strip >> text=Terminar'); await la.click('.sheet .btn-danger'); r = await ve(ld, 4, 'no está en vivo'); check('«Terminar»: el grupo ve «%s»' % r[1], r[0])
            await la.wait_for_timeout(500); check('y se queda tocando, sin compartir', not await la.query_selector('.vivo-strip') and await la.query_selector('.momentos') and '/tocar/misa' in la.url)
            await b.close()
            # ---- con un servidor que sí guarda: el estado viejo no se muestra como si siguiera
            br2 = subprocess.Popen(['node', 'test/broker.mjs', str(Q + 1)], stdout=subprocess.DEVNULL); time.sleep(.8)
            try:
                b = await p.chromium.launch(); viejo = INIT.replace(str(Q), str(Q + 1))
                ctx = await b.new_context(viewport={'width': 375, 'height': 800}, locale='es-PE'); await ctx.add_init_script(viejo + ADMIN); g = await ctx.new_page()
                await g.clock.install(time=time.time() - 3600); await g.goto(U + '/vivo/dirigir/c-s10'); await g.wait_for_timeout(1500); await g.clock.run_for(1500); await g.wait_for_timeout(600)
                room = await g.evaluate("JSON.parse(localStorage.getItem('fdp3.leaderKey')).room"); await g.close()
                ctx = await b.new_context(viewport={'width': 375, 'height': 800}, locale='es-PE'); await ctx.add_init_script(viejo + "localStorage.setItem('fdp3.group', JSON.stringify({liveRoom: '%s'}));" % room); h2 = await ctx.new_page(); await h2.goto(U + '/'); await h2.wait_for_timeout(3000)
                check('en vivo olvidado hace una hora: el inicio no lo anuncia', not await h2.query_selector('.live-banner'))
                await h2.evaluate("location.hash = '#/sala/%s'" % room); r = await ve(h2, 9, 'no está en vivo'); check('y su sala dice «%s» en %.1f s' % (r[1], r[2]), r[0])
            finally: br2.terminate()
            await b.close()
    finally: br.terminate(); srv.terminate()
    check('sin errores en la página: %s' % errs[:3], not errs); print('RESULTADO', 'OK' if ok else 'CON FALLAS')
asyncio.run(main())
