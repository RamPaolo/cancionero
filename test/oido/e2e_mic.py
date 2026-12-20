# En plena canción le quitan el micrófono al celular (una llamada, otra app, un audífono que se conecta) o se duerme el sonido:
# ¿se da cuenta, lo dice y sigue solo? Además: si sale sin terminar «Guardar lo que oyó», ¿se descarga igual?
#   python3 test/oido/e2e_mic.py            (con una grabación propia de DIR; sin él, /home/claude/ear)
import asyncio, subprocess, sys, time, json, os, zipfile
from playwright.async_api import async_playwright
D = os.environ.get('DIR', '/home/claude/ear'); WAV = D + '/va_48.wav'
ADMIN = "localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false})); localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:18831']}));"
ESP = """window.__oido = []; window.__ms = []; window.__ac = []; window.__calla = false;
const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = async (c) => { if (window.__calla) { const a = new AudioContext(), d = a.createMediaStreamDestination(); window.__ms.push(d.stream); return d.stream; } const s = await g(c); window.__ms.push(s); return s; };
const AC = window.AudioContext; window.AudioContext = class extends AC { constructor(o) { super(o); window.__ac.push(this); } };"""
async def main():
    ok = True; errs = []
    def check(name, cond):
        nonlocal ok
        print(('  ok   ' if cond else '  FALLA ') + name, flush=True); ok = ok and bool(cond)
    br = subprocess.Popen(['node', 'test/broker.mjs', '18831'], stdout=subprocess.DEVNULL)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + WAV])
            A = await b.new_context(viewport={'width': 360, 'height': 740}, locale='es-PE', accept_downloads=True); await A.add_init_script(ADMIN + ESP); la = await A.new_page(); la.on('pageerror', lambda e: errs.append(str(e)))
            await la.goto('http://localhost:8765/?nosw#/tocar/c-s10'); await la.wait_for_selector('.play-dock')
            await la.wait_for_function('() => window.__voz && window.__voz.ok', timeout=120000)
            await la.click('.play-dock .ibtn[aria-label^="Escuchar"]'); await la.wait_for_function('() => window.__oido.some((r) => r.at)')
            txt = lambda: la.evaluate("() => (document.querySelector('.play-ear')||{}).textContent || ''")
            async def oye(seg):                                        # ¿está entendiendo letra ahora?
                t0 = time.time(); n = await la.evaluate('() => window.__oido.length')
                while time.time() - t0 < seg:
                    if await la.evaluate("(n) => window.__oido.slice(n).some((r) => r.voz && r.oye && r.oye.length > 6)", n): return time.time() - t0
                    await asyncio.sleep(.1)
                return None
            s = await oye(15); check('escucha y entiende la letra (%s s)' % (s and round(s, 1)), s is not None)
            await la.evaluate("() => { const b = document.querySelector('[aria-label=\"Más opciones\"], [aria-label=\"Más\"]'); b && b.click(); }"); await la.wait_for_timeout(300)
            await la.click('text=Guardar lo que oyó'); await la.wait_for_timeout(1500)
            # 1) el micrófono se corta
            await la.evaluate("() => window.__ms.at(-1).getAudioTracks()[0].stop()"); await asyncio.sleep(1.3); x = await txt(); s = await oye(12); check('1. se corta el micrófono: avisa («%s») y vuelve solo en %s s' % (x[:34], s and round(s + 1.3, 1)), s is not None)
            await asyncio.sleep(2); x = await txt(); check('   ya dice por dónde van: «%s»' % x[:40], 'No me llega' not in x)
            # 2) otra app lo tiene (llega silencio puro) y después lo suelta
            await la.evaluate("() => { window.__calla = true; window.__ms.at(-1).getAudioTracks()[0].stop(); }"); await asyncio.sleep(7); x = await txt(); n = await la.evaluate('() => window.__ms.length'); os.environ.get('FOTO') and await la.screenshot(path='test/out/mic.png'); check('2. otra app tiene el micrófono: «%s» (intentos: %s)' % (x[:34], n), 'No me llega' in x)
            await la.evaluate("() => { window.__calla = false; }"); s = await oye(25); check('   cuando lo suelta, sigue solo en %s s' % (s and round(s, 1)), s is not None)
            # 3) el sonido se duerme (como cuando entra una llamada)
            await la.evaluate("() => window.__ac[0].suspend()"); s = await oye(15); check('3. el sonido se duerme: despierta solo en %s s' % (s and round(s, 1)), s is not None)
            # 4) sale sin terminar la grabación
            async with la.expect_download(timeout=8000) as d: await la.click('.topbar-back')
            f = await (await d.value).path(); z = zipfile.ZipFile(f); R = json.loads(z.read('registro.json')); check('4. al salir se descarga igual lo que oyó: %s, %d momentos' % ([(i.filename, i.file_size) for i in z.infolist()], len(R['eventos'])), any('sonido-2' in i.filename for i in z.infolist()) and len(R['eventos']) > 5)
            print('    notas:', [(e['t'], e['nota']) for e in R['eventos'] if 'nota' in e]); await b.close()
    finally: br.terminate(); srv.terminate()
    check('sin errores en la página: %s' % errs, not errs); print('RESULTADO', 'OK' if ok else 'CON FALLAS')
asyncio.run(main())
