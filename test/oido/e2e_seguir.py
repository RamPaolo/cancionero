# Practicar › Seguir con SUS grabaciones entrando por el micrófono: ¿marca el renglón que canta?, y con la letra tapada, ¿la va destapando?
#   python3 test/oido/e2e_seguir.py [guitarra voz] [nv s07]     SEG=60
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
P = 8776; D = '/home/claude/ear/'; ins = [a for a in sys.argv[1:] if a in ('guitarra', 'piano', 'voz')] or ['guitarra', 'voz']; R = [a for a in sys.argv[1:] if a not in ins] or ['nv', 's07']; ses, song = R[0], R[1]; SEG = float(os.environ.get('SEG', '60'))
T = json.load(open(D + 'truth.json'))[ses]['segs']
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(P), '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(.8); bien_todo = True
    try:
        async with async_playwright() as p:
            for q in ins:
                b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={D}{ses}_48.wav%noloop', '--autoplay-policy=no-user-gesture-required'])
                c = await b.new_context(viewport={'width': 375, 'height': 800}, permissions=['microphone'], service_workers='block'); await c.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], notation:'es', nameAsked:1, instrument:'%s'})); window.__oido = [];" % q); g = await c.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)[:300]))
                await g.goto(f'http://localhost:{P}/?nosw#/tocar/c-{song}'); await g.wait_for_function('() => window.__voz && window.__voz.ok', timeout=120000)            # (Tocar lo baja y lo prepara, sin abrir el micrófono)
                await g.evaluate(f"() => {{ location.hash = '#/practicar/{song}'; }}"); await g.wait_for_selector('.pr-dock'); await g.wait_for_timeout(500)
                if q == 'voz':                                       # de memoria: toda la letra tapada
                    await g.click('.chip:has-text("Letra")'); await g.wait_for_timeout(300); await g.click('.sheet .lvl:has-text("De memoria"), .sheet button:has-text("De memoria")'); await g.wait_for_timeout(200); await g.keyboard.press('Escape'); await g.wait_for_timeout(300)
                n0 = await g.evaluate("() => document.querySelectorAll('.tapada').length"); await g.evaluate('() => { window.__oido.length = 0; }'); await g.click('.pr-transport .seg button:has-text("Seguir")'); n = bien = marca = 0; lp = t0 = time.time()
                while time.time() - t0 < SEG + 30:
                    r = await g.evaluate("() => { const o = window.__oido[window.__oido.length - 1], l = document.querySelector('.ln.cur'); return { at: o ? o.at : 0, l: l ? +l.dataset.i : null, tapadas: document.querySelectorAll('.tapada').length, fb: (document.querySelector('.pr-feedback') || {}).textContent }; }"); at = r['at'] or 0
                    if at > SEG: break
                    s = next((x for x in T if x['s'] <= at <= x['e']), None)
                    if s: n += 1; marca += r['l'] is not None; bien += r['l'] is not None and abs(r['l'] - s['line']) <= 1
                    if time.time() - lp > 8 and os.environ.get('VER'): lp = time.time(); print('      ', r, 'canta', s and s['line'], flush=True)
                    await asyncio.sleep(.15)
                ok = bien / max(1, n) > .7 and not errs and (q != 'voz' or r['tapadas'] < n0); bien_todo = bien_todo and ok
                print(('  ok   ' if ok else '  FALLA '), f"{q}: marca el renglón que canta {100 * bien / max(1, n):.0f} % del tiempo (marca algo {100 * marca / max(1, n):.0f} %)" + (f" · palabras tapadas {n0} → {r['tapadas']}" if q == 'voz' else ''), errs[:3], flush=True); await g.screenshot(path=f'test/out/seguir_{q}.png'); await b.close()
    finally: srv.terminate()
    print('RESULTADO', 'OK' if bien_todo else 'CON FALLAS')
asyncio.run(main())
