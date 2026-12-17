# Sílabas en español (inicio de cada sílaba), para poner cada acorde al inicio de su sílaba
import re
L = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ'
VOW = 'aeiouáéíóúü'; STRONG = 'aeoáéó'; ACCW = 'íú'
INSEP = set('pr br tr dr cr gr fr kr pl bl cl gl fl kl'.split())
def hiatus(x, y): return x in ACCW or y in ACCW or (x in STRONG and y in STRONG)
def word_syl(w):
    units = []; i = 0
    while i < len(w):
        ch, nx = w[i], w[i+1] if i+1 < len(w) else ''; nn = w[i+2] if i+2 < len(w) else ''
        if (ch, nx) in (('c','h'),('l','l'),('r','r')): units.append((i, False, ch+nx)); i += 2; continue
        if ch in 'qg' and nx == 'u' and nn and nn in 'eiéí': units.append((i, False, ch+'u')); i += 2; continue
        if ch == 'y': units.append((i, i > 0 and (not nx or nx not in VOW), 'i')); i += 1; continue
        units.append((i, ch in VOW, ch)); i += 1
    nuc = []; cur = None
    for k, u in enumerate(units):
        if not u[1]: continue
        if cur and cur[1] == k-1 and not hiatus(units[k-1][2], u[2]): cur[1] = k
        else: cur = [k, k]; nuc.append(cur)
    st = [0]
    for n in range(1, len(nuc)):
        a = nuc[n-1][1] + 1; b = nuc[n][0]; c = b - a
        if c <= 0: s = b
        elif c == 1: s = a
        elif c == 2: s = a if units[a][2] + units[a+1][2] in INSEP else a + 1
        else: s = b - 2 if units[b-2][2] + units[b-1][2] in INSEP else b - 1
        st.append(units[s][0])
    return st
def syl_starts(text):
    out = []
    for m in re.finditer('[' + L + ']+', text):
        out += [m.start() + s for s in word_syl(m.group(0).lower())]
    return out
