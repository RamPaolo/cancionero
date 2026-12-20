# Dónde queda cada renglón en la pantalla (para simular qué se ve): Tocar (con acordes) y la hoja de letras, en varios tamaños de celular
import asyncio, subprocess, sys, time, json, os
from playwright.async_api import async_playwright
D='/home/claude/codigo/dist'; book=json.load(open('/home/claude/codigo/data/canciones.json')); IDS=[s['id'] for s in book['songs'] if not s.get('draft')]
JS="""() => { const L = {}; for (const el of document.querySelectorAll('[data-i]')) { const r = el.getBoundingClientRect(); if (!r.height || L[el.dataset.i]) continue; L[el.dataset.i] = [Math.round(r.top + scrollY), Math.round(r.bottom + scrollY)]; }
 const q = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }; const tb = q('.topbar'), dk = q('.play-dock'); const fs = [...document.querySelectorAll('.ln-ly')].map((e) => parseFloat(getComputedStyle(e).fontSize));
 return { L, alto: document.documentElement.scrollHeight, vh: innerHeight, barra: tb ? Math.round(tb.bottom) : 0, pie: dk ? Math.round(innerHeight - dk.top) : 0, fs: fs.length ? Math.min(...fs) : 0 }; }"""
async def main():
    srv=subprocess.Popen([sys.executable,'-m','http.server','8791','-d',D],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(0.7); out={}
    try:
        async with async_playwright() as p:
            b=await p.chromium.launch()
            for nm,W,H in [('poco',393,820),('zoom',320,667)]:
                ctx=await b.new_context(viewport={'width':W,'height':H},locale='es-PE'); pg=await ctx.new_page()
                await ctx.add_init_script("localStorage.setItem('fdp3.settings', JSON.stringify({brokerOverride:['ws://localhost:1']}))")
                for vista,ruta,sel in [('tocar','/tocar/c-%s','.play-sheet .ln'),('hoja','/cantar/%s','.paper .ln')]:
                    o=out.setdefault(nm+'_'+vista,{})
                    for i in IDS:
                        await pg.goto(f'http://localhost:8791/?nosw&x={i}#'+ruta%i); await pg.wait_for_selector(sel,timeout=9000); await pg.wait_for_timeout(220); o[i]=await pg.evaluate(JS)
                await ctx.close()
            await b.close()
    finally: srv.terminate()
    json.dump(out,open('/home/claude/ear/geo/geo.json','w'))
    for k,o in out.items():
        import statistics as st
        fr=[v['alto']/v['vh'] for v in o.values()]; let_=[ (max(x[1] for x in v['L'].values())-min(x[0] for x in v['L'].values()))/(v['vh']-v['barra']-v['pie']) for v in o.values() if v['L']]
        print(k,'barra',next(iter(o.values()))['barra'],'pie',next(iter(o.values()))['pie'],'| letra en pantallas: mediana',round(st.median(let_),2),'max',round(max(let_),2),'| entran enteras',sum(x<=1 for x in let_),'de',len(let_),'| hasta 1,5 pantallas',sum(x<=1.5 for x in let_),'| letra más chica mediana',st.median([v['fs'] for v in o.values()]))
asyncio.run(main())
