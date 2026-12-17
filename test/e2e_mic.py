# Prueba del micrófono de punta a punta: un audio de piano (grabado nota por nota) entra como si fuera el micrófono,
# y se mira si «En vivo» reconoce la canción y va por la parte correcta.
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
plan = json.load(open(os.environ.get('PLAN', '/tmp/perf_plan.json')))
WAV = os.environ.get('WAV', '/tmp/perf.wav')
DUR = float(os.environ.get('DUR', plan['total']))
def truth_at(t):
    cur = None
    for e in plan['truth']:
        if e['t'] <= t: cur = e
        else: break
    return cur
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    errs = []; rows = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
                                               '--use-file-for-fake-audio-capture=%s%%noloop' % WAV, '--autoplay-policy=no-user-gesture-required'])
            ctx = await b.new_context(viewport={'width': 1000, 'height': 800}, locale='es-PE', permissions=['microphone'])
            await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], instrument:'piano'}))")
            pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append('console ' + m.text) if m.type == 'error' and 'WebSocket' not in m.text else None)
            await pg.goto('http://localhost:8765/?nosw#/vivo/dirigir/libre')
            await pg.wait_for_selector('text=Elige la primera canción', timeout=10000)
            await pg.click('.play-dock .ibtn[aria-label^="Escuchar"]')
            await pg.wait_for_selector('.play-ear', timeout=10000)
            t0 = time.time()
            while time.time() - t0 < DUR:
                await pg.wait_for_timeout(500)
                el = time.time() - t0
                info = await pg.evaluate("""() => { const q = (s) => { const e = document.querySelector(s); return e ? e.textContent.trim() : null; };
                   return { title: q('.topbar-title h1'), status: q('.play-ear'), small: '', cur: q('.song-sheet .ln.cur'), sug: q('.suggest'), curI: (document.querySelector('.song-sheet .ln.cur') || {dataset:{}}).dataset.i }; }""")
                rows.append((el, info))
            await pg.screenshot(path='test/out/mic_vivo.png')
            json.dump(rows, open(os.environ.get('ROWS', '/tmp/mic_rows.json'), 'w'))
            await b.close()
    finally:
        srv.terminate()
    # evaluación
    LAT = 1.0
    title_of = {e['song']: e['title'] for e in plan['truth']}
    ok_song = ok_part = n = 0; first = {}
    last_t = None
    for el, info in rows:
        tr = truth_at(el - LAT)
        if not tr: continue
        n += 1
        tt = (info['title'] or '').lower()
        want = tr['title'].lower()
        good_song = tt and (want.startswith(tt.lower().rstrip('…')) or tt.startswith(want[:12].lower()))
        if good_song:
            ok_song += 1
            first.setdefault(tr['song'], el - plan['truth'][[e['song'] for e in plan['truth']].index(tr['song'])]['t'])
            ci = int(info['curI']) if info.get('curI') not in (None, '') else -1
            if 0 <= ci < len(plan['lines'][tr['song']]) and plan['lines'][tr['song']][ci]['block'] == tr['block']: ok_part += 1
        if int(el) % 10 == 0 and (last_t is None or int(el) != last_t):
            last_t = int(el)
            print('%5.1f s | suena: %-22s %-28s | app: %-22s %-30s | %s' % (el, tr['title'][:22], tr['lineText'][:28], (info['title'] or '')[:22], (plan['lines'][tr['song']][int(info['curI'])]['text'] if good_song and info.get('curI') not in (None, '') else (info['cur'] or ''))[:30], (info['status'] or '') + ' · ' + (info['small'] or '')[:40] + (' · PREGUNTA: ' + info['sug'] if info.get('sug') else '')))
    # ¿tiembla? veces que el renglón marcado volvió atrás sin que la canción volviera atrás
    back = 0; prev = None
    for el, info in rows:
        ci = int(info['curI']) if info.get('curI') not in (None, '') else None
        tr = truth_at(el - LAT)
        if ci is not None and prev is not None and prev[0] == info['title'] and ci < prev[1] and not (tr and prev[2] and tr['line'] < prev[2]): back += 1
        prev = (info['title'], ci, tr['line'] if tr else None) if ci is not None else prev
    print('canción correcta: %d%%  ·  parte correcta: %d%%  ·  vuelve atrás: %d veces en %d s  ·  tardó en reconocer: %s' % (100 * ok_song / max(1, n), 100 * ok_part / max(1, n), back, int(rows[-1][0]) if rows else 0, {k: round(v, 1) for k, v in first.items()}))
    for e in errs[:8]: print('ERROR', e[:300])
asyncio.run(main())
