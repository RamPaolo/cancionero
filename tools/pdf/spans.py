# Extrae todos los textos del PDF con fuente, tamaño, color y posición de cada carácter (paso 1)
import pymupdf as fitz, json, sys
PDF, OUT = sys.argv[1], sys.argv[2]
d = fitz.open(PDF)
pages = []
for pi, p in enumerate(d):
    R = p.get_text('rawdict')
    spans = []
    for b in R['blocks']:
        for l in b.get('lines', []):
            dirx = l.get('dir', (1, 0))
            for s in l['spans']:
                t = ''.join(c['c'] for c in s['chars'])
                if not t.strip(): continue
                x0, y0, x1, y1 = s['bbox']
                spans.append({'t': t, 'font': s['font'].split('+')[-1], 'sz': round(s['size'], 2), 'col': s['color'],
                              'x0': round(x0, 2), 'x1': round(x1, 2), 'y0': round(y0, 2), 'y1': round(y1, 2), 'yb': round(s['origin'][1], 2),
                              'rot': abs(dirx[1]) > 0.5,
                              'chars': [[c['c'], round(c['bbox'][0], 2), round(c['bbox'][2], 2)] for c in s['chars']]})
    links = []
    for ln in p.get_links():
        if ln.get('uri'): links.append({'uri': ln['uri'], 'r': [round(v, 1) for v in ln['from']]})
    pages.append({'page': pi + 1, 'w': p.rect.width, 'h': p.rect.height, 'spans': spans, 'links': links})
json.dump(pages, open(OUT, 'w'), ensure_ascii=False)
print('ok', len(pages), 'pages', sum(len(p['spans']) for p in pages), 'spans', sum(len(p['links']) for p in pages), 'links')
