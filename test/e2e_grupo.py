# Prueba del encargado y el grupo (sin internet: GitHub simulado y servidor de mensajes local):
# 1) Paolo activa el modo encargado con su clave → se publica el cancionero (con la llave del buzón).
# 2) Arma un repertorio → se publica solo → a María le aparece en «Repertorios del grupo» (sin poder editarlo).
# 3) María pone su nombre y propone una corrección → a Paolo le llega (cifrada), la ve con sus cambios y la aprueba.
# 4) Se publica la canción corregida y la respuesta → a María le llega «aprobada».
# 5) Copia privada con clave → en un celular nuevo se recupera (misma sala en vivo y mismo buzón).
import asyncio, subprocess, sys, time, json, base64, hashlib, re
from playwright.async_api import async_playwright

BROKER = 18832
BASE = 'http://localhost:8765/'
SET = {'brokerOverride': ['ws://localhost:%d' % BROKER], 'publishDelay': 1500}
INIT = "localStorage.setItem('fdp3.settings', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('fdp3.settings')||'{}'), %s)));" % json.dumps(SET)
TOKEN = 'github_pat_' + 'A1b2C3d4E5' * 4

class FakeGH:
    """repositorio en memoria (lo que haría la API de GitHub)"""
    def __init__(self, book_text):
        self.files = {'cancionero.json': book_text}
        self.puts = []
    def sha(self, t): return hashlib.sha1(t.encode()).hexdigest()
    async def handle(self, route):
        req = route.request
        url, m = req.url, req.method
        auth = req.headers.get('authorization', '')
        if auth != 'Bearer ' + TOKEN: return await route.fulfill(status=401, body='{}')
        path = re.sub(r'^https://api\.github\.com', '', url).split('?')[0]
        if path == '/repos/RamPaolo/cancionero' and m == 'GET': return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'default_branch': 'main'}))
        if path == '/user': return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'login': 'RamPaolo'}))
        if path.endswith('/git/blobs') and m == 'POST': return await route.fulfill(status=201, content_type='application/json', body='{"sha":"x"}')
        mm = re.match(r'^/repos/RamPaolo/cancionero/contents/(.+)$', path)
        if mm:
            f = mm.group(1).replace('%2F', '/')
            if m == 'GET':
                if f not in self.files: return await route.fulfill(status=404, body='{}')
                t = self.files[f]
                return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'sha': self.sha(t), 'content': base64.b64encode(t.encode()).decode()}))
            if m == 'PUT':
                body = json.loads(req.post_data)
                if f in self.files and body.get('sha') != self.sha(self.files[f]): return await route.fulfill(status=409, body='{}')
                t = base64.b64decode(body['content']).decode()
                self.files[f] = t; self.puts.append(f)
                return await route.fulfill(status=200, content_type='application/json', body=json.dumps({'content': {'sha': self.sha(t)}}))
        return await route.fulfill(status=404, body='{}')
    async def site(self, route):
        # GitHub Pages: el sitio sirve el cancionero.json publicado
        return await route.fulfill(status=200, content_type='application/json', body=self.files['cancionero.json'])

async def main():
    br = subprocess.Popen(['node', 'test/broker.mjs', str(BROKER)], stdout=subprocess.DEVNULL)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    ok = True; errs = []
    def check(name, cond):
        nonlocal ok
        print(('  ok    ' if cond else '  FALLA ') + name); ok = ok and bool(cond)
    libro = json.load(open('dist/cancionero.json', encoding='utf8')); [libro.pop(k, None) for k in ('admin', 'sets', 'gone', 'decisions')]      # como si nadie hubiera activado el encargado todavía
    gh = FakeGH(json.dumps(libro, ensure_ascii=False))
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            async def ctx_for(name, w=390):
                c = await b.new_context(viewport={'width': w, 'height': 820}, locale='es-PE')
                await c.add_init_script(INIT)
                await c.route('https://api.github.com/**', gh.handle)
                await c.route(BASE + 'cancionero.json*', gh.site)
                pg = await c.new_page()
                pg.on('pageerror', lambda e: errs.append(name + ': ' + str(e)))
                pg.on('console', lambda msg: errs.append(name + ' console: ' + msg.text) if msg.type == 'error' and 'WebSocket' not in msg.text and 'status of 404' not in msg.text else None)
                return c, pg
            # ---------- 1) Paolo: modo encargado ----------
            A, pa = await ctx_for('Paolo', 412)
            await pa.goto(BASE + '?nosw#/encargado')
            await pa.wait_for_selector('text=Comprobar y activar')
            await pa.fill('input[type=password]', TOKEN)
            await pa.click('text=Comprobar y activar')
            await pa.wait_for_selector('text=Este equipo es el encargado', timeout=10000)
            for _ in range(40):
                if gh.puts.count('cancionero.json'): break
                await pa.wait_for_timeout(250)
            pub = json.loads(gh.files['cancionero.json'])
            check('se publicó el cancionero con la llave del buzón', bool(pub.get('admin', {}).get('pub')) and gh.puts.count('cancionero.json') >= 1)
            check('lleva el nombre corto del grupo', json.loads(gh.files['cancionero.json'])['book'].get('tag', 'RCC Amén - Cusco') == libro['book'].get('tag', 'RCC Amén - Cusco'))
            # ---------- 2) repertorio ----------
            await pa.evaluate("location.hash = '#/crear/repertorio/nuevo'")
            await pa.wait_for_selector('text=Agregar canción')
            await pa.fill('.card input >> nth=0', 'Reunión de prueba')
            await pa.click('text=Agregar canción')
            for q in ['alabaré', 'gozo']:                       # varias seguidas, sin cerrar la hoja; se guarda solo
                await pa.fill('.sheet input[type=search]', q)
                await pa.click('.sheet .song-row >> nth=0')
                await pa.wait_for_timeout(200)
            await pa.click('.sheet-foot >> text=Listo')
            n0 = gh.puts.count('cancionero.json')
            for _ in range(40):
                if gh.puts.count('cancionero.json') > n0: break
                await pa.wait_for_timeout(250)
            pub = json.loads(gh.files['cancionero.json'])
            sets = [s for s in pub.get('sets', []) if s['name'] == 'Reunión de prueba']
            check('el repertorio se publicó solo', len(sets) == 1 and len(sets[0]['items']) == 2)
            # ---------- 3) María: lectora ----------
            B, pb = await ctx_for('María', 360)
            await pb.goto(BASE + '?nosw#/')
            await pb.wait_for_selector('.env-grid')
            check('el inicio le pregunta su nombre', await pb.locator('text=¿Cómo te llamas?').count() == 1)
            check('no tiene «Crear y organizar» (tiene «Repertorios»)', await pb.locator('.env-card >> text=Crear y organizar').count() == 0 and await pb.locator('.env-card >> text=Repertorios').count() == 1)
            await pb.fill('.name-card input', 'María')
            await pb.click('.name-card >> text=Piano')
            await pb.click('.name-card >> text=Listo')
            await pb.wait_for_timeout(3500)
            await pb.evaluate("location.hash = '#/crear'")
            await pb.wait_for_selector('text=Repertorios del grupo')
            check('ve el repertorio del grupo', await pb.locator('text=Reunión de prueba').count() == 1)
            await pb.click('text=Reunión de prueba')
            await pb.wait_for_timeout(400)
            check('lo ve sin poder editar (Cantar / Tocar / Compartir)', await pb.locator('text=Cantar (solo letra)').count() == 1 and await pb.locator('text=Agregar canción').count() == 0)
            # propone una corrección
            await pb.evaluate("location.hash = '#/cantar/s05'")
            await pb.wait_for_selector('.paper')
            await pb.click('[aria-label="Más opciones"]')
            await pb.click('text=Proponer una corrección')
            await pb.wait_for_selector('text=Proponer una corrección')
            check('el editor es de propuesta (botón Enviar)', await pb.locator('.topbar >> text=Enviar').count() == 1)
            await pb.click('text=Texto')
            ta = pb.locator('textarea.ed-text')
            src = await ta.input_value()
            await ta.fill(src.replace('Unos cantaban, otros oraban', 'Unos cantaban y otros oraban', 1))
            await pb.click('.topbar >> text=Enviar')
            await pb.fill('.sheet textarea', 'En el verso 1 es «y otros oraban»')
            await pb.click('text=Enviar la propuesta')
            await pb.wait_for_selector('text=Mis propuestas', timeout=5000)
            await pb.wait_for_timeout(3500)
            props = await pb.evaluate("JSON.parse(localStorage.getItem('fdp3.myprops'))")
            check('la propuesta queda «esperando respuesta»', len(props) == 1 and props[0]['status'] == 'pending' and props[0]['by'] == 'María')
            # ---------- 4) Paolo: buzón ----------
            await pa.evaluate("location.hash = '#/grupo'")
            await pa.wait_for_selector('text=Quiénes tienen la app')
            for _ in range(40):
                if await pa.locator('text=Corrección: ').count(): break
                await pa.wait_for_timeout(250)
            check('a Paolo le llegó la propuesta (cifrada) con el nombre', await pa.locator('text=Corrección: ').count() == 1 and await pa.locator('.song-row >> text=María').count() >= 1)
            check('María aparece en «Quiénes tienen la app» (piano)', await pa.locator('.member >> text=María').count() == 1 and await pa.locator('.member >> text=Piano').count() == 1)
            # nadie más puede leer el buzón: lo que hay en el servidor está cifrado
            await pa.click('text=Corrección: ')
            await pa.wait_for_selector('text=Lo que cambió')
            check('se ve lo que cambió (en verde)', await pa.locator('.diff-l.add >> text=y otros oraban').count() >= 1)
            await pa.fill('.card input', '¡Gracias, María!')
            n0 = gh.puts.count('cancionero.json')
            await pa.click('text=Aprobar')
            for _ in range(40):
                if gh.puts.count('cancionero.json') > n0: break
                await pa.wait_for_timeout(250)
            pub = json.loads(gh.files['cancionero.json'])
            s05 = [s for s in pub['songs'] if s['id'] == 's05'][0]
            check('se publicó la canción corregida', 'y otros oraban' in s05['src'])
            check('se publicó la respuesta', any(d['ok'] for d in pub.get('decisions', {}).values()))
            # ---------- 5) María recibe la respuesta (vuelve a abrir la app) ----------
            await pb.goto(BASE + '?nosw&otra=1#/')
            await pb.wait_for_selector('.env-grid')
            await pb.wait_for_timeout(1500)
            props = await pb.evaluate("JSON.parse(localStorage.getItem('fdp3.myprops'))")
            bk = await pb.evaluate("(() => { const b = JSON.parse(localStorage.getItem('fdp3.book')); return [b.version, Object.keys(b.decisions || {})]; })()")
            if props[0]['status'] != 'ok': print('    (María)', props, bk, json.loads(gh.files['cancionero.json']).get('version'))
            check('a María le llega «aprobada»', props[0]['status'] == 'ok' and props[0].get('dnote') == '¡Gracias, María!')
            check('el inicio le avisa que Paolo respondió', await pb.locator('text=respondió').count() == 1)
            # ---------- 6) copia privada y celular nuevo ----------
            await pa.evaluate("location.hash = '#/vivo'")
            await pa.wait_for_timeout(800)
            await pa.evaluate("location.hash = '#/grupo'")
            await pa.click('text=Copia privada: ponle una clave')
            await pa.fill('.sheet input >> nth=0', 'oracion2026')
            await pa.fill('.sheet input >> nth=1', 'oracion2026')
            await pa.click('text=Guardar la copia')
            for _ in range(40):
                if 'respaldo/encargado.json' in gh.files: break
                await pa.wait_for_timeout(250)
            raw = gh.files.get('respaldo/encargado.json', '')
            check('la copia privada se guardó cifrada (sin nombres a la vista)', raw and 'María' not in raw and 'leaderKey' not in raw)
            keysA = await pa.evaluate("[JSON.parse(localStorage.getItem('fdp3.buzon')).pub, (JSON.parse(localStorage.getItem('fdp3.leaderKey'))||{}).room]")
            C, pc = await ctx_for('Paolo celular nuevo', 400)
            await pc.goto(BASE + '?nosw#/encargado')
            await pc.wait_for_selector('text=Comprobar y activar')
            await pc.fill('input[type=password]', TOKEN)
            await pc.click('text=Comprobar y activar')
            await pc.wait_for_selector('text=Encontré tu copia privada', timeout=10000)
            await pc.fill('input[type=password]', 'mal')
            await pc.click('text=Recuperar')
            await pc.wait_for_selector('text=Esa no es la clave')
            await pc.fill('input[type=password]', 'oracion2026')
            await pc.click('text=Recuperar')
            await pc.wait_for_selector('text=Ir al grupo', timeout=10000)
            keysC = await pc.evaluate("[JSON.parse(localStorage.getItem('fdp3.buzon')).pub, (JSON.parse(localStorage.getItem('fdp3.leaderKey'))||{}).room]")
            check('el celular nuevo recupera el mismo buzón', keysC[0] == keysA[0])
            check('y la misma sala en vivo', keysA[1] is None or keysC[1] == keysA[1])
            await pc.evaluate("location.hash = '#/grupo'")
            await pc.wait_for_selector('text=Quiénes tienen la app')
            check('y la lista del grupo', await pc.locator('.member >> text=María').count() == 1)
            await b.close()
    finally:
        srv.terminate(); br.terminate()
    for e in errs[:12]: print('  ERROR', e[:300])
    print('RESULTADO', 'OK' if ok and not errs else 'REVISAR')
asyncio.run(main())
