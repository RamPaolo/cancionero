/* Editor de canciones: datos, letra con acordes (tocando cada sílaba, ver EditorLetra; o como texto) y vista previa */
import { useMemo, useRef, useState } from 'preact/hooks';
import { go, back, route } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Seg, Btn, Field, Chip, Sheet, MenuItem, useConfirm, Empty } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import { songById, saveSong, deleteSong, revertSong, sections, massParts, notify, setting, setSetting, book, displayTitle, isAdmin, inbox, decisions, credits } from '../state/store.js';
import { propose } from '../sync/buzon.js';
import { buildModel } from '../lib/song.js';
import { EditorLetra } from '../ui/EditorLetra.jsx';
import { esQuechua } from '../state/misa.js';
import { isChordTok, diatonic, chordOf, keyName } from '../lib/music.js';

/* «acordes arriba, letra abajo» (como se copia de internet) → letra con [acordes] */
export function importChordsOverLyrics(text) {
  const lines = String(text || '').replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
  const isChordLine = (l) => {
    const toks = l.trim().split(/\s+/).filter(Boolean);
    if (!toks.length) return false;
    const ok = toks.filter((t) => isChordTok(t.replace(/[|/]+$/g, '')) || /^\(?[xX]\d+\)?$/.test(t) || /^[|/-]+$/.test(t));
    return ok.length === toks.length && toks.some((t) => isChordTok(t.replace(/[|/]+$/g, '')));
  };
  const header = (l) => {
    const m = /^\s*\[?\s*(coro|estribillo|verso|estrofa|puente|intro|final|pre-?coro|sección|seccion)\s*(\d*)\s*\]?\s*:?\s*$/i.exec(l);
    return m ? '# ' + (m[1] + (m[2] ? ' ' + m[2] : '')).toUpperCase() : null;
  };
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const h = header(l);
    if (h) { out.push(h); continue; }
    if (isChordLine(l)) {
      const chords = [];
      const re = /\S+/g; let m;
      let ab = false, fin = -9;                                                  // «E (A)» y «(A B7) (A)»: lo que va entre paréntesis es del mismo lugar
      while ((m = re.exec(l))) {
        const t = m[0].replace(/[|/]+$/g, ''), u = chords[chords.length - 1]; if (!isChordTok(t)) { ab = false; continue; }
        if (u && (ab || (t[0] === '(' && m.index - fin <= 2))) u.tok += ' ' + t; else chords.push({ col: m.index, tok: t });
        ab = (ab || t[0] === '(') && !/\)$/.test(t); fin = m.index + m[0].length;
      }
      const nx = lines[i + 1];
      if (nx != null && nx.trim() && !isChordLine(nx) && !header(nx)) {
        let lyric = nx;
        const need = Math.max(0, ...chords.map((c) => c.col)) - lyric.length;
        if (need > 0) lyric += ' '.repeat(need);
        let res = '', last = 0;
        for (const c of chords.sort((a, b) => a.col - b.col)) { res += lyric.slice(last, c.col) + '[' + c.tok + ']'; last = c.col; }
        res += lyric.slice(last);
        out.push(res.replace(/\s+$/, '').replace(/^\s+/, (s) => (s.length > 2 ? '' : s)));
        i++;
      } else out.push('! ' + chords.map((c) => '[' + c.tok + ']').join(' '));
      continue;
    }
    out.push(l.replace(/\s+$/, ''));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function SongEditor({ id }) {
  const isNew = !id || id === 'nueva';
  const orig = isNew ? null : songById.value.get(id);
  // los demás no editan: lo que cambian se le manda al encargado como propuesta
  const lector = !isAdmin.value;
  // el encargado puede abrir una propuesta para retocarla antes de aprobarla
  const fromProp = isAdmin.value && route.value.q.propuesta ? inbox.value[route.value.q.propuesta] : null;
  const [s, setS] = useState(() => {
    const b = orig ? { ...orig } : { title: '', author: '', section: '', src: '', refs: [], key: '' };
    return fromProp ? { ...b, ...fromProp.song, section: b.section || fromProp.song.section || '' } : b;
  });
  const [sendOpen, setSendOpen] = useState(false);
  const [note, setNote] = useState('');
  const [myName, setMyName] = useState(setting('name') || '');
  const [mode, setMode] = useState('visual');
  const [datos, setDatos] = useState(isNew || lector);          // los datos (título, tono…): abiertos solo en una nueva
  const [paste, setPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [confirm, confirmUi] = useConfirm();
  const [dirty, setDirty] = useState(false);
  const model = useMemo(() => buildModel(s), [s.src, s.key]);
  const fmt = useMemo(() => chordFormatter({ shift: 0, notation: setting('notation'), key: model.key, keepSpelling: true }), [model]);
  // deshacer y rehacer (la letra): lo que se escribe seguido cuenta como un solo paso
  const H = useRef({ a: [], d: [], at: 0 }), [, tic] = useState(0);
  const upd = (k, v) => {
    if (k === 'src') { const h = H.current, t = Date.now(); if (mode !== 'texto' || t - h.at > 900 || !h.a.length) { h.a.push(s.src); if (h.a.length > 80) h.a.shift(); } h.d = []; h.at = t; }
    setS((x) => ({ ...x, [k]: v })); setDirty(true);
  };
  const vuelve = (de, a) => { const h = H.current; if (!h[de].length) return; h[a].push(s.src); const v = h[de].pop(); h.at = 0; setS((x) => ({ ...x, src: v })); setDirty(true); tic((x) => x + 1); };
  const keyGuess = model.key;
  const palette = useMemo(() => {
    const used = []; const seen = new Set();
    for (const l of model.lines) if (l.segs) for (const sg of l.segs) if (sg.c && chordOf(sg.c) && !seen.has(sg.c)) { seen.add(sg.c); used.push(sg.c); }
    const dia = diatonic(keyGuess).map((d) => d.name);
    const quinta = dia[4].replace(/m$|dim$/, ''), extra = [...(dia.includes(quinta) ? [] : [quinta]), quinta + '7'];         // en tono menor, la quinta mayor (A y A7 en Dm)
    const limpio = [...new Set(used.map((u) => u.replace(/[()]/g, '')))];
    return { dia: [...dia, ...extra], used: limpio.filter((u) => !dia.includes(u) && !extra.includes(u)).slice(0, 14) };
  }, [model, keyGuess]);
  if (!isNew && !orig) return <Page env="crear" title="Canción" backTo="/crear"><Empty title="No encontré esta canción" /></Page>;

  const save = () => {
    if (!s.title.trim()) { notify('Ponle un título a la canción', { kind: 'bad' }); return; }
    if (lector) { setSendOpen(true); return; }
    const nid = saveSong({ ...s, title: s.title.trim(), ...(fromProp && fromProp.kind === 'new' ? { by: fromProp.by || 'alguien del grupo' } : {}) });
    setDirty(false);
    if (fromProp) {
      decisions.value = { ...decisions.value, [fromProp.id]: { ok: true, note: '', at: Date.now(), title: s.title, by: fromProp.by, kind: fromProp.kind, songId: nid } };
      notify('Aprobada (con tus retoques): le llega a todos en un minuto', { kind: 'ok', ms: 4000 });
      go('/grupo', { replace: true });
      return;
    }
    notify('Guardado: le llega a todos en un minuto', { kind: 'ok' });
    if (isNew) go('/crear/cancion/' + nid, { replace: true });
  };
  const send = () => {
    if (!myName.trim()) { notify('Escribe tu nombre para que sepan quién lo propone', { kind: 'bad' }); return; }
    if (myName.trim() !== (setting('name') || '')) setSetting('name', myName.trim());
    propose({ kind: isNew ? 'new' : 'edit', songId: isNew ? null : id, song: { ...s, title: s.title.trim() }, note });
    setDirty(false); setSendOpen(false);
    notify('Enviado a ' + who + '. Te avisa en la app cuando lo revise.', { kind: 'ok', ms: 5000 });
    go('/crear/propuestas', { replace: true });
  };
  const who = (credits.value.contact && credits.value.contact.name) || 'Paolo';
  const doDelete = async () => {
    if (await confirm({ title: '¿Quitar esta canción del cancionero?', text: 'Se quita para todos (en un minuto). Puedes volver a agregarla después.', yes: 'Quitar', danger: true })) {
      deleteSong(id); go('/crear', { replace: true });
    }
  };
  const doRevert = async () => {
    if (await confirm({ title: '¿Volver a la versión del cancionero?', text: 'Se perderán tus cambios en esta canción.', yes: 'Volver', danger: true })) {
      revertSong(id); setS({ ...book.value.songs.find((x) => x.id === id) }); setDirty(false);
    }
  };
  const toggleMass = (pid) => { const cur = s.mass || []; upd('mass', cur.includes(pid) ? cur.filter((x) => x !== pid) : [...cur, pid]); };
  return (
    <Page env="crear" class="editor" title={lector ? (isNew ? 'Proponer una canción' : 'Proponer una corrección') : fromProp ? 'Retocar la propuesta' : isNew ? 'Nueva canción' : 'Editar: ' + displayTitle(s)}
      sub={lector ? 'Se la mandas a ' + who + ' para que la revise' : fromProp ? 'De ' + (fromProp.by || 'alguien') + ' · al guardar queda aprobada' : dirty ? 'Sin guardar' : (orig && orig.edited ? 'Cambios sin publicar todavía' : orig && orig.official ? 'Del cancionero' : '')} backTo={lector ? '/crear' : fromProp ? '/grupo/propuesta/' + fromProp.id : '/crear'}
      actions={<>
        <Btn kind="primary" size="sm" icon={lector ? 'upload' : 'check'} onClick={save}>{lector ? 'Enviar' : 'Guardar'}</Btn>
      </>}>
      {lector && <div class="tip"><Icon name="info" /><span>{isNew ? 'Escribe la canción como quieras que quede.' : 'Corrige lo que haga falta (letra, acordes, tono).'} Al tocar <b>Enviar</b>, le llega a {who} con tu nombre; si la aprueba, le llega a todos.</span></div>}
      <div class="ed-grid">
        <div>
          {!datos && <button type="button" class="ed-datos" onClick={() => setDatos(true)}><span><b>{displayTitle(s)}</b><small>{[s.author, 'tono ' + keyName(keyGuess, 'en'), (s.mass || []).map((x) => (massParts.value.find((p) => p.id === x) || {}).name).filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</small></span><i>Datos</i><Icon name="down" size={18} /></button>}
          {datos && <div class="card">
            <div class="ed-meta">
              <Field label="Título"><input value={s.title} onInput={(e) => upd('title', e.currentTarget.value)} placeholder="Ej.: Alabaré" /></Field>
              <Field label="Autor o grupo"><input value={s.author || ''} onInput={(e) => upd('author', e.currentTarget.value)} placeholder="Opcional" /></Field>
              <Field label="Sección del cancionero">
                <select value={s.section || ''} onChange={(e) => upd('section', e.currentTarget.value)}>
                  <option value="">Canciones nuevas</option>
                  {sections.value.map((x) => <option value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="Tono" hint={'Si lo dejas vacío: ' + keyName(keyGuess, 'en') + ' (calculado)'}>
                <input value={s.key || ''} onInput={(e) => upd('key', e.currentTarget.value)} placeholder={keyName(keyGuess, 'en')} />
              </Field>
              <Field label="Enlace para escucharla (YouTube)" hint="Ayuda a que la aprendan en casa"><input class="full" value={(s.refs || [])[0] || ''} onInput={(e) => upd('refs', [e.currentTarget.value.trim(), ...(s.refs || []).slice(1)].filter(Boolean))} placeholder="https://youtu.be/…" /></Field>
              <Field label="Número"><input value={s.num || ''} onInput={(e) => upd('num', e.currentTarget.value)} placeholder="Opcional" /></Field>
            </div>
            <Field label="Parte de la misa (si es canto de misa)">
              <div class="chips-wrap">{massParts.value.map((p) => <Chip active={(s.mass || []).includes(p.id)} onClick={() => toggleMass(p.id)}>{p.name}</Chip>)}</div>
            </Field>
            <Field label="Idioma"><div class="chips-wrap">{[['', 'Castellano'], ['qu', 'Quechua']].map(([v, n]) => <Chip key={v} active={(esQuechua(s) ? 'qu' : '') === v} onClick={() => upd('lang', v || 'es')}>{n}</Chip>)}</div></Field>
          </div>}
          <div class="toolbar mt">
            <Seg value={mode} onChange={setMode} options={[{ v: 'visual', label: 'Acordes', icon: 'hand' }, { v: 'texto', label: 'Texto', icon: 'text' }]} label="Modo de edición" />
            <span class="row"><IconBtn icon="undo" label="Deshacer" disabled={!H.current.a.length} onClick={() => vuelve('a', 'd')} /><IconBtn icon="redo" label="Rehacer" disabled={!H.current.d.length} onClick={() => vuelve('d', 'a')} /></span>
            <Btn kind="ghost" size="sm" icon="copy" onClick={() => setPaste(true)}>Pegar de internet</Btn>
          </div>
          {mode === 'texto' ? (
            <div class="card">
              <Field label="Letra con acordes">
                <textarea class="ed-text" value={s.src} onInput={(e) => upd('src', e.currentTarget.value)} spellcheck={false} rows={22} />
              </Field>
              <p class="ed-help">El acorde va entre corchetes justo antes de su sílaba: <code>Yo le a[D]labo</code>. Varios en la misma: <code>[E (A)]</code> = E la primera vuelta y A la segunda (o un adorno). Partes: <code># CORO 1</code>, y <code>#</code> solo donde termina. Indicaciones: <code>&gt; (DE NUEVO CORO 1)</code>. Solo acordes: <code>! [G] [D] [Em]</code>. Repetir: <code>(x2)</code>. Una línea en blanco separa estrofas.</p>
            </div>
          ) : (
            <div class="card">
              <p class="ed-help mb">Toca una sílaba y elige el acorde abajo. <b>Sin paréntesis</b>, lo de la primera vuelta; <b class="c1">(entre paréntesis)</b>, lo de la segunda o un adorno: caben varios en cada lugar. Con <b>⋯</b> cambias la letra del renglón.</p>
              {!String(s.src || '').trim() && <p class="muted small mb">Para empezar rápido, pega la letra en «Texto», o con «Pegar de internet» si ya trae los acordes. También puedes escribirla renglón por renglón aquí.</p>}
              <EditorLetra src={s.src || ''} onChange={(v) => upd('src', v)} dia={palette.dia} usados={palette.used} tono={keyName(keyGuess, 'en')} />
            </div>
          )}
        </div>
        <div class="ed-preview">
          <p class="muted small" style={{ textAlign: 'center' }}>Vista previa</p>
          <SongSheet model={model} mode="chords" fmt={fmt} />
        </div>
      </div>
      {!lector && !fromProp && (
        <div class="row gap wrap mt">
          {!isNew && <Btn kind="ghost" icon="metronome" onClick={() => go('/crear/tiempo/' + id)}>Acordes en el tiempo</Btn>}
          {!isNew && <Btn kind="ghost" icon="guitar" onClick={() => go('/practicar/' + id)}>Practicar</Btn>}
          {orig && orig.edited && <Btn kind="ghost" icon="repeat" onClick={doRevert}>Deshacer mis cambios</Btn>}
          {!isNew && <Btn kind="danger" icon="trash" onClick={doDelete}>Quitar del cancionero</Btn>}
        </div>
      )}
      <Sheet open={sendOpen} onClose={() => setSendOpen(false)} title={'Enviar a ' + who}>
        <Field label="Tu nombre" hint={who + ' verá quién lo propone'}><input value={myName} onInput={(e) => setMyName(e.currentTarget.value)} maxLength={40} /></Field>
        <Field label="¿Qué cambiaste o por qué? (opcional)"><textarea rows={3} value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder={isNew ? 'La cantamos en el retiro…' : 'En el coro decía «…», es «…»'} /></Field>
        <Btn kind="primary" block icon="upload" onClick={send}>Enviar la propuesta</Btn>
        <p class="muted small mt-s">Necesita internet para llegar. Si ahora no hay, se manda sola cuando vuelvas a abrir la app con internet.</p>
      </Sheet>
      <Sheet open={paste} onClose={() => setPaste(false)} title="Pegar canción de internet">
        <p class="muted small">Pega la letra con los acordes arriba (como en las páginas de acordes). Se convierten solos al formato del cancionero.</p>
        <Field label="Texto"><textarea class="ed-text" rows={12} value={pasteText} onInput={(e) => setPasteText(e.currentTarget.value)} placeholder={'D        A\nYo le alabo de corazón\n...'} /></Field>
        <div class="row gap end">
          <Btn kind="ghost" onClick={() => setPaste(false)}>Cancelar</Btn>
          <Btn kind="primary" onClick={() => { const r = importChordsOverLyrics(pasteText); upd('src', s.src.trim() ? s.src.trim() + '\n\n' + r : r); setPaste(false); setPasteText(''); notify('Listo: revisa la vista previa', { kind: 'ok' }); }}>Convertir y agregar</Btn>
        </div>
      </Sheet>
      {confirmUi}
    </Page>
  );
}
