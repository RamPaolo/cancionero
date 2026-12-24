# Practicar con el micrófono, con sonidos de verdad (muestras grabadas; antes: JUEGOS=bajo_dedos,salamander,fluid_piano python3 test/bajar_muestras.py):
#   bajo: toca la línea de la canción (con una nota equivocada en medio) y la app avanza · piano: acordes · voz: canta la nota de apoyo · afinador
#   python3 test/e2e_practica.py [bajo piano voz afina]
import asyncio, subprocess, sys, time, os, json, wave, numpy as np
from playwright.async_api import async_playwright
P, SR, MU = 8774, 48000, '/tmp/muest/'
AD = "localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], vozOido:false, notation:'es', nameAsked:1, %s}));"
def nota(j, m, d, v=1.0):
    p = f'{MU}{j}/{m}.f32'
    if not os.path.exists(p): return np.zeros(int(d * SR), np.float32)
    x = np.fromfile(p, np.float32)[:int(d * SR)].copy(); f = min(len(x), int(.04 * SR)); x[-f:] *= np.linspace(1, 0, f); return x * v
def pon(y, x, t): a = int(t * SR); y[a:a + len(x)] += x[:max(0, len(y) - a)]
def celular(x):
    """como lo oye un celular: casi sin graves, con algo de ruido"""
    a = np.exp(-2 * np.pi * 140 / SR); y = np.zeros_like(x); py = px = 0.0
    for i, v in enumerate(x): py = a * (py + v - px); px = v; y[i] = py
    return y
def guarda(x, f): x = x / (np.abs(x).max() + 1e-9) * .6 + np.random.default_rng(1).normal(0, .0012, len(x)); w = wave.open(f, 'wb'); w.setparams((1, 2, SR, 0, 'NONE', '')); w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()
def canta(m, d, vib=25, seed=0):
    """una voz de mentira: pulso con formantes de «a», con vibrato"""
    n = int(d * SR); t = np.arange(n) / SR; f = 440 * 2 ** ((m - 69) / 12) * 2 ** (vib * np.sin(2 * np.pi * 5.3 * t) * np.minimum(1, t * 3) / 1200); ph = np.cumsum(f) / SR; y = np.zeros(n)
    for k in range(1, 30):
        fr = k * f.mean(); 
        if fr > 6000: break
        y += np.sin(2 * np.pi * k * ph) / k * (1 / (1 + ((fr - 750) / 220) ** 2) + .7 / (1 + ((fr - 1250) / 260) ** 2) + .12)
    e = np.minimum(1, np.minimum(t / .06, (d - t) / .1)); return (y * e).astype(np.float32)
async def main():
    cual = sys.argv[1:] or ['bajo', 'piano', 'voz', 'afina']; ok = True
    def check(n, c):
        nonlocal ok
        print(('  ok   ' if c else '  FALLA ') + n, flush=True); ok = ok and bool(c)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(P), '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8)
    try:
        async with async_playwright() as p:
            async def abre(wav, aj, ruta):
                b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={wav}%noloop', '--autoplay-policy=no-user-gesture-required'])
                c = await b.new_context(viewport={'width': 375, 'height': 800}, locale='es-PE', permissions=['microphone']); await c.add_init_script(AD % aj); g = await c.new_page(); g.errs = []; g.on('pageerror', lambda e: g.errs.append(str(e)[:300]))
                await g.goto(f'http://localhost:{P}/?nosw#{ruta}'); return b, g
            cuenta = "() => { const a = [...document.querySelectorAll('.song-sheet .ch')], n = document.querySelector('.ch .now'), l = document.querySelector('.ln.cur'); return { fb: (document.querySelector('.pr-feedback') || {}).textContent, linea: l ? +l.dataset.i : null, ac: n ? n.textContent : null, fin: !!document.querySelector('.score-card'), txt: (document.querySelector('.score-card') || {}).textContent || '' }; }"
            async def mira(g, seg, paso=.15):
                t0 = time.time(); L = []; ant = None
                while time.time() - t0 < seg:
                    r = await g.evaluate(cuenta); k = (r['linea'], r['ac'], r['fb'])
                    if k != ant: L.append((round(time.time() - t0, 1), r['linea'], r['ac'], r['fb'])); ant = k
                    if r['fin']: break
                    await asyncio.sleep(paso)
                return L, r
            if 'bajo' in cual:                               # s08: Mi Si Mi La La Mi Si Mi La Mi …
                y = np.zeros(int(16 * SR), np.float32); S = [28, 35, 40, 33, 33, 30, 28, 35, 40]          # (el 30, Fa#, está mal: va Mi)
                for k, m in enumerate(S): pon(y, nota('bajo_dedos', m, 1.1), 1.5 + k * 1.3)
                guarda(celular(y), '/tmp/p_bajo.wav'); b, g = await abre('/tmp/p_bajo.wav', "instrument:'bajo', bajoLinea:'simple'", '/practicar/s08'); await g.wait_for_selector('.pr-dock'); await g.click('.pr-transport .seg button:has-text("Esperar")')
                L, r = await mira(g, 13.5); T = [x[3] for x in L]; print('   ', [x[2] for x in L][:24]); malo = [x for x in T if x and x.startswith('Eso es')]
                check('bajo: oye la nota equivocada y dice dónde va: %s' % malo[:2], any('Fa#' in x and 'Mi' in x for x in malo)); est = await g.evaluate("() => document.querySelectorAll('.mastil .ahora').length")
                fin = await g.evaluate("() => { const n = document.querySelector('.ch .now'); return [...document.querySelectorAll('.song-sheet .ch .c0, .song-sheet .ch .c1')].filter((x) => !x.classList.contains('ch-mark')).indexOf(n); }"); check('bajo: avanzó con cada nota buena (va en el acorde %d de 8)' % fin, fin == 8 and est == 1); check('sin errores %s' % g.errs, not g.errs); await g.screenshot(path='test/out/p_bajo.png'); await b.close()
            if 'piano' in cual:
                V = json.loads(subprocess.check_output(['node', 'test/teclas.mjs', 's08', '4'])); print('    teclas', V); y = np.zeros(int(16 * SR), np.float32)
                for k, C in enumerate(V):
                    if k == 1:                               # Si7: primero le falta el Re#, y después lo completa
                        for m in C:
                            if m % 12 != 3: pon(y, nota('fluid_piano', m, 2.6, .6), 1.5 + k * 2.4)
                            else: pon(y, nota('fluid_piano', m, 1.3, .7), 1.5 + k * 2.4 + 1.3)
                    else:
                        for m in C: pon(y, nota('fluid_piano', m, 2.0, .6), 1.5 + k * 2.4 + (.6 if k > 1 else 0))
                guarda(y, '/tmp/p_piano.wav'); b, g = await abre('/tmp/p_piano.wav', "instrument:'piano'", '/practicar/s08'); await g.wait_for_selector('.pr-dock'); await g.click('.pr-transport .seg button:has-text("Esperar")'); L, r = await mira(g, 13); print('   ', L[:16])
                fin = await g.evaluate("() => { const n = document.querySelector('.ch .now'); return [...document.querySelectorAll('.song-sheet .ch .c0, .song-sheet .ch .c1')].filter((x) => !x.classList.contains('ch-mark')).indexOf(n); }"); check('piano: avanzó acorde por acorde (%d de 4)' % fin, fin == 4); check('piano: dijo qué faltaba: %s' % [x[3] for x in L if x[3] and 'Falta' in x[3]][:2], any(x[3] and 'Falta' in x[3] and 'Re#' in x[3] for x in L)); check('sin errores %s' % g.errs, not g.errs); await b.close()
            if 'voz' in cual:                                # segunda voz de s08: Sol# Fa# Sol# La La…
                y = np.zeros(int(22 * SR), np.float32); V = [56, 54, 56, 57]
                for k, m in enumerate(V): pon(y, canta(m + (0 if k != 1 else 1.3), 1.6) if k == 1 else canta(m, 1.6), 1.6 + k * 2.6 + (2.6 if k > 1 else 0)); 
                pon(y, canta(54, 1.6), 1.6 + 2 * 2.6)
                guarda(y, '/tmp/p_voz.wav'); b, g = await abre('/tmp/p_voz.wav', "instrument:'voz', vozGuia:false", '/practicar/s08'); await g.wait_for_selector('.pr-dock'); await g.click('.pr-transport .seg button:has-text("Esperar")'); await g.wait_for_timeout(5200); await g.screenshot(path='test/out/p_voz.png'); L, r = await mira(g, 10); print('   ', L[:14]); n = await g.evaluate("() => document.querySelector('.voz-tz b').textContent")
                check('voz: dijo «más abajo» cuando estaba alta', any(x[3] and 'abajo' in x[3] for x in L)); check('voz: avanzó con cada nota afinada (ahora va %s, renglón %s)' % (n, r['linea']), n == 'Sol#' and r['linea'] == 3); check('sin errores %s' % g.errs, not g.errs); await b.close()
            if 'seguir' in cual:                             # «Seguir» con su grabación (guitarra y voz, s07): ¿marca el renglón que canta?
                D = '/home/claude/ear/'; T = json.load(open(D + 'truth.json'))['nv']['segs']
                for ins in ('guitarra', 'voz'):
                    b, g = await abre(D + 'nv_48.wav', f"instrument:'{ins}'".replace('vozOido:false', ''), '/practicar/s07'); await g.evaluate("() => { const s = JSON.parse(localStorage.getItem('fdp3.settings')); s.vozOido = true; localStorage.setItem('fdp3.settings', JSON.stringify(s)); }"); await g.context.add_init_script("{ const s = JSON.parse(localStorage.getItem('fdp3.settings')); s.vozOido = true; localStorage.setItem('fdp3.settings', JSON.stringify(s)); window.__oido = []; }")
                    await g.reload(); await g.wait_for_selector('.pr-dock'); await g.click('.pr-transport .seg button:has-text("Seguir")'); await g.wait_for_function('() => window.__voz && window.__voz.ok', timeout=120000); await g.click('.pr-transport .seg button:has-text("Ver")'); await g.wait_for_timeout(300); await g.evaluate('() => { window.__oido.length = 0; }')
                    await b.close(); print('   ', ins, 'el oído de la voz se baja y se prepara solo')
                    # otra vez desde el comienzo del audio, ya con el oído guardado en el perfil
                    import tempfile; pf = tempfile.mkdtemp(); args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={D}nv_48.wav%noloop', '--autoplay-policy=no-user-gesture-required']
                    c = await p.chromium.launch_persistent_context(pf, args=args, viewport={'width': 375, 'height': 800}, permissions=['microphone']); await c.add_init_script(AD.replace('vozOido:false, ', '') % f"instrument:'{ins}'" + 'window.__oido = [];'); g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)[:300]))
                    await g.goto(f'http://localhost:{P}/?nosw#/practicar/s07'); await g.wait_for_selector('.pr-dock'); await g.evaluate("() => { window.__quita = 1; }"); await g.click('.pr-transport .seg button:has-text("Seguir")')
                    n = bien = marca = 0; lp = 0
                    while True:
                        r = await g.evaluate("() => { const o = window.__oido[window.__oido.length - 1], l = document.querySelector('.ln.cur'); return { at: o ? o.at : 0, voz: !!(window.__voz && window.__voz.ok), l: l ? +l.dataset.i : null, fb: (document.querySelector('.pr-feedback') || {}).textContent }; }")
                        if (r['at'] or 0) > float(os.environ.get('SEG', '70')): break
                        s = next((x for x in T if x['s'] <= (r['at'] or 0) <= x['e']), None)
                        if s and r['voz']: n += 1; marca += r['l'] is not None; bien += r['l'] is not None and abs(r['l'] - s['line']) <= 1
                        if time.time() - lp > 6: lp = time.time(); print('      ', r, s and s['line'])
                        await asyncio.sleep(.2)
                    check(f'seguir ({ins}): marca bien el renglón {100 * bien / max(1, n):.0f} % del tiempo (marca algo {100 * marca / max(1, n):.0f} %)', bien / max(1, n) > .7); check('sin errores %s' % errs, not errs); await g.screenshot(path=f'test/out/p_seguir_{ins}.png'); await c.close()
            if 'afina' in cual:
                y = np.concatenate([np.zeros(SR, np.float32), nota('fluid_guitar_steel', 45, 3)]); y = np.interp(np.arange(0, len(y), 2 ** (-18 / 1200)), np.arange(len(y)), y).astype(np.float32)        # La, 18 centésimas baja
                guarda(y, '/tmp/p_af.wav'); b, g = await abre('/tmp/p_af.wav', "instrument:'guitarra'", '/practicar/afinador'); await g.wait_for_selector('.afina'); await g.click('.afina button:has-text("Escuchar")'); await g.wait_for_timeout(2800); t = await g.inner_text('.afina'); await g.screenshot(path='test/out/p_afina.png'); print('   ', t.replace('\n', ' ')[:200]); check('afinador: La, un poco baja', 'La' in t and '−1' in t.replace('-', '−')); check('sin errores %s' % g.errs, not g.errs); await b.close()
    finally: srv.terminate()
    print('RESULTADO', 'OK' if ok else 'CON FALLAS')
asyncio.run(main())
