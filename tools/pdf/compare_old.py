# Compara las canciones del PDF nuevo con songs.json (versión del 12-10 ya corregida)
import json, re, unicodedata, difflib, sys
NEW = json.load(open('/home/claude/pdfwork/new/pdf_songs.json'))
OLD = json.load(open('/home/claude/old/proyecto/songs.json'))
def nk(t): return re.sub(r'[^A-Z0-9]', '', unicodedata.normalize('NFD', t.upper()).encode('ascii', 'ignore').decode())
def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t).replace(' ', ' ')).strip()
def strip_ch(l): return re.sub(r'\[[^\]]*\]', '', l)
def chords(l): return re.findall(r'\[([^\]]*)\]', l)
def old_lines(src): return [l for l in src.split('\n') if l.strip() and l[0] not in '#>!']
def new_lines(s): return [it['src'] for it in s['items'] if it['t'] == 'lyric' and it['text'].strip()]
pairs = []
used = set()
for o in OLD:
    cands = [i for i, s in enumerate(NEW) if nk(s['title']) == nk(o['title']) and i not in used]
    if len(cands) > 1:
        c2 = [i for i in cands if str(NEW[i]['num']) == str(o['num'])]
        cands = c2 or cands
    if not cands: print('NO MATCH', o['num'], o['title']); continue
    i = cands[0]; used.add(i); pairs.append((o, NEW[i]))
tot_same = tot = 0
report = []
for o, n in pairs:
    A = old_lines(o['src']); B = new_lines(n)
    at = [norm(strip_ch(x)) for x in A]; bt = [norm(strip_ch(x)) for x in B]
    sm = difflib.SequenceMatcher(None, at, bt, autojunk=False)
    txt_ops = [op for op in sm.get_opcodes() if op[0] != 'equal']
    chdiff = 0; posdiff = 0
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op != 'equal': continue
        for i, j in zip(range(i1, i2), range(j1, j2)):
            tot += 1
            if chords(A[i]) != chords(B[j]): chdiff += 1
            elif norm(A[i]) != norm(B[j]): posdiff += 1
            else: tot_same += 1
    report.append((o['num'], o['title'], n['page'], len(A), len(B), len(txt_ops), chdiff, posdiff))
    if txt_ops and '-v' in sys.argv:
        print('==', o['num'], o['title'])
        for op, i1, i2, j1, j2 in txt_ops:
            print('  ', op, '\n     OLD:', at[i1:i2], '\n     NEW:', bt[j1:j2])
print('equal-text lines:', tot, 'identical incl chords:', tot_same)
for r in report: print(r)
print('new songs not matched:', [(s['num'], s['title'], s['page']) for i, s in enumerate(NEW) if i not in used])
