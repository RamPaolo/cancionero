# Revisa la hoja de letras de TODAS las canciones (solo letra y con acordes, celulares de 360 y 412, letra 100 y 130 %):
# que la letra no pise los dibujos (tira, marco, Jesús), que no se salga, que los acordes no se encimen, y cuánto se
# achica o se parte cada renglón. Guarda capturas de página completa en test/out/hoja/.
import asyncio, subprocess, sys, time, os, json
import statistics as stt
from playwright.async_api import async_playwright
OUT = 'test/out/hoja'; os.makedirs(OUT, exist_ok=True)
book = json.load(open('data/canciones.json'))
IDS = [s['id'] for s in book['songs'] if not s.get('draft')]
if os.environ.get('IDS'): IDS = os.environ['IDS'].split(',')
CHECK = r"""() => {
  const P = document.querySelector('.paper'); if (!P) return {err: 'sin hoja'};
  const {SHAPES: SH, PP} = window.__ppShapes;
  const W = P.clientWidth, u = W / 1568, pr = P.getBoundingClientRect();
  const body = P.querySelector('.pp-body').getBoundingClientRect();
  const foot = P.querySelector('.pp-foot').getBoundingClientRect();
  const wave = (y) => { if (y < 0) y = 0; if (y < SH.enr.h) return SH.enr.d[Math.min(SH.enr.d.length-1, Math.floor(y/SH.step))]; const t=(y-SH.enr.h)%SH.tira.h; return SH.tira.d[Math.min(SH.tira.d.length-1, Math.floor(t/SH.step))]; };
  const jx = (y) => { if (y < 0) return 1568; const k = Math.floor(y/SH.step); return k < SH.jesus.x.length ? SH.jesus.x[k] : 0; };
  const probs = [], info = {fit: +P.dataset.fit, kind: P.dataset.kind, lines: 0, shrunk: 0, wrapped: 0, minScale: 1, chordOverlap: 0};
  const sheet = P.querySelector('.pp-lyrics .song-sheet');
  const texts = [];
  for (const el of sheet.querySelectorAll('.ln, .blk-label, .ln-note')) {
    const rg = document.createRange(); rg.selectNodeContents(el);
    for (const r of rg.getClientRects()) if (r.width > 1 && r.height > 1) texts.push({r, el});
  }
  for (const {r, el} of texts) {
    // solo la parte del texto (sin los acordes, que van encima)
    const yb = (r.top + r.bottom) / 2 - body.top, x0 = r.left - pr.left, x1 = r.right - pr.left;
    const yu0 = (r.top - body.top) / u, yu1 = (r.bottom - body.top) / u;
    let wmax = 0; for (let y = yu0 + 2; y <= yu1 - 2; y += 4) wmax = Math.max(wmax, wave(y));
    if (x1 > W - wmax * u + 1) probs.push('pisa la tira: «' + el.textContent.trim().slice(0, 30) + '» ' + (x1 - (W - wmax*u)).toFixed(1) + 'px');
    if (x0 < 58 * u) probs.push('pisa el marco izq: «' + el.textContent.trim().slice(0, 30) + '»');
    if (x1 > W) probs.push('se sale: «' + el.textContent.trim().slice(0, 30) + '»');
    const fy0 = (r.top - foot.top) / u, fy1 = (r.bottom - foot.top) / u;
    if (fy1 > 4) {
      if (fy0 > SH.jesus.free - 2) probs.push('pisa «Sgte canción»: «' + el.textContent.trim().slice(0, 30) + '»');
      let jm = 1568; for (let y = Math.max(0, fy0); y <= fy1; y += 4) jm = Math.min(jm, jx(y));
      if (x1 > jm * u + 1) probs.push('pisa a Jesús: «' + el.textContent.trim().slice(0, 30) + '» ' + (x1 - jm*u).toFixed(1) + 'px');
    }
  }
  for (const el of sheet.querySelectorAll('.ln-ly')) {
    info.lines++;
    const sc = parseFloat(el.style.fontSize) || 1;
    if (sc < 0.999) { info.shrunk++; info.minScale = Math.min(info.minScale, sc); }
    const lh = parseFloat(getComputedStyle(el).lineHeight); const h = el.getBoundingClientRect().height;
    const pt0 = parseFloat(getComputedStyle(el).paddingTop) || 0; if (h - pt0 > lh * 1.5) { info.wrapped++; (info.wt = info.wt || []).push(el.textContent.trim().slice(0, 46) + ' [' + (el.style.fontSize||'1') + (el.getBoundingClientRect().bottom < foot.top + 2 ? '' : ' junto a Jesús') + ']'); if (el.getBoundingClientRect().bottom < foot.top + 2) info.wrappedMain = (info.wrappedMain || 0) + 1; }
  }
  // acordes encimados (entre ellos o con el renglón de arriba)
  const chs = [...sheet.querySelectorAll('.ch')].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
  for (let i = 0; i < chs.length; i++) for (let j = i + 1; j < chs.length; j++) {
    const a = chs[i], b = chs[j];
    if (a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1) info.chordOverlap++;
  }
  if (chs.length) {
    for (const b of sheet.querySelectorAll('.ch')) {
      const r = b.getBoundingClientRect(); if (!r.width) continue;
      for (const {r: t, el} of texts) { if (el.contains(b)) continue;
        if (t.right > r.left + 1 && r.right > t.left + 1 && t.bottom > r.top + 2 && r.bottom > t.top + 2) { probs.push('acorde pisa letra: ' + b.textContent + ' / «' + el.textContent.trim().slice(0,20) + '»'); break; } }
    }
  }
  return {probs: [...new Set(probs)].slice(0, 8), info, h: Math.round(P.getBoundingClientRect().height)};
}"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8765', '-d', 'dist'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8); bad = 0; rows = []
    combos = [(w, fs, ch) for (w, fs) in [(360, 1.0), (412, 1.0), (360, 1.3)] for ch in (False, True)]
    if os.environ.get('QUICK'): combos = [(393, 1.0, False), (393, 1.0, True)]
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for (w, ls, ch) in combos:
                ctx = await b.new_context(viewport={'width': w, 'height': 800}, locale='es-PE', device_scale_factor=2 if os.environ.get('SHOTS') else 1)
                await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1'], readerChords:%s, lyricScale:%s}));" % ('true' if ch else 'false', ls) + (os.environ.get('OPT') and ('window.__ppOpt=' + os.environ['OPT'] + ';') or ''))
                pg = await ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto('http://localhost:8765/?nosw#/cantar')
                await pg.wait_for_selector('.app', timeout=15000)
                await pg.evaluate("document.fonts.ready")
                for sid in IDS:
                    await pg.evaluate("h => { location.hash = '#' + h }", '/cantar/' + sid)
                    await pg.wait_for_function("() => document.querySelector('.paper.pp-ready')", timeout=8000)
                    await pg.wait_for_timeout(250)
                    r = await pg.evaluate(CHECK)
                    tag = '%s %dpx %d%% %s' % (sid, w, round(ls * 100), 'acordes' if ch else 'letra')
                    i = r.get('info', {})
                    rows.append((tag, i))
                    if r.get('probs') or errs:
                        bad += 1; print('REVISAR', tag, '|', ' ; '.join(r.get('probs', [])), ('ERR ' + ' | '.join(errs[:2])) if errs else '')
                        errs.clear()
                    if i.get('wt') and os.environ.get('VER'): print('PARTIDO', tag, i['wt'])
                    if os.environ.get('SHOTS'):
                        await pg.screenshot(path=f"{OUT}/{sid}_{w}_{round(ls*100)}{'_ac' if ch else ''}.png", full_page=True)
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    # resumen
    import statistics as stt
    groups = sorted(set(t.split(' ', 1)[1] for t, i in rows))
    for g in groups:
        sel = [i for t, i in rows if t.endswith(g) and i and i.get('lines')]
        if not sel: continue
        L = sum(i['lines'] for i in sel); Sh = sum(i['shrunk'] for i in sel); Wr = sum(i['wrapped'] for i in sel)
        Wm = sum(i.get('wrappedMain', 0) for i in sel)
        print('  %-22s base %.1f-%.1f (mediana %.1f) | achicados %.0f%% | partidos %.0f%% (fuera del lado de Jesús %.0f%%)' % (g, min(i['fit'] for i in sel), max(i['fit'] for i in sel), stt.median(i['fit'] for i in sel), 100*Sh/max(1,L), 100*Wr/max(1,L), 100*Wm/max(1,L)))
    for ch in (False, True):
        sel = [i for t, i in rows if ('acordes' in t) == ch and i]
        if not sel: continue
        L = sum(i['lines'] for i in sel); Sh = sum(i['shrunk'] for i in sel); Wr = sum(i['wrapped'] for i in sel)
        print('%s: %d hojas | letra base %.1f-%.1f px (mediana %.1f) | renglones %d: achicados %d (%.0f%%), partidos %d (%.0f%%) | menor escala %.2f | acordes encimados %d | casos %s' % (
            'acordes' if ch else 'solo letra', len(sel), min(i['fit'] for i in sel), max(i['fit'] for i in sel), stt.median(i['fit'] for i in sel), L, Sh, 100*Sh/max(1,L), Wr, 100*Wr/max(1,L),
            min(i['minScale'] for i in sel), sum(i['chordOverlap'] for i in sel), dict((k, sum(1 for i in sel if i['kind']==k)) for k in 'ABC')))
    print('RESULTADO', 'OK' if not bad else 'REVISAR (%d)' % bad)
asyncio.run(main())
