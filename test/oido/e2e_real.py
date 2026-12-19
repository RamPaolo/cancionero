# El oído de punta a punta con GRABACIONES REALES del celular de Paolo: el sonido entra por el micrófono (falso) de Chrome,
# corre la app publicada tal cual (hilo del oído, modelo, seguidor) y se compara el renglón en pantalla con el que canta.
#   python3 test/oido/e2e_real.py mp vf1 …      VOZ=0: sin el oído de la voz · LIBRE=1: sin elegir la canción · CPU=4: celular lento
import asyncio, subprocess, sys, time, os, json
from playwright.async_api import async_playwright
D = os.environ.get('DIR', '/home/claude/ear'); T = json.load(open(D + '/truth.json')); VOZ = os.environ.get('VOZ', '1') == '1'; LIBRE = os.environ.get('LIBRE') == '1'
def ok_lines(segs, t):
    for g in segs:
        if g['s'] <= t <= g['e']: return {g['line']}
    for a, b in zip(segs, segs[1:]):
        if a['e'] < t < b['s']: return {a['line'], b['line']}
async def main():
    raiz = '/tmp/sitio_prueba'; os.makedirs(raiz, exist_ok=True)
    if not os.path.exists(raiz + '/cancionero'): os.symlink(os.path.abspath('dist'), raiz + '/cancionero')
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8771', '-d', raiz], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            for name in sys.argv[1:] or ['mp', 'vf1', 'vf2', 'nh', 'nhA', 'vaA']:
                errs = []; dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f'{D}/{name}_48.wav'], capture_output=True, text=True).stdout)
                b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={D}/{name}_48.wav%noloop', '--autoplay-policy=no-user-gesture-required'])
                ctx = await b.new_context(viewport={'width': 400, 'height': 800}, locale='es-PE', permissions=['microphone'], service_workers='block')
                await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'guitarra'})); window.__oido = [];")
                pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
                base = 'http://localhost:8771/cancionero/#'
                if VOZ:
                    await pg.goto(base + '/crear/ajustes'); await pg.click('.voz-card button', timeout=15000); await pg.wait_for_selector('text=Entender la letra cantada', timeout=120000)
                await pg.goto(base + '/vivo/dirigir/' + ('libre' if LIBRE else 'c-' + T[name]['song'])); await pg.wait_for_selector('.play-dock'); await pg.wait_for_timeout(4500 if VOZ else 800)
                if os.environ.get('CPU'): c = await ctx.new_cdp_session(pg); await c.send('Emulation.setCPUThrottlingRate', {'rate': float(os.environ['CPU'])})
                await pg.click('.play-dock .ibtn[aria-label^="Escuchar"]'); await pg.wait_for_timeout(int(dur * 1000) + 600)
                R = await pg.evaluate('() => window.__oido.filter((r) => r.at).map((r) => [r.at, r.song && r.song.id, r.pos && r.pos.line, r.sure, r.status, r.oye || "", r.ms, r.slow, r.det])')
                if os.environ.get('SHOT'): await pg.screenshot(path=f'test/out/real_{name}.png')
                n = ok = near = song = 0; log = []; last = None; first = None
                for at, sid, line, sure, st, oye, ms, slow, det in R:
                    if line is not None and (sid, line) != last: last = (sid, line); log.append(f"{at:.1f}:{'' if sid == T[name]['song'] else sid + ' '}L{line}({sure})")
                    g = ok_lines(T[name]['segs'], at)
                    if not g: continue
                    n += 1; hit = sid == T[name]['song']; song += hit
                    if hit and first is None: first = at
                    if hit and line is not None: ok += line in g; near += min(abs(line - x) for x in g) <= 1
                print(f"{name:4} {T[name]['song']} renglón {100 * ok / max(1, n):.0f} % · ese o el de al lado {100 * near / max(1, n):.0f} % · canción {100 * song / max(1, n):.0f} % (desde {first}) · voz {R[-1][6] if R else '-'} ms por trozo, saltos {R[-1][7] if R else '-'}, entiende {R[-1][8] if R else '-'}", flush=True)
                if os.environ.get('VER'): print('     ', ' '.join(log)); print('      oye:', ' | '.join(x[5] for x in R[::40]))
                for e in errs[:4]: print('   ERROR', e[:200])
                await b.close()
    finally: srv.terminate()
asyncio.run(main())
