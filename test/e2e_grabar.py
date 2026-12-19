# «Guardar lo que oyó» en Tocar: graba el micrófono (audio de prueba) y entrega un .zip con el sonido y el registro
import asyncio, subprocess, sys, time, zipfile, io, json, os
from playwright.async_api import async_playwright
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); errs = []; ok = True
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + os.environ.get('WAV', '/tmp/perf.wav') + '%noloop'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 820}, locale='es-PE', permissions=['microphone'], accept_downloads=True)
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:8765/?nosw#/tocar/c-s54')
            await pg.wait_for_selector('.play-sheet', timeout=10000)
            await pg.click('.topbar-actions .ibtn[aria-label="Más"]')
            await pg.click('.sheet >> text=Guardar lo que oyó')
            await pg.wait_for_selector('.play-ear', timeout=10000)
            await pg.wait_for_timeout(6000)
            await pg.click('.topbar-actions .ibtn[aria-label="Más"]')
            async with pg.expect_download(timeout=20000) as dl:
                await pg.click('.sheet >> text=Terminar y guardar lo que oyó')
            d = await dl.value
            data = open(await d.path(), 'rb').read()
            z = zipfile.ZipFile(io.BytesIO(data))
            names = z.namelist()
            reg = json.loads(z.read('registro.json'))
            snd = [n for n in names if n.startswith('sonido.')]
            print('  zip:', d.suggested_filename, names, '· sonido', len(z.read(snd[0])) if snd else 0, 'bytes · eventos', len(reg['eventos']))
            ok = bool(snd) and len(z.read(snd[0])) > 10000 and len(reg['eventos']) >= 1
            await b.close()
    finally:
        srv.terminate()
    for e in errs: print('ERROR', e[:200])
    print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
