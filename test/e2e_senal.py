# En vivo con mala señal: la conexión se queda «pegada» (parece abierta pero no pasa nada, lo típico del wifi flojo) o se cae un rato.
# ¿Cuánto tarda quien sigue en ponerse al día? ¿Se entera de que está sin señal?      python3 test/e2e_senal.py [A B C D]
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
def cfg(port): return "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), {brokerOverride:['ws://localhost:%d']})));" % port
ADMIN = "localStorage.setItem('fdp3.admin', JSON.stringify({owner:'RamPaolo',repo:'cancionero',branch:'main',token:'github_pat_prueba',ok:true,auto:false}));"
class Cable:
    """un cable entre el celular y el servidor de mensajes, que se puede «pegar» (las conexiones de antes quedan mudas) o cortar"""
    def __init__(s, port, to): s.port, s.to, s.gen, s.mudas, s.cortado, s.ws = port, to, 0, -1, False, []
    async def abre(s): s.srv = await asyncio.start_server(s.una, 'localhost', s.port)
    async def una(s, r, w):
        if s.cortado: w.close(); return
        g = s.gen = s.gen + 1; s.ws.append(w)
        try: r2, w2 = await asyncio.open_connection('localhost', s.to)
        except OSError: w.close(); return
        async def pasa(a, b):
            try:
                while True:
                    d = await a.read(65536)
                    if not d: break
                    if g > s.mudas: b.write(d); await b.drain()
            except (ConnectionError, asyncio.CancelledError): pass
            finally:
                if g > s.mudas: b.close()
        await asyncio.gather(pasa(r, w2), pasa(w, w2) if False else pasa(r2, w))
    def pega(s): s.mudas = s.gen
    def corta(s): s.cortado = True; [w.close() for w in s.ws]; s.ws = []
    def arregla(s): s.cortado = False
async def main():
    cual = set(sys.argv[1:]) or set('ABCD'); ok = True; errs = []
    def check(name, cond):
        nonlocal ok
        print(('  ok   ' if cond else '  FALLA ') + name, flush=True); ok = ok and bool(cond)
    br = subprocess.Popen(['node', 'test/broker.mjs', '18831'], stdout=subprocess.DEVNULL)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    ca, cb = Cable(18841, 18831), Cable(18842, 18831); await ca.abre(); await cb.abre()
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            A = await b.new_context(viewport={'width': 412, 'height': 860}, locale='es-PE'); await A.add_init_script(cfg(18841) + ADMIN); la = await A.new_page(); la.on('pageerror', lambda e: errs.append('A ' + str(e)))
            await la.goto('http://localhost:8765/?nosw#/vivo/dirigir/libre'); await la.wait_for_selector('text=Elige la primera canción', timeout=10000)
            async def pon(txt):
                if await la.query_selector('.empty >> text=Buscar canción'): await la.click('.empty >> text=Buscar canción')
                else: await la.click('button[aria-label^="Canciones de hoy"]'); await la.click('.sheet >> text=Agregar canción')
                await la.fill('.sheet input[type=search]', txt); await la.click('.sheet .song-row >> nth=0'); await la.wait_for_timeout(300); await la.keyboard.press('Escape')
            await pon('alabaré'); await la.wait_for_timeout(900); await la.keyboard.press('Escape')
            room = await la.evaluate("JSON.parse(localStorage.getItem('fdp3.leaderKey')).room")
            B = await b.new_context(viewport={'width': 360, 'height': 740}, locale='es-PE'); await B.add_init_script(cfg(18842)); lb = await B.new_page(); lb.on('pageerror', lambda e: errs.append('B ' + str(e)))
            await lb.goto('http://localhost:8765/?nosw#/sala/' + room); await lb.wait_for_selector('.follow-paper .song-sheet', timeout=10000)
            tit = lambda: lb.evaluate("() => (document.querySelector('.pp-title')||{}).textContent || ''"); est = lambda: lb.evaluate("() => document.querySelector('.follow-status .conn').textContent.trim()")
            tita = lambda: la.evaluate("() => (document.querySelector('.topbar h1, .topbar .tb-t b, .topbar b')||{}).textContent || ''")
            async def espera(antes, seg):                              # hasta que quien sigue tenga otra canción que la de antes (y sea la de quien dirige)
                t0 = time.time()
                while time.time() - t0 < seg:
                    x = await tit()
                    if x != antes and x.split('. ')[-1][:12] in await tita(): return time.time() - t0
                    await asyncio.sleep(.1)
                return None
            canciones = ['gozo', 'valiente', 'mi dios está vivo', 'viva la fe']; k = 0
            print('empieza con:', await tit(), '|', await est())
            for e in 'ABCD':
                if e not in cual: continue
                busca = canciones[k]; k += 1; antes = await tit()
                if e == 'A':
                    cb.pega(); await pon(busca); s = await espera(antes, 60); check('A. a quien sigue se le pega la conexión: se pone al día en %s (%s)' % ('%.1f s' % s if s is not None else '¡nunca! (60 s)', await est()), s is not None and s < 25)
                if e == 'B':
                    cb.pega(); await pon(busca); await asyncio.sleep(1); await lb.evaluate("() => window.dispatchEvent(new Event('online'))"); s = await espera(antes, 30); check('B. igual, y vuelve a mirar el celular: %s' % ('%.1f s' % s if s is not None else '¡nunca! (30 s)'), s is not None and s < 6)
                if e == 'C':
                    ca.pega(); await pon(busca); s = await espera(antes, 60); check('C. a quien dirige se le pega la conexión: el grupo se pone al día en %s' % ('%.1f s' % s if s is not None else '¡nunca! (60 s)'), s is not None and s < 25)
                if e == 'D':
                    cb.corta(); await pon(busca); await asyncio.sleep(45); x = await est(); os.environ.get('FOTO') and await lb.screenshot(path='test/out/senal.png'); check('D. 45 s sin internet: quien sigue ve «%s»' % x, 'En vivo' not in x); cb.arregla(); s = await espera(antes, 40); check('   al volver la señal se pone al día en %s (%s)' % ('%.1f s' % s if s is not None else '¡nunca! (40 s)', await est()), s is not None and s < 9)
            await b.close()
    finally: br.terminate(); srv.terminate()
    check('sin errores en la página: %s' % errs, not errs); print('RESULTADO', 'OK' if ok else 'CON FALLAS')
asyncio.run(main())
