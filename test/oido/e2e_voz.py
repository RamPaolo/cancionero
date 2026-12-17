# Prueba de punta a punta del OÍDO DE LA VOZ en la app: un audio cantado entra como si fuera el micrófono (Chrome con
# micrófono falso), «En vivo» escucha sin que nadie elija la canción, y se mira cada medio segundo qué canción y qué
# renglón muestra, comparado con la verdad del plan (test/oido/plan_canto.mjs + cantar.py).
# Uso: PRUEBA=T1 python3 test/oido/e2e_voz.py      (usa /tmp/ear/set/T1.plan.json y T1.wav)
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
P = os.environ.get('PRUEBA', 'T1'); D = os.environ.get('DIR', '/tmp/ear/set')
plan = json.load(open(f'{D}/{P}.plan.json')); WAV = f'{D}/{P}.wav'
DUR = float(os.environ.get('DUR', plan['total']))
VOZ = os.environ.get('VOZ', '1') == '1'
def truth_at(t):
    for x in plan['truth']:
        if not x.get('intro') and x['t'] <= t <= x['end']: return x
    return None
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    errs = []; rows = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
                                               '--use-file-for-fake-audio-capture=%s%%noloop' % WAV, '--autoplay-policy=no-user-gesture-required'])
            ctx = await b.new_context(viewport={'width': 1000, 'height': 800}, locale='es-PE', permissions=['microphone'])
            init = "localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra', vozOido:%s}));" % ('true' if VOZ else 'false')
            if VOZ: init += "localStorage.setItem('fdp3.voz', JSON.stringify({ok:true, at:1}));"
            await ctx.add_init_script(init)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append('console ' + m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
            await pg.goto('http://localhost:8765/?nosw#/vivo/dirigir/libre')
            await pg.wait_for_selector('text=Elige la primera canción', timeout=10000)
            if VOZ:
                # que el modelo ya esté cargado antes de empezar (la primera vez tarda unos segundos)
                await pg.evaluate("import('./js/' + [...document.scripts].map(s => s.src).find(s => /app-/.test(s)).split('/js/')[1])")
            await pg.click('.play-dock .ibtn[aria-label^="Escuchar"]')
            await pg.wait_for_selector('.play-ear', timeout=10000)
            t0 = time.time()
            while time.time() - t0 < DUR:
                await pg.wait_for_timeout(500)
                el = time.time() - t0
                info = await pg.evaluate("""() => { const q = (s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; };
                   const c = document.querySelector('.song-sheet .ln.cur'); return { title: q('.topbar-title h1'), ear: q('.play-ear'), cur: c ? c.textContent.trim() : null, curI: c ? +c.dataset.i : null }; }""")
                rows.append((el, info))
            await pg.screenshot(path='test/out/voz_vivo.png')
            await b.close()
    finally:
        srv.terminate()
    title = {s['id']: s['title'].lower() for s in plan['songs']}
    n = ok_s = ok_l = 0; first = {}
    for el, info in rows:
        tr = truth_at(el - float(os.environ.get('LAT', '0.3')))
        if not tr: continue
        n += 1
        tt = (info['title'] or '').lower(); want = title[tr['song']]
        good = tt and (want.startswith(tt.rstrip('…')) or tt.startswith(want[:12]))
        if good:
            ok_s += 1; first.setdefault(tr['song'], round(el - [s['t'] for s in plan['songs'] if s['id'] == tr['song']][0], 1))
            if info['curI'] == tr['line']: ok_l += 1
    print(f"{P} {'con voz' if VOZ else 'sin voz'}: canción correcta {100*ok_s/max(1,n):.0f}% del tiempo, renglón correcto {100*ok_l/max(1,n):.0f}% | reconoce en {first}")
    for e in errs[:5]: print('ERROR', e[:200])
    json.dump(rows, open(f'/tmp/e2e_voz_{P}.json', 'w'))
asyncio.run(main())
