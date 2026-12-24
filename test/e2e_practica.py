# Practicar con el micrófono, con sonidos de verdad (muestras grabadas; antes: JUEGOS=bajo_dedos,salamander,fluid_piano python3 test/bajar_muestras.py):
#   bajo: toca la línea de la canción (con una nota equivocada en medio) y la app avanza · piano: acordes · voz: canta la nota de apoyo · afinador
#   python3 test/e2e_practica.py [bajo piano voz ritmo notas afina]   («Seguir» se prueba con test/oido/e2e_seguir.py)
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
    cual = sys.argv[1:] or ['bajo', 'piano', 'voz', 'ritmo', 'notas', 'afina']; ok = True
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
            if 'ritmo' in cual:                              # «Ritmo» + «Que me escuche»: bajo a 80, con una nota medio pulso tarde y otra sin tocar
                N = json.loads(subprocess.check_output(['node', 'test/teclas.mjs', 's08', '9', 'pulsos'])); spb = 60 / 80; y = np.zeros(int(60 * SR), np.float32); t = 4 * spb + .1
                for k, (be, m) in enumerate(N):
                    if k != 5: pon(y, nota('bajo_dedos', m, min(1.4, be * spb * .9)), t + (spb * .5 if k == 3 else 0))
                    t += be * spb
                guarda(celular(y), '/tmp/p_rit.wav'); b, g = await abre('/tmp/p_rit.wav', "instrument:'bajo', bajoLinea:'simple'", '/practicar/s08'); await g.wait_for_selector('.pr-dock'); await g.click('.pr-transport .seg button:has-text("Ritmo")'); await g.click('.topbar-actions .ibtn'); await g.click('.sheet label:has-text("Que me escuche")'); await g.wait_for_timeout(300); await g.keyboard.press('Escape'); await g.wait_for_timeout(300)
                await g.click('.pr-transport .ibtn[aria-label="Empezar"]'); L, r = await mira(g, t + 1, .06); print('   ', L); F = [x[3] for x in L if x[3]]; bien = sum(1 for i, x in enumerate(L) if x[3] == '¡A tiempo!'); print('    avisos', F)
                check('ritmo: dijo que una entró tarde', any('tarde' in x for x in F)); check(f'ritmo: las demás a tiempo ({bien} de 7)', bien >= 6); check('sin errores %s' % g.errs, not g.errs); await b.close()
            if 'notas' in cual:                              # «Notas que caen» con el micrófono: Estrellita con piano grabado
                y = np.zeros(int(20 * SR), np.float32)
                for k, m in enumerate([60, 60, 67, 67, 69, 69, 67]): pon(y, nota('fluid_piano', m, .8, .7), 1.6 + k * 1.1)
                guarda(y, '/tmp/p_notas.wav'); b, g = await abre('/tmp/p_notas.wav', "instrument:'piano'", '/practicar?t=piezas'); await g.click('button:has-text("Estrellita")'); await g.wait_for_selector('.nt-ctl, .nt-dice'); print('   ', await g.inner_text('.nt-dice'))
                for x in await g.query_selector_all('.seg button'):
                    if 'derecha' in (await x.inner_text()).lower(): await x.click()
                await g.click('.ibtn[aria-label^="Escuchar mi piano"]'); t0 = time.time(); D = []
                while time.time() - t0 < 10.5:
                    d = await g.inner_text('.nt-dice')
                    if not D or D[-1][1] != d: D.append((round(time.time() - t0, 1), d))
                    await asyncio.sleep(.08)
                print('   ', D); await g.screenshot(path='test/out/p_notas.png'); n = sum(1 for _, d in D if d == '¡Bien!'); check('sin errores %s' % g.errs, not g.errs); await b.close()
            if 'afina' in cual:
                y = np.concatenate([np.zeros(SR, np.float32), nota('fluid_guitar_steel', 45, 3)]); y = np.interp(np.arange(0, len(y), 2 ** (-18 / 1200)), np.arange(len(y)), y).astype(np.float32)        # La, 18 centésimas baja
                guarda(y, '/tmp/p_af.wav'); b, g = await abre('/tmp/p_af.wav', "instrument:'guitarra'", '/practicar/afinador'); await g.wait_for_selector('.afina'); await g.click('.afina button:has-text("Escuchar")'); await g.wait_for_timeout(2800); t = await g.inner_text('.afina'); await g.screenshot(path='test/out/p_afina.png'); print('   ', t.replace('\n', ' ')[:200]); check('afinador: La, un poco baja', 'La' in t and '−1' in t.replace('-', '−')); check('sin errores %s' % g.errs, not g.errs); await b.close()
    finally: srv.terminate()
    print('RESULTADO', 'OK' if ok else 'CON FALLAS')
asyncio.run(main())
