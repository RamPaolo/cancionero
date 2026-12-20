# La descarga del oído en un navegador de verdad, con una conexión mala como la del celular: piezas que se cortan a la mitad,
# respuestas 503, y la app cerrada a medio camino. Después, sin internet, tiene que abrir y preparar el oído.
#   python3 test/oido/e2e_descarga.py
import asyncio, http.server, threading, os, re, time, socketserver
from playwright.async_api import async_playwright
RAIZ = os.path.abspath('dist'); CUENTA = {}; EST = {'caido': False, 'lento': 0.0, 'bytes': 0}
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, p): return os.path.join(RAIZ, re.sub(r'^/cancionero/?', '', p.split('?')[0].split('#')[0]) or 'index.html')
    def log_message(self, *a): pass
    def do_GET(self):
        f = self.path.split('/')[-1]; m = re.match(r'p(\d\d)-', f)
        if not m: return super().do_GET()
        k = CUENTA[f] = CUENTA.get(f, 0) + 1; i = int(m[1]); b = open(self.translate_path(self.path), 'rb').read()
        if EST['caido']: self.connection.close(); return
        if i % 4 == 1 and k == 1: self.send_response(503); self.end_headers(); return
        self.send_response(200); self.send_header('Content-Length', str(len(b))); self.send_header('Content-Type', 'application/octet-stream'); self.end_headers()
        n = len(b) // 3 if i % 3 == 2 and k == 1 else len(b)                     # se corta a la tercera parte
        try:
            for a in range(0, n, 65536):
                if EST['caido']: self.connection.close(); return
                self.wfile.write(b[a:a + 65536]); EST['bytes'] += min(65536, n - a); time.sleep(EST['lento'])
            if n < len(b): self.wfile.flush(); self.connection.shutdown(2)
        except (BrokenPipeError, ConnectionResetError): pass
class Srv(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True
async def main():
    s = Srv(('127.0.0.1', 8773), H); threading.Thread(target=s.serve_forever, daemon=True).start(); ok = True
    U = 'http://127.0.0.1:8773/cancionero/#'; BTN = '.voz-card button'; TXT = "() => (document.querySelector('.voz-card') || {}).textContent || ''"
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 400, 'height': 800}, locale='es-PE')
        await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1']}))")
        await ctx.route('https://raw.githubusercontent.com/**', lambda r: r.abort())            # que no lo salve la copia de GitHub
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(U + '/crear/ajustes'); await pg.wait_for_function('!!navigator.serviceWorker.controller', timeout=20000)
        await pg.wait_for_selector(BTN); print('botón:', (await pg.evaluate(TXT))[-60:])
        EST['lento'] = 0.02; await pg.click(BTN); await pg.wait_for_timeout(5000); t = await pg.evaluate(TXT); print('a los 5 s:', t[-60:]); ok &= 'Descargando' in t
        EST['caido'] = True; await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_selector(BTN)                  # se cae la red y cierran la app
        await pg.wait_for_timeout(400); t = await pg.evaluate(TXT); print('al volver a abrir:', t[-60:]); ya = await pg.evaluate("async () => (await (await caches.open((await caches.keys()).find((k) => k.startsWith('fdp3-oido-v')))).keys()).length"); print('piezas guardadas:', ya); ok &= ya >= 2 and 'Seguir descargando' in t
        EST.update(caido=False, lento=0, bytes=0); await pg.click(BTN); t0 = time.time()
        await pg.wait_for_selector('text=Entender la letra cantada', timeout=90000); tot = sum(os.path.getsize(f) for f in __import__('glob').glob(os.path.join(RAIZ, 'oido/v*/p*')))
        print(f"terminó en {time.time() - t0:.0f} s; bajó {EST['bytes'] / 1e6:.1f} de {tot / 1e6:.1f} MB (lo demás ya estaba)"); ok &= EST['bytes'] < tot * 1.05
        await ctx.set_offline(True); s.shutdown(); await pg.close(); pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); await pg.goto(U + '/vivo/dirigir/c-s15'); await pg.wait_for_selector('.play-dock', timeout=15000)
        r = await pg.evaluate("""async () => { for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 200)); if (window.__voz) return window.__voz; } return null; }"""); print('sin internet, oído preparado:', r); ok &= bool(r and r.get('ok'))
        await b.close()
    print('errores:', errs[:3]); print('RESULTADO', 'OK' if ok and not errs else 'FALLA')
asyncio.run(main())
