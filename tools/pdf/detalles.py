# Paso 4 (24 dic): trae del PDF los detalles que se habían simplificado, SIN tocar la letra ni los acordes ya revisados:
#  - los acordes que van JUNTOS en un mismo lugar: «D (A)», «B (F#m B7)», «(Dm) (Dm D)». Afuera del paréntesis: siempre / primera vuelta;
#    entre paréntesis: segunda vuelta (o de adorno). Antes cada uno caía en una sílaba distinta;
#  - el espacio entre estrofas;
#  - las rayitas de puntos que cierran un coro o una sección: en el texto, un renglón con «#» solo.
# Uso: python3 tools/pdf/spans.py cancionero.pdf spans.json && python3 tools/pdf/detalles.py cancionero.pdf spans.json data/canciones.json salida.json
import sys, re, json, difflib, unicodedata, statistics as st
import pymupdf as fitz
PDF, SP, BOOK, OUT = sys.argv[1:5]
sys.argv = ['x', SP, '/dev/null']
import importlib.util, os, io, contextlib
spec = importlib.util.spec_from_file_location('ps', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pdf_songs.py')); ps = importlib.util.module_from_spec(spec)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
with contextlib.redirect_stdout(io.StringIO()): spec.loader.exec_module(ps)
P = json.load(open(SP)); doc = fitz.open(PDF)
norm = lambda t: re.sub(r'[^a-z0-9ñ ]', '', re.sub(r'\s+', ' ', ''.join(c for c in unicodedata.normalize('NFD', t.lower().replace('ñ', '\x01')) if unicodedata.category(c) != 'Mn').replace('\x01', 'ñ'))).strip()
REP = re.compile(r'\(\s*[xX]\s*\d+\s*\)')
# ---- rayas de puntos (rellenos finos, anaranjados) por página
def rayas(pi):
    o = []
    for x in doc[pi].get_drawings():
        f, r = x.get('fill'), x['rect']
        if f and abs(f[0] - 1) < .01 and abs(f[1] - .58) < .02 and abs(f[2] - .3725) < .02 and r.height < 3 and r.width > 20: o.append((r.x0, r.x1, (r.y0 + r.y1) / 2))
    return o
def grupos(row):
    """acordes de una fila, juntados como él los escribió: [(texto, x del primero)]"""
    it = ps.chord_items(row); out = []; ab = False
    # apilados («(Dm7)» escrito encima de «C#m»): el del paréntesis va con el de abajo
    for a in [t for t in it if t['c'].startswith('(') and t['c'].endswith(')')]:
        b = next((t for t in it if t is not a and '(' not in t['c'] and t['x0'] < a['x1'] and a['x0'] < t['x1']), None)
        if b: it.remove(a); it.insert(it.index(b) + 1, {**a, 'x0': b['x1'] + 1, 'x1': b['x1'] + 2})
    for t in it:
        par = '(' in t['c']; fin = ')' in t['c']; junto = out and (ab or (par and t['x0'] - out[-1]['x1'] < 5.4) or (re.fullmatch(r'\(?[xX]\d\)?', t['c']) and t['x0'] - out[-1]['x1'] < 5.4))
        if junto: out[-1]['c'] += ' ' + t['c']; out[-1]['x1'] = t['x1']; out[-1]['n'] += 1
        else: out.append({'c': t['c'], 'x0': t['x0'], 'x1': t['x1'], 'rx': t['rx'], 'n': 1})
        ab = (ab or par) and not fin
    return out
# ---- canciones del PDF con lo que hace falta (mismo recorrido que pdf_songs.py)
songs = []
for pg in P:
    div = ps.divider(pg); cols = [[], []]; R = rayas(pg['page'] - 1)
    for s in pg['spans']:
        s['k'] = 'rot' if s['rot'] else ps.kind(s)
        if s['k'] != 'skip': cols[0 if (s['x0'] + s['x1']) / 2 < div else 1].append(s)
    for ci, col in enumerate(cols):
        rows = ps.rows_of(col); cur = songs[-1] if songs else None; k = 0
        lab = [r['yb'] for r in rows if r['k'] == 'label']
        cierra = sorted({round(y, 1) for x0, x1, y in R if (0 if (x0 + x1) / 2 < div else 1) == ci and not any(abs(y - (l - 3.5)) < 6 for l in lab)})
        evs = []
        while k < len(rows):
            r = rows[k]; tx = ''.join(s['t'] for s in r['spans']).strip()
            if r['k'] == 'title': m = ps.TITLE.match(tx); cur = {'num': m.group(1), 'title': m.group(2).strip(), 'page': pg['page'], 'it': []}; songs.append(cur); k += 1; continue
            if cur is None: k += 1; continue
            if r['k'] == 'chord':
                g = [r]; q = k + 1
                while q < len(rows) and rows[q]['k'] == 'chord' and rows[q]['yb'] - g[0]['yb'] < 15: g.append(rows[q]); q += 1
                nx = rows[q] if q < len(rows) else None
                if nx and nx['k'] in ('lyric', 'spoken') and 1 < nx['yb'] - g[-1]['yb'] < 19 and nx['yb'] - g[0]['yb'] < 26:
                    text, xs = ps.line_of(nx); one = {'spans': sorted([s for z in g for s in z['spans']], key=lambda s: s['x0'])}
                    G = grupos(one)
                    for g in G: g['pdf'] = ps.place(text, xs, g['rx'])
                    cur['it'].append({'t': 'lyric', 'text': text, 'g': G, 'yb': nx['yb'], 'col': (pg['page'], ci)}); k = q + 1; continue
                k += 1; continue
            if r['k'] in ('lyric', 'spoken'): cur['it'].append({'t': 'lyric', 'text': ps.line_of(r)[0], 'g': [], 'yb': r['yb'], 'col': (pg['page'], ci)})
            elif r['k'] in ('label', 'note'): cur['it'].append({'t': r['k'], 'text': tx, 'yb': r['yb'], 'col': (pg['page'], ci)})
            k += 1
        # cada raya que cierra, detrás del último renglón de letra que tiene encima
        for y in cierra:
            best = None
            for so in songs:
                for i in so['it']:
                    if i['t'] == 'lyric' and i['col'] == (pg['page'], ci) and i['yb'] < y + 2 and (best is None or i['yb'] > best['yb']): best = i
            if best is not None and y - best['yb'] < 40: best['fin'] = True
            else: print('raya suelta', pg['page'], ci, y)
# ---- poner los detalles en el cancionero de la app
B = json.load(open(BOOK)); log = []; nG = nE = nF = 0
key = lambda t: re.sub(r'[^a-z0-9]', '', norm(t))
usados = set()
def buscar(s):
    c = [i for i, x in enumerate(songs) if i not in usados and key(x['title']) == key(s['title']) and str(x['num']) == str(s.get('num'))] or [i for i, x in enumerate(songs) if i not in usados and key(x['title']) == key(s['title'])]
    return c[0] if c else None
plano = lambda l: re.sub(r'\[[^\]]*\]', '', l)
toks = lambda s: re.sub(r'[()\s]+', ' ', s).split()
for s in B['songs']:
    if s.get('draft'): continue
    i = buscar(s)
    if i is None: log.append((s['id'], 'no está en el PDF')); continue
    usados.add(i); it = list(songs[i]['it'])
    if s['id'] == 's21':                                                         # «Con voz de júbilo» va dentro de Teruah
        j = next((q for q, x in enumerate(songs) if key(x['title']) == key('CON VOZ DE JÚBILO')), None)
        if j is not None: usados.add(j); it += songs[j]['it']
    L = s['src'].split('\n'); la = [k for k, l in enumerate(L) if l.strip() and l[0] not in '#>!']; pl = [x for x in it if x['t'] == 'lyric' and x['text'].strip()]
    a = [norm(REP.sub('', plano(L[k]))) for k in la]; b = [norm(REP.sub('', x['text'])) for x in pl]
    par = {}
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal' or (op == 'replace' and i2 - i1 == j2 - j1):
            for p, q in zip(range(i1, i2), range(j1, j2)):
                if op == 'equal' or difflib.SequenceMatcher(None, a[p], b[q]).ratio() > .75: par[p] = q
                else: log.append((s['id'], 'letra distinta: «%s» / «%s»' % (plano(L[la[p]]), pl[q]['text'])))
        else: log.append((s['id'], '%s %s %s' % (op, [plano(L[la[p]]) for p in range(i1, i2)], [pl[q]['text'] for q in range(j1, j2)])))
    # 1) acordes juntos
    for p, q in par.items():
        l, G = L[la[p]], pl[q]['g']
        if not G: continue
        M = []; off = 0; tx = plano(l)
        for m in re.finditer(r'\[([^\]]*)\]', l):
            for c in m.group(1).split(): M.append((m.start() - off, c))
            off += len(m.group(0))
        if sorted(toks(c)[0] for _, c in M if toks(c)) != sorted(t for g in G for t in toks(g['c'])):
            log.append((s['id'], 'acordes distintos (se deja): «%s» / %s' % (l, [g['c'] for g in G]))); continue
        letra = max([k for k, ch in enumerate(tx) if ps.LET.match(ch) and not any(r.start() <= k < r.end() for r in REP.finditer(tx))] or [-1]); rp = REP.search(tx); cola = rp.start() if rp else len(tx)
        n = 0; W = []; igual = tx == pl[q]['text'].strip()
        for g in G:
            pos = M[n][0]
            if g['n'] > 1 and igual and g['pdf'] != pos: log.append((s['id'], 'lugar: datos %s / pdf %s «%s» %s' % (tx[pos:pos+8], tx[g['pdf']:g['pdf']+8], tx, g['c'])))
            pos = cola if pos > letra + 1 or (pos > letra and '(' in g['c'][:1]) else pos; n += g['n']
            if W and W[-1][0] == pos and ('(' in g['c'][:1]): W[-1][1] += ' ' + g['c']
            else: W.append([pos, g['c']])
        # «Dm (D) (Dm)» al final de un renglón con (x2): el Dm va en su sílaba y las dos vueltas, sobre el «(x2)»
        if rp and W and W[-1][0] < cola and len(re.findall(r'\([^)]*\)', W[-1][1])) >= 2 and W[-1][1][0] != '(':
            m0, p0 = W[-1][1].split(' ', 1); W[-1][1] = m0; W.append([cola, p0])
        out, last = '', 0
        for pos, c in W: out += tx[last:pos] + '[' + c + ']'; last = pos
        out += tx[last:]
        if out != l: nG += 1; L[la[p]] = out
    # 2) espacios entre estrofas y rayas de puntos (de abajo hacia arriba, para no correr los índices)
    inv = {q: p for p, q in par.items()}; dy = [pl[q + 1]['yb'] - pl[q]['yb'] for q in range(len(pl) - 1) if pl[q]['col'] == pl[q + 1]['col']]
    entre = lambda q: [x for x in it if x['t'] in ('label', 'note') and x['col'] == pl[q]['col'] and pl[q]['yb'] < x['yb'] < pl[q + 1]['yb']]
    ok = [d for d, q in zip(dy, [q for q in range(len(pl) - 1) if pl[q]['col'] == pl[q + 1]['col']]) if not entre(q)]; md = st.median(ok) if ok else 26
    ins = {}
    for q in range(len(pl)):
        if q not in inv: continue
        k = la[inv[q]]; sig = L[k + 1] if k + 1 < len(L) else None
        if pl[q].get('fin'): ins[k] = '#'
        # la estrofa siguiente empieza en la otra columna o en la otra página
        if q + 1 < len(pl) and q + 1 in inv and pl[q]['col'] != pl[q + 1]['col'] and la[inv[q + 1]] == k + 1 and k not in ins and re.search(r'([.!?]|\(\s*[xX]\s*\d+\s*\))\s*$', pl[q]['text']): ins[k] = ''; log.append((s['id'], 'otra columna: «%s» / «%s»' % (pl[q]['text'], pl[q + 1]['text'])))
        if q + 1 < len(pl) and q + 1 in inv and pl[q]['col'] == pl[q + 1]['col'] and not entre(q) and pl[q + 1]['yb'] - pl[q]['yb'] > 1.2 * md and la[inv[q + 1]] == k + 1 and k not in ins: ins[k] = ''
    for k in sorted(ins, reverse=True):
        if ins[k] == '#':
            # ¿hace falta decirlo? Si después viene un renglón en blanco y la parte no tiene otro adentro, ya se cierra sola
            j = k; blanco = False
            while j >= 0 and not (L[j].startswith('#') and L[j].strip('# ')): blanco = blanco or not L[j].strip() or (j < k and ins.get(j) == ''); j -= 1
            sig = L[k + 1] if k + 1 < len(L) else ''
            if j < 0 or (not blanco and (not sig.strip() or sig.startswith('#') or sig.startswith('>'))): continue
            L.insert(k + 1, '#'); nF += 1
        else: L.insert(k + 1, ''); nE += 1
    s['src'] = '\n'.join(l.rstrip() for l in L)
# las canciones hechas en la app (no están en el PDF): cada acorde al comienzo de su sílaba (en el editor de antes, al tocar la letra caía corrido)
for s in B['songs']:
    if not re.match(r'u[a-z0-9]{6,}$', s['id']): continue
    L = s['src'].split('\n')
    for k, l in enumerate(L):
        if not l.strip() or l[0] in '#>!': continue
        t = plano(l); ss = ps.syl_starts(t); off = 0; out = ''; last = 0
        for m in re.finditer(r'\[([^\]]*)\]', l):
            p = m.start() - off; off += len(m.group(0)); q = max([x for x in ss if x <= p] or [p]) if p < len(t) and t[p].isalpha() else p
            out += t[last:q] + '[' + m.group(1) + ']'; last = q
        L[k] = out + t[last:]
    s['src'] = '\n'.join(L)
B['version'] = __import__('datetime').datetime.now(__import__('datetime').timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'); B['pubBy'] = 'claude'
json.dump(B, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('renglones con acordes juntos', nG, '| espacios entre estrofas', nE, '| cierres', nF)
for x in log: print(*x)
