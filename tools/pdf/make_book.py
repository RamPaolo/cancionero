# Paso 3: arma el cancionero de la app (data/canciones.json) con el PDF nuevo (dic 2026)
# Base: las 64 canciones ya revisadas a mano (songs.json del 12-10). Del PDF nuevo se toman:
#  - la posición de cada acorde (regla de la sílaba) en los renglones con la misma letra,
#  - los acordes que Ram cambió en el PDF (se anotan en el registro),
#  - las canciones nuevas y el orden de la misa por partes (Entrada, Perdón, ...).
import json, re, unicodedata, difflib, sys, datetime
OLD = json.load(open(sys.argv[1]))          # songs.json (12-10, revisado)
NEW = json.load(open(sys.argv[2]))          # pdf_songs.json (PDF de dic 2026)
OUT = sys.argv[3]
LOG = []
def log(sid, title, msg): LOG.append({'id': sid, 'title': title, 'msg': msg})
def nk(t): return re.sub(r'[^A-Z0-9]', '', unicodedata.normalize('NFD', t.upper()).encode('ascii', 'ignore').decode())
def norm(t): return re.sub(r'\s+', ' ', unicodedata.normalize('NFC', t).replace(' ', ' ')).strip()
def strip_ch(l): return re.sub(r'\[[^\]]*\]', '', l)
def chords(l): return [c for c in re.findall(r'\[([^\]]*)\]', l) if c not in ('...', '…')]
def is_lyric(l): return l.strip() and l[0] not in '#>!'
def clean_new(src):
    src = re.sub(r'\[(\.\.\.|…)\]', '', src)
    return src.strip()

# ---------- secciones del cancionero (como en el PDF) ----------
SECTIONS = [
    {'id': 'avivamiento', 'name': 'Avivamiento', 'sub': 'Alabanzas de gozo', 'color': '#c8326b'},
    {'id': 'popurri1', 'name': 'Popurrí 1', 'sub': 'Alabanzas de gozo · Animando tu misa', 'color': '#d9822b', 'medley': True},
    {'id': 'popurri2', 'name': 'Popurrí 2', 'sub': 'Alabanzas de gozo · RCC Perú', 'color': '#4f6bd8', 'medley': True},
    {'id': 'popurri3', 'name': 'Popurrí 3', 'sub': 'Alabanzas de gozo', 'color': '#2f9e6b', 'medley': True},
    {'id': 'popurri4', 'name': 'Popurrí 4', 'sub': 'Alabanzas de gozo · RCC Siloé', 'color': '#c0392b', 'medley': True},
    {'id': 'rcces', 'name': 'Selección RCCES', 'sub': 'Horah, hebreas y mesiánicas', 'color': '#8a5a17'},
    {'id': 'teruah', 'name': 'Popurrí Teruah', 'sub': 'Alabanzas de gozo', 'color': '#3aa6c9', 'medley': True},
    {'id': 'popurri5', 'name': 'Popurrí 5', 'sub': 'Cantos de alabanza', 'color': '#5d7bb5', 'medley': True},
    {'id': 'popurri6', 'name': 'Popurrí 6', 'sub': 'Cantos de alabanza', 'color': '#d94b3d', 'medley': True},
    {'id': 'popurri7', 'name': 'Popurrí 7', 'sub': 'Cantos de alabanza', 'color': '#555c66', 'medley': True},
    {'id': 'espiritu', 'name': 'Llamado', 'sub': 'Invocación y alabanzas al Espíritu Santo', 'color': '#c9a227'},
    {'id': 'misa', 'name': 'Misa', 'sub': 'Cantos de misa · Misal Romano', 'color': '#5b8a57'},
]
def section_of(num, page):
    if page >= 23: return 'misa'
    if page <= 2: return 'avivamiento'
    if page == 3: return 'popurri1'
    if page == 4: return 'popurri2'
    if page == 5: return 'popurri3'
    if 6 <= page <= 8: return 'popurri4'
    if page in (9, 10, 19): return 'rcces'
    if page in (11, 12): return 'teruah'
    if page in (13, 14): return 'popurri5'
    if 15 <= page <= 17: return 'popurri6'
    if page == 18: return 'popurri7'
    return 'espiritu'

# ---------- partes de la misa (encabezados de las páginas 23-32) ----------
MASS = [
    {'id': 'entrada', 'n': 1, 'name': 'Entrada', 'misas': ['diaria', 'dominical'],
     'when': 'Entrada del sacerdote.', 'words': 'Ninguna (de pie).'},
    {'id': 'perdon', 'n': 2, 'name': 'Perdón', 'misas': ['diaria', 'dominical'],
     'when': 'Perdón de nuestros pecados.', 'words': '«…perdone nuestros pecados y nos lleve a la vida eterna. Amén.»'},
    {'id': 'gloria', 'n': None, 'name': 'Gloria', 'misas': ['dominical'], 'optional': True,
     'note': 'Solo misa dominical y fiestas (opcional). No en Adviento ni en Cuaresma.',
     'when': 'Después del perdón y antes de sentarse.', 'words': 'Apenas termine el canto de perdón.'},
    {'id': 'aleluya', 'n': 3, 'name': 'Aleluya', 'misas': ['diaria', 'dominical'], 'noLent': True,
     'when': 'Después de la 1.ª lectura y el salmo responsorial, antes del Evangelio.', 'words': 'Apenas termine el salmo.',
     'dominical': {'when': 'Después de la 1.ª y la 2.ª lectura.', 'words': '«Palabra de Dios. Te alabamos, Señor.»'}},
    {'id': 'ofertorio', 'n': 4, 'name': 'Ofertorio', 'misas': ['diaria', 'dominical'],
     'when': 'El sacerdote va al altar.', 'words': '«…nuestras súplicas y nuestra acción de gracias, por Jesucristo, nuestro Señor. Amén.»',
     'dominical': {'when': 'Entregando las ofrendas de pan, vino, uvas, flores y velas.'}},
    {'id': 'santo', 'n': 5, 'name': 'Santo', 'misas': ['diaria', 'dominical'],
     'when': 'Después de «Levantemos el corazón» y «Demos gracias al Señor».', 'words': '«…unidos a los ángeles y a los santos cantamos el himno de tu gloria.»'},
    {'id': 'cordero', 'n': 6, 'name': 'Cordero de Dios', 'misas': ['diaria', 'dominical'],
     'when': 'El sacerdote regresa al altar y parte la hostia.', 'words': 'Ninguna.'},
    {'id': 'comunion', 'n': 7, 'name': 'Comunión', 'misas': ['diaria', 'dominical'],
     'when': 'El sacerdote comulgó y pasa a dar la Eucaristía.', 'words': '«Señor, no soy digno de que entres en mi casa, pero una palabra tuya bastará para sanarme.»'},
    {'id': 'postcomunion', 'n': 8, 'name': 'Post comunión', 'misas': ['diaria', 'dominical'],
     'when': 'De rodillas, habiendo comulgado y/o guardado el copón en el sagrario.', 'words': 'Hasta antes de «Oremos».'},
    {'id': 'final', 'n': 9, 'name': 'Final', 'misas': ['diaria', 'dominical'],
     'when': 'Después de la bendición, a la salida del sacerdote.', 'words': '«Pueden ir en paz.» «Demos gracias a Dios.»'},
]
PAGE_PART = {23: 'entrada', 24: 'perdon', 25: 'gloria', 26: 'aleluya', 27: 'ofertorio', 28: 'santo', 29: 'cordero', 30: 'comunion', 31: 'postcomunion', 32: 'final'}

# ---------- emparejar canciones viejas con las del PDF nuevo ----------
NEWN = [s for s in NEW if s['page'] != 33 and not (s['title'] == 'CON VOZ DE JÚBILO')]   # la 33 repite la 32; la 22 va dentro de Teruah
used = set(); pairs = []
for o in OLD:
    cands = [i for i, s in enumerate(NEWN) if nk(s['title']) == nk(o['title']) and i not in used]
    if len(cands) > 1: cands = [i for i in cands if str(NEWN[i]['num']) == str(o['num'])] or cands
    assert cands, o['title']
    used.add(cands[0]); pairs.append((o, NEWN[cands[0]]))

# cambios de letra que Ram hizo en el PDF (lo demás que difiere son erratas ya corregidas en la app)
TEXT_EDITS = {
    ('s29', 'ven, ven, ven, acércate de mí. (x2)'): 'ven, ven, ven, acércate a mí. (x2)',
    ('s32', 'porque han llegado la bodas,'): 'porque han llegado las bodas,',
}
def apply_text_edit(sid, line):
    t = strip_ch(line)
    for (i, old_t), new_t in TEXT_EDITS.items():
        if i == sid and norm(t) == norm(old_t):
            # misma cantidad de letras salvo la diferencia: se rehace con las posiciones de los acordes por palabra
            sm = difflib.SequenceMatcher(None, old_t, new_t, autojunk=False)
            units = [(m.start(), m.group(1)) for m in re.finditer(r'\[([^\]]*)\]', line)]
            plain_pos = []; off = 0
            for m in re.finditer(r'\[([^\]]*)\]', line):
                plain_pos.append(m.start() - off); off += len(m.group(0))
            mp = {}
            for a, b, n in sm.get_matching_blocks():
                for k in range(n + 1): mp[a + k] = b + k
            out, last = '', 0
            for p, (_, tok) in sorted(zip([mp.get(p, p) for p in plain_pos], units)):
                out += new_t[last:p] + '[' + tok + ']'; last = p
            return out + new_t[last:], True
    return line, False

def merge(o, n):
    sid = o['id']
    lines = o['src'].split('\n')
    A_idx = [i for i, l in enumerate(lines) if is_lyric(l)]
    B = [clean_new(it['src']) for it in n['items'] if it['t'] == 'lyric' and it['text'].strip()]
    at = [norm(strip_ch(lines[i])) for i in A_idx]; bt = [norm(strip_ch(x)) for x in B]
    sm = difflib.SequenceMatcher(None, at, bt, autojunk=False)
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == 'equal':
            for i, j in zip(range(i1, i2), range(j1, j2)):
                li = A_idx[i]; a = lines[li]; b = B[j]
                if norm(a) == norm(b): continue
                ca, cb = chords(a), chords(b)
                if ca == cb:
                    # misma lista de acordes: se toma la posición del PDF (sílaba), salvo junto a «(x2)»
                    m = re.search(r'\(\s*[xX]\s*\d+\s*\)', strip_ch(b))
                    if m:
                        pos = []; off = 0
                        for mm in re.finditer(r'\[([^\]]*)\]', b): pos.append(mm.start() - off); off += len(mm.group(0))
                        if any(p >= m.start() for p in pos): continue
                    lines[li] = b
                elif not cb:
                    log(sid, o['title'], 'El PDF no trae acordes en «%s»: se dejaron los de antes' % norm(strip_ch(a)))
                else:
                    log(sid, o['title'], 'Acordes cambiados según el PDF: «%s» → «%s»' % (a.strip(), b.strip()))
                    lines[li] = b
        elif op == 'replace' and (i2 - i1) == (j2 - j1):
            for i, j in zip(range(i1, i2), range(j1, j2)):
                li = A_idx[i]
                new_line, ok = apply_text_edit(sid, lines[li])
                if ok:
                    log(sid, o['title'], 'Letra según el PDF: «%s» → «%s»' % (norm(strip_ch(lines[li])), norm(strip_ch(new_line))))
                    lines[li] = new_line
        elif op != 'replace' and sid != 's21':
            log(sid, o['title'], 'REVISAR: %s %s %s' % (op, at[i1:i2], bt[j1:j2]))
    return '\n'.join(lines)

def items_to_src(s):
    out = []; prev_y = None
    for it in s['items']:
        t = it['t']
        if t == 'lyric':
            if prev_y is not None and it['yb'] - prev_y > 36 and out and out[-1] != '': out.append('')
            out.append(clean_new(it['src'])); prev_y = it['yb']
        elif t == 'label': out.append('# ' + it['text'].strip()); prev_y = it['yb']
        elif t == 'note': out.append('> ' + it['text'].strip()); prev_y = it['yb']
        elif t == 'instr': out.append('! ' + ' '.join('[%s]' % c for c in it['text'].split())); prev_y = it['yb']
    while out and out[-1] == '': out.pop()
    return '\n'.join(out)

songs = []
ref_of = {o['id']: o for o in OLD}
for o, n in pairs:
    src = merge(o, n)
    sec = section_of(n['num'], n['page'])
    song = {'id': o['id'], 'num': n['num'] if not str(n['num']).isdigit() else int(n['num']), 'title': o['title'], 'author': o.get('author', ''),
            'section': sec, 'page': n['page'], 'src': src, 'refs': o.get('refs', [])}
    if o.get('refText'): song['refText'] = o['refText']
    if o.get('key'): song['key'] = o['key']
    if sec == 'misa': song['mass'] = [PAGE_PART[n['page']]]
    songs.append(song)

# ---------- canciones nuevas del PDF de diciembre ----------
def new_song(title, page, sid, **kw):
    s = next(x for x in NEWN if x['title'] == title and x['page'] == page)
    song = {'id': sid, 'num': int(s['num']) if s['num'].isdigit() else s['num'], 'title': title, 'author': next((it['text'] for it in s['items'] if it['t'] == 'author'), ''),
            'section': section_of(0, page), 'page': page, 'src': items_to_src(s), 'refs': [], 'new': '2026-12'}
    if song['section'] == 'misa': song['mass'] = [PAGE_PART[page]]
    song.update(kw)
    log(sid, title, 'Canción nueva del PDF de diciembre')
    return song
lev = new_song('LEVANTA LAS MANOS', 2, 's65', refs=[])
lev['src'] = lev['src'].replace('\n[D]Ale ale ale,', '\n\n[D]Ale ale ale,').replace('(x2)\nA[D]laba a Je', '(x2)\n\nA[D]laba a Je')
santo = new_song('SANTO, SANTO', 28, 's66')
santo['src'] = '> OJO: no es el texto del Misal Romano\n' + santo['src']
sss = new_song('SSS', 29, 's67', draft=True)
sss['title'] = 'CORDERO DE DIOS (borrador)'
sss['src'] = '> Borrador: en el PDF figura como «SSS», todavía sin letra (solo acordes)\n' + '\n'.join(
    '! ' + ' '.join('[%s]' % c for c in re.findall(r'\[([^\]]+)\]', l)) if l.startswith('[') else l for l in sss['src'].split('\n'))
songs += [lev, santo, sss]
# arreglos de estructura (faltaba el espacio entre el coro y la estrofa que sigue)
for so in songs:
    if so['id'] == 's62':
        so['src'] = so['src'].replace('Oh Se[D]ñor, nos reu[Em]niremos [A]en tu a[D]mor.\nEl Se[D]ñor', 'Oh Se[D]ñor, nos reu[Em]niremos [A]en tu a[D]mor.\n\nEl Se[D]ñor')
        log('s62', so['title'], 'Se separó el coro de la estrofa 2 (faltaba el espacio)')

# orden: como en el PDF (página, columna y posición), la misa por partes
order = {}
for i, s in enumerate(NEWN): order[(nk(s['title']), s['page'])] = (s['page'], s['col'], s.get('y0', 0), i)
def okey(s):
    t = 'SSS' if s['id'] == 's67' else s['title']
    return order.get((nk(t), s['page']), (999, 0, 0, 0))
songs.sort(key=okey)

# autor de la 49 (Gloria) y otros que estaban pegados a notas ya vienen arreglados en songs.json
book = {
    'format': 'cancionero-fdp/3',
    'version': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
    'source': 'PDF «Cancionero - Renovación Carismática Católica» (10-12-2026), 33 páginas',
    'book': {
        'name': 'Fuego de Pentecostés',
        'kind': 'Cancionero',
        'subtitle': 'Renovación Carismática Católica',
        'by': 'Paolo',
        'group': 'Grupo de oración de la Renovación Carismática Católica',
        'place': 'Cusco, Perú',
        'meeting': 'Sábados, 6:00 p. m.',
        'contact': {'name': 'Paolo', 'whatsapp': '', 'note': ''},
        'invite': 'Si estas canciones te ayudan a alabar a Dios, ven a cantarlas con nosotros.',
    },
    'sections': SECTIONS,
    'mass': MASS,
    'songs': songs,
}
json.dump(book, open(OUT, 'w'), ensure_ascii=False, indent=1)
json.dump(LOG, open(OUT.replace('.json', '.registro.json'), 'w'), ensure_ascii=False, indent=1)
print(len(songs), 'canciones;', len(LOG), 'anotaciones')
for l in LOG: print(' -', l['id'], l['title'][:28], '|', l['msg'][:150])
