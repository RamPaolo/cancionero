# Paso 2: arma las canciones del PDF (columnas, filas, acordes pegados a la letra de abajo, rótulos y notas)
import json, re, sys
from syl import syl_starts, L
P = json.load(open(sys.argv[1]))
OUT = sys.argv[2]
LET = re.compile('[' + L + ']')
CH = re.compile(r'^[(\[]*[A-G][#b]?(?:maj|min|aug|dim|sus|add|m|M|\+|°|ø)*\d*(?:(?:sus|add|maj|b|#)\d+)*(?:/[A-G][#b]?)?[)\],.]*$')
TITLE = re.compile(r'^\s*(\d+|[A-Z])\s*[.]?\s+([A-ZÁÉÍÓÚÜÑ¡¿].+)$')

def kind(s):
    f, sz, col, t = s['font'], s['sz'], s['col'], s['t'].strip()
    if s['yb'] < 92 or s['yb'] > 826: return 'skip'
    if f.startswith('Arimo') or f.startswith('Mochiy'): return 'skip'
    if f.startswith('OpenSans-Regular') and abs(sz - 12) < 0.05 and t.startswith('Página'): return 'skip'
    if f.startswith('OpenSans-Bold') and sz >= 14.5: return 'skip'
    if f == 'OpenSans-Bold' and col == 0xffffff: return 'warn'                 # «OJO: NO ES DEL MISAL ROMANO»
    if f.startswith('OpenSans') and sz < 6: return 'skip'                      # nombres de los diagramas de guitarra
    if f == 'OpenSans-Italic' and abs(sz - 6.5) < 0.2: return 'tono'
    if f == 'OpenSans-Italic' and t.lower().startswith('tempo'): return 'tempo'
    if f.startswith('BalsamiqSans-Bold') and 'Italic' not in f:
        if sz >= 11.5 and col == 0 and TITLE.match(t): return 'title'
        if col == 0xff945f: return 'label'
        if sz < 12 and col in (0x7a400c,): return 'bodyref'                  # «3», «4» de los enlaces dentro de la hoja
        return 'other'
    if f == 'BalsamiqSans-BoldItalic':
        if sz < 7.5: return 'dash' if set(t) <= set('-–— ') else 'author'
        if abs(sz - 8) < 0.2: return 'moment'
        return 'note'
    if f.startswith('BalsamiqSans-Regular') or f.startswith('BalsamiqSans-Italic'):
        if col == 0x6c6c6c and f.startswith('BalsamiqSans-Italic'): return 'spoken'
        return 'lyric'
    if f.startswith('OpenSans'):
        toks = t.replace(',', ' ').split()
        okc = lambda x: CH.match(x) or re.match(r'^\(?[xX]\d+\)?$', x) or x in ('-', '...', '…', 'X', 'x', '//', '0', '(', ')')
        if toks and all(okc(x) for x in toks) and any(CH.match(x) for x in toks): return 'chord'
        return 'text'
    return 'other'

def divider(pg):
    return pg.get('div') or 297.4

def rows_of(spans):
    spans = sorted(spans, key=lambda s: (s['yb'], s['x0']))
    rows = []
    for s in spans:
        for r in rows:
            fam = lambda k: 'lyric' if k in ('lyric', 'spoken') else k
            if abs(r['yb'] - s['yb']) < 2.6 and fam(r['k']) == fam(s['k']):
                r['spans'].append(s); break
        else:
            rows.append({'yb': s['yb'], 'k': s['k'], 'spans': [s]})
    for r in rows: r['spans'].sort(key=lambda s: s['x0'])
    rows.sort(key=lambda r: (r['yb'], r['spans'][0]['x0']))
    return rows

def chord_items(row):
    out = []
    for s in row['spans']:
        t, ch = s['t'], s['chars']
        i = 0
        while i < len(t):
            if t[i] == ' ': i += 1; continue
            j = i
            while j < len(t) and t[j] != ' ': j += 1
            r = i
            while r < j and not ('A' <= t[r] <= 'G' or t[r] in 'Xx.'): r += 1
            if r >= j: r = i
            out.append({'c': t[i:j], 'x0': ch[i][1], 'x1': ch[j - 1][2], 'rx': (ch[r][1] + ch[r][2]) / 2, 'sz': s['sz'], 'col': s['col']})
            i = j
    return out

def line_of(row):
    text, xs = '', []
    for s in row['spans']:
        if text:
            gap = s['x0'] - xs[-1][1]
            if gap > 2 and not text.endswith(' ') and not s['t'].startswith(' '): text += ' '; xs.append((xs[-1][1], s['x0']))
        for c in s['chars']:
            text += c[0]; xs.append((c[1], c[2]))
    return text, xs

def place(text, xs, rx):
    n = len(text)
    if n == 0: return 0
    if rx >= xs[-1][1] + 1: return n
    if rx < xs[0][0] - 1: return 0
    k = min(range(n), key=lambda q: 0 if xs[q][0] <= rx <= xs[q][1] else min(abs(rx - xs[q][0]), abs(rx - xs[q][1])))
    ss = syl_starts(text)
    if LET.match(text[k]):
        return max([s for s in ss if s <= k] or [k])
    a = k
    while a >= 0 and not LET.match(text[a]): a -= 1
    b = k
    while b < n and not LET.match(text[b]): b += 1
    da = rx - xs[a][1] if a >= 0 else 1e9
    db = xs[b][0] - rx if b < n else 1e9
    if db <= da: return b
    return max([s for s in ss if s <= a] or [a])

def inline(text, xs, chords):
    """letra con [acordes] puestos en su sílaba (nunca dentro de «(x2)»)"""
    units = []; prev = 0
    m = re.search(r'\(\s*[xX]\s*\d+\s*\)', text)
    last_letter = max([i for i, ch in enumerate(text) if LET.match(ch)] or [-1])
    for c in sorted(chords, key=lambda c: c['x0']):
        p = place(text, xs, c['rx'])
        if p > last_letter + 1 and m and p > m.start(): p = len(text)
        if m and m.start() < p < m.end(): p = m.start()
        p = max(prev, p); prev = p
        units.append((p, c['c']))
    out, last = '', 0
    for p, tok in units: out += text[last:p] + '[' + tok + ']'; last = p
    return out + text[last:]

songs = []
for pg in P:
    page = pg['page']
    div = divider(pg)
    cols = [[], []]
    for s in pg['spans']:
        if s['rot']:
            s['k'] = 'rot'
        else:
            s['k'] = kind(s)
        if s['k'] == 'skip': continue
        cx = (s['x0'] + s['x1']) / 2
        cols[0 if cx < div else 1].append(s)
    for ci, col in enumerate(cols):
        rows = rows_of(col)
        cur = None
        # canciones que siguen de la columna/página anterior
        if songs and songs[-1].get('open'): cur = songs[-1]
        pend_moment = None
        k = 0
        while k < len(rows):
            r = rows[k]
            txt = ''.join(s['t'] for s in r['spans']).strip()
            yb = r['yb']
            if r['k'] == 'moment': pend_moment = txt; k += 1; continue
            if r['k'] == 'title':
                m = TITLE.match(txt)
                if cur: cur['open'] = False
                cur = {'num': m.group(1), 'title': m.group(2).strip(), 'page': page, 'col': ci, 'moment': pend_moment, 'items': [], 'open': True, 'y0': yb}
                pend_moment = None
                songs.append(cur); k += 1; continue
            if cur is None: k += 1; continue
            if r['k'] == 'chord':
                grp = [r]; q = k + 1
                while q < len(rows) and rows[q]['k'] == 'chord' and rows[q]['yb'] - grp[0]['yb'] < 15: grp.append(rows[q]); q += 1
                nxt = rows[q] if q < len(rows) else None
                if nxt and nxt['k'] in ('lyric', 'spoken') and 1 < nxt['yb'] - grp[-1]['yb'] < 19 and nxt['yb'] - grp[0]['yb'] < 26:
                    text, xs = line_of(nxt)
                    chs = [c for g in grp for c in chord_items(g)]
                    cur['items'].append({'t': 'lyric', 'text': text, 'src': inline(text, xs, chs), 'n': len(chs), 'yb': nxt['yb'], 'page': page, 'col': ci, 'k': nxt['k'],
                                         'colr': [s['col'] for s in nxt['spans']]})
                    k = q + 1; continue
                cur['items'].append({'t': 'instr', 'text': '  '.join(c['c'] for c in chord_items(r)), 'yb': r['yb'], 'page': page, 'col': ci}); k += 1; continue
            if r['k'] in ('lyric', 'spoken'):
                text, xs = line_of(r)
                cur['items'].append({'t': 'lyric', 'text': text, 'src': text, 'n': 0, 'yb': yb, 'page': page, 'col': ci, 'k': r['k'], 'colr': [s['col'] for s in r['spans']]}); k += 1; continue
            cur['items'].append({'t': r['k'], 'text': txt, 'yb': yb, 'page': page, 'col': ci}); k += 1
        if cur and ci == 1 and False: pass
for s in songs: s.pop('open', None)
json.dump(songs, open(OUT, 'w'), ensure_ascii=False, indent=0)
print(len(songs), 'canciones')
