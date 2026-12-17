# Prueba con un teclado MIDI simulado: «Esperar» avanza solo cuando se toca bien el acorde
import asyncio, subprocess, sys, time, json
from playwright.async_api import async_playwright
FAKE = """
(() => {
  const listeners = [];
  const input = { id: 'fake1', name: 'Piano de prueba', manufacturer: 'Prueba', state: 'connected', type: 'input', onmidimessage: null };
  const access = { inputs: new Map([['fake1', input]]), outputs: new Map(), onstatechange: null };
  navigator.requestMIDIAccess = () => Promise.resolve(access);
  window.__midi = (bytes) => { if (input.onmidimessage) input.onmidimessage({ data: new Uint8Array(bytes) }); };
  localStorage.setItem('fdp3.settings', JSON.stringify({ instrument: 'piano', appSound: false }));
})();
"""
NOTE = {'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
def chord_notes(name):
    import re
    m = re.match(r'([A-G]#?)(m?)(7?)', name)
    r = NOTE[m.group(1)]; minor = m.group(2) == 'm'; sev = m.group(3) == '7'
    pcs = [r, (r + (3 if minor else 4)) % 12, (r + 7) % 12] + ([(r + 10) % 12] if sev else [])
    return [48 + r] + [60 + p for p in pcs]
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    errs = []; ok = True
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, locale='es-PE')
            await ctx.add_init_script(FAKE)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/?nosw#/practicar')
            await pg.wait_for_selector('text=Teclado o piano por cable')
            await pg.click('.dev-card .btn-primary')
            await pg.wait_for_selector('text=Piano de prueba')
            print('teclado conectado: OK')
            await pg.evaluate("location.hash = '#/practicar/s54'")
            await pg.wait_for_selector('.pr-dock')
            await pg.click('.pr-transport .seg button:has-text("Esperar")')
            await pg.wait_for_timeout(300)
            for k in range(6):
                now = (await pg.inner_text('.pr-chord:not(.next) b')).strip()
                notes = chord_notes(now)
                # primero una nota equivocada
                if k == 1:
                    wrong = 60 + (NOTE[now[0]] + 1) % 12
                    await pg.evaluate(f"__midi([0x90,{wrong},80])"); await pg.wait_for_timeout(120)
                    fb = await pg.inner_text('.pr-feedback'); print('   nota equivocada →', fb)
                    ok = ok and 'no va' in fb
                    await pg.evaluate(f"__midi([0x80,{wrong},0])"); await pg.wait_for_timeout(60)
                for n in notes: await pg.evaluate(f"__midi([0x90,{n},90])")
                await pg.wait_for_timeout(250)
                after = (await pg.inner_text('.pr-chord:not(.next) b')).strip()
                fb = await pg.inner_text('.pr-feedback')
                for n in notes: await pg.evaluate(f"__midi([0x80,{n},0])")
                await pg.wait_for_timeout(80)
                print(f'acorde {k+1}: tocaba {now} ({notes}) → ahora {after} · «{fb}»')
            await pg.screenshot(path='test/out/practica_midi.png')
            # vista «notas que caen»
            await pg.click('.topbar-actions .ibtn')
            await pg.click('.sheet button:has-text("Notas que caen")')
            await pg.keyboard.press('Escape')
            await pg.wait_for_timeout(500)
            await pg.screenshot(path='test/out/practica_roll.png')
            await b.close()
    finally:
        srv.terminate()
    for e in errs: print('ERROR', e[:300])
    print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
