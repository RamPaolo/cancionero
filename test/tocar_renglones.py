# En Tocar (letra con acordes) y Practicar: que ningún renglón del cancionero quede partido en dos, en todas las canciones.
#   python3 test/tocar_renglones.py        ANCHOS=360,393  ESC=1 (tamaño de letra elegido)
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
book = json.load(open('data/canciones.json')); IDS = [s['id'] for s in book['songs'] if not s.get('draft')]
JS = """() => { const out = []; for (const el of document.querySelectorAll('.song-sheet .ln.ln-ly')) {
  const tops = new Set(); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n; const hs = [];
  while ((n = w.nextNode())) { if (n.parentElement.closest('.ch') || !n.textContent.trim()) continue; const r = document.createRange(); r.selectNodeContents(n); for (const q of r.getClientRects()) if (q.width > 1) hs.push([q.top, q.height]); }
  hs.sort((a, b) => a[0] - b[0]); let rows = hs.length ? 1 : 0; for (let i = 1; i < hs.length; i++) if (hs[i][0] - hs[i - 1][0] > hs[i][1] * 0.6) rows++;
  const right = Math.max(...[...el.querySelectorAll('*')].map((e) => e.getBoundingClientRect().right), 0);
  out.push([rows, parseFloat(getComputedStyle(el.querySelector('.ln-t, .seg, span') || el).fontSize), right > innerWidth + 1, el.textContent.trim().slice(0, 60)]); } return out; }"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8783', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(0.7); mal = 0
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for W in map(int, os.environ.get('ANCHOS', '360,393').split(',')):
                ctx = await b.new_context(viewport={'width': W, 'height': 800}, locale='es-PE'); pg = await ctx.new_page(); tot = part = sale = 0; chico = []
                await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], playScale: %s}))" % os.environ.get('ESC', '1'))
                for i in IDS:
                    await pg.goto(f'http://localhost:8783/?nosw&x={i}#/tocar/c-{i}'); await pg.wait_for_selector('.play-sheet .ln', timeout=9000); await pg.wait_for_timeout(250)
                    for rows, fs, fuera, t in await pg.evaluate(JS):
                        tot += 1; chico.append((fs, i, t))
                        if rows > 1: part += 1; print('   PARTIDO', W, i, t)
                        if fuera: sale += 1; print('   SE SALE', W, i, t)
                chico.sort(); print(f'{W} px: {tot} renglones, partidos {part}, se salen {sale}; letra más chica {chico[0][0]:.1f} px ({chico[0][1]}: {chico[0][2]}), mediana {chico[len(chico) // 2][0]:.1f}'); mal += part + sale; await ctx.close()
            await b.close()
    finally: srv.terminate()
    print('RESULTADO', 'OK' if not mal else 'FALLA')
asyncio.run(main())
