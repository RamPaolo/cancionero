import asyncio
from playwright.async_api import async_playwright
A='/home/claude/app3/tools/art/'; O='/home/claude/app3/src/public/'
async def shot(pg, html, w, h, out, transparent=False):
    await pg.set_viewport_size({'width': w, 'height': h})
    await pg.set_content(html)
    await pg.wait_for_timeout(150)
    await pg.screenshot(path=out, omit_background=transparent)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        for name, svg, size, tr in [('iconos/icono-512.png','icon.svg',512,True),('iconos/icono-192.png','icon.svg',192,True),('iconos/apple-touch-icon.png','maskable.svg',180,False),('iconos/favicon-32.png','icon.svg',32,True),('iconos/icono-maskable-512.png','maskable.svg',512,False)]:
            html = f"<html><body style='margin:0;background:transparent'><img src='file://{A}{svg}' style='width:{size}px;height:{size}px;display:block'></body></html>"
            await shot(pg, html, size, size, O+name, tr)
        await pg.set_viewport_size({'width':1200,'height':630}); await pg.goto('file://'+A+'og.html'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=O+'imagenes/og.png')
        await b.close()
asyncio.run(main())
