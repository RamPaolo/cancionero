/* Encargado y grupo: activar el modo encargado (clave de GitHub), la nube (publicar solo y copia privada),
   las propuestas que llegan (aprobar o no) y quiénes tienen la app. Los demás ven aquí sus propuestas. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { go, back } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, Btn, Field, Switch, Sheet, MenuItem, useConfirm, Empty, Chip, Spinner } from '../ui/kit.jsx';
import { SongSheet, chordFormatter } from '../ui/SongSheet.jsx';
import {
  admin, isAdmin, book, songById, displayTitle, setting, setSetting, notify, members, inbox, decisions, pendingInbox, myProps,
  saveSong, sections, credits,
} from '../state/store.js';
import { cloud, publishNow, verifyToken, becomeAdmin, leaveAdmin, tokenUrl, siteRepo, remoteBackup, restoreBackup, setBackupPass, backupInfo, oldToken, unpublished, schedulePublish } from '../state/admin.js';
import { syncInbox, stopInbox, inboxState, withdraw, announce, announceState } from '../sync/buzon.js';
import { buildModel } from '../lib/song.js';
import { fmtShort, hash32 } from '../lib/util.js';

export const ago = (t) => {
  if (!t) return 'nunca';
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'hace un momento';
  if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min';
  if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h';
  const d = Math.round(s / 86400);
  return d === 1 ? 'ayer' : d < 7 ? 'hace ' + d + ' días' : fmtShort(t);
};

/** cómo va la nube (para el encargado), en palabras sencillas */
export function CloudStatus({ compact }) {
  const c = cloud.value;
  const dirty = unpublished.value;
  const txt = c.status === 'publishing' ? 'Guardando en la nube…'
    : c.status === 'offline' ? 'Sin internet: se guarda en la nube cuando vuelva'
      : c.status === 'error' ? 'No se pudo guardar en la nube'
        : dirty ? (admin.value && admin.value.auto === false ? 'Hay cambios sin publicar' : 'Hay cambios: se guardan en la nube en un minuto')
          : c.at ? 'Todo guardado en la nube · ' + ago(c.at) : 'Todo guardado en la nube';
  const cls = c.status === 'error' ? 'bad' : c.status === 'offline' || dirty || c.status === 'publishing' ? 'wait' : 'ok';
  return (
    <div class={'cloud-st ' + cls + (compact ? ' compact' : '')}>
      <span class="cloud-dot" />
      <span class="cloud-t"><b>{txt}</b>{!compact && c.status === 'error' && c.msg && <small>{c.msg}</small>}</span>
      {(dirty || c.status === 'error' || c.status === 'offline') && c.status !== 'publishing' && <Btn kind="soft" size="sm" onClick={() => publishNow()}>Guardar ya</Btn>}
    </div>
  );
}

/* ---------------- activar el modo encargado ---------------- */
export function EncargadoSetup() {
  const [token, setToken] = useState(oldToken());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [step, setStep] = useState(isAdmin.value ? 'listo' : 'clave');
  const [bk, setBk] = useState(null);
  const [pass, setPass] = useState('');
  const check = async () => {
    setBusy(true); setErr('');
    try {
      const cfg = await verifyToken(token);
      await becomeAdmin(cfg);
      const f = await remoteBackup(cfg);
      if (f && f.data) { setBk(f); setStep('copia'); } else setStep('listo');
      notify('Listo: este equipo es el encargado', { kind: 'ok' });
    } catch (e) { setErr(e.message || String(e)); }
    setBusy(false);
  };
  const restore = async () => {
    setBusy(true); setErr('');
    const ok = await restoreBackup(bk, pass);
    setBusy(false);
    if (!ok) { setErr('Esa no es la clave de tu copia. Prueba otra vez.'); return; }
    notify('Recuperé tu copia privada', { kind: 'ok' });
    setStep('listo');
  };
  const { repo } = siteRepo();
  return (
    <Page env="crear" title="Modo encargado" sub="Solo tú cambias el cancionero para todos" backTo="/crear/ajustes">
      {step === 'clave' && (
        <>
          <div class="card mb">
            <p class="mt-s">Con tu <b>clave de GitHub</b>, este celular queda como <b>encargado</b>: aquí editas canciones y repertorios, apruebas propuestas y ves quién tiene la app. Cada cambio se guarda solo en la nube (tu GitHub) y le llega a todos.</p>
            <p class="muted small mt-s">En los demás celulares no se puede editar: solo leer, cantar, practicar y proponer.</p>
          </div>
          <ol class="steps card mb">
            <li>Toca <b>Crear la clave en GitHub</b> (entra con tu cuenta si te lo pide).</li>
            <li>En <b>Repository access</b> elige <b>Only select repositories</b> y marca <b>{repo}</b>. Lo demás ya viene puesto.</li>
            <li>Baja hasta el final y toca <b>Generate token</b>.</li>
            <li>Copia la clave (empieza con <b>github_pat_</b>) y pégala aquí abajo.</li>
          </ol>
          <Btn kind="soft" icon="link" href={tokenUrl()} block class="mb">Crear la clave en GitHub</Btn>
          <Field label="Tu clave de GitHub" hint="Se guarda solo en este equipo. No la mandes por WhatsApp ni la compartas.">
            <input type="password" autocomplete="off" spellcheck={false} value={token} onInput={(e) => setToken(e.currentTarget.value.trim())} placeholder="github_pat_…" />
          </Field>
          {err && <p class="err-msg">{err}</p>}
          <Btn kind="primary" block icon="check" disabled={!token || busy} onClick={check}>{busy ? 'Comprobando…' : 'Comprobar y activar'}</Btn>
        </>
      )}
      {step === 'copia' && (
        <div class="card">
          <h3 class="mt-s">Encontré tu copia privada</h3>
          <p class="muted small mt-s">Tiene tu sala en vivo (el mismo enlace de siempre), tu buzón de propuestas, la lista del grupo, tus favoritas y quién practica. Escribe la clave que le pusiste.</p>
          <Field label="Clave de la copia"><input type="password" autocomplete="off" value={pass} onInput={(e) => setPass(e.currentTarget.value)} /></Field>
          {err && <p class="err-msg">{err}</p>}
          <div class="row gap wrap">
            <Btn kind="primary" icon="download" disabled={!pass || busy} onClick={restore}>{busy ? 'Abriendo…' : 'Recuperar'}</Btn>
            <Btn kind="ghost" onClick={() => setStep('listo')}>Ahora no</Btn>
          </div>
        </div>
      )}
      {step === 'listo' && (
        <>
          <div class="card mb">
            <p class="mt-s"><Icon name="check" size={18} /> <b>Este equipo es el encargado.</b> {admin.value && admin.value.login ? '(GitHub: ' + admin.value.login + ')' : ''}</p>
            <CloudStatus />
          </div>
          <Btn kind="primary" block icon="users" onClick={() => go('/grupo', { replace: true })}>Ir al grupo: propuestas y quién tiene la app</Btn>
        </>
      )}
    </Page>
  );
}

/* ---------------- grupo (encargado) ---------------- */
export function GrupoHome() {
  const [confirm, confirmUi] = useConfirm();
  const [passOpen, setPassOpen] = useState(false);
  useEffect(() => { if (isAdmin.value) { syncInbox({ keep: true }); return () => stopInbox(); } }, []);
  if (!isAdmin.value) return <MisPropuestasPage />;
  const props = pendingInbox.value;
  const done = Object.values(inbox.value).filter((p) => decisions.value[p.id]).sort((a, b) => (decisions.value[b.id].at || 0) - (decisions.value[a.id].at || 0)).slice(0, 12);
  const ms = Object.values(members.value).sort((a, b) => (b.last || 0) - (a.last || 0));
  const st = inboxState.value;
  return (
    <Page env="crear" title="Grupo" sub="Propuestas, quién tiene la app y la nube" backTo="/crear">
      <section class="settings-group">
        <h3>La nube (tu GitHub)</h3>
        <div class="card">
          <CloudStatus />
          <Switch checked={admin.value.auto !== false} onChange={(v) => { admin.value = { ...admin.value, auto: v }; if (v) schedulePublish(3000); }} label="Guardar y publicar solo" hint="Un minuto después de cada cambio tuyo, todos lo reciben al abrir la app con internet." />
          <MenuItem icon="lock" title={backupInfo.value.on ? 'Copia privada: activada' : 'Copia privada: ponle una clave'} hint={backupInfo.value.on ? 'Guardada ' + ago(backupInfo.value.at) + '. Si pierdes el celular, la recuperas con tu clave.' : 'Favoritas, quién practica, tu sala en vivo, tu buzón y esta lista, cifradas'} onClick={() => setPassOpen(true)} />
        </div>
      </section>
      <section class="settings-group">
        <h3>Propuestas para revisar {props.length ? '(' + props.length + ')' : ''}</h3>
        <div class="card">
          {props.length ? props.map((p) => (
            <button type="button" class="song-row" onClick={() => go('/grupo/propuesta/' + p.id)}>
              <span class="sr-num"><Icon name={p.kind === 'new' ? 'plus' : 'pencil'} size={18} /></span>
              <span class="sr-t"><b>{p.kind === 'new' ? 'Canción nueva: ' : 'Corrección: '}{p.song.title || p.baseTitle || '¿?'}</b><small>{p.by || 'Sin nombre'} · {ago(p.at)}{p.note ? ' · «' + p.note + '»' : ''}</small></span>
              <Icon name="next" size={18} class="mi-go" />
            </button>
          )) : <p class="muted small pad">No hay propuestas pendientes. {st.status === 'connecting' ? 'Revisando el buzón…' : st.at ? 'Revisado ' + ago(st.at) + '.' : ''}</p>}
          {done.length > 0 && <details class="mt-s"><summary class="small muted">Ya respondidas ({done.length})</summary>
            {done.map((p) => { const d = decisions.value[p.id]; return <p class="small pad">{d.ok ? '✓ Aprobada' : '✗ No por ahora'} · {p.song.title || p.baseTitle} · {p.by || 'Sin nombre'}{d.note ? ' · «' + d.note + '»' : ''}</p>; })}
          </details>}
        </div>
      </section>
      <section class="settings-group">
        <h3>Quiénes tienen la app ({ms.length})</h3>
        <div class="card">
          {ms.length ? ms.map((m) => (
            <div class="member">
              <span class="avatar">{(m.n || '?').trim().charAt(0).toUpperCase() || '?'}</span>
              <span class="sr-t"><b>{m.n || 'Sin nombre'}</b><small>{[m.i, m.inst ? 'instalada' : 'en el navegador', m.os, 'abrió ' + ago(m.last)].filter(Boolean).join(' · ')}</small></span>
              {m.props ? <Chip>{m.props} propuesta{m.props > 1 ? 's' : ''}</Chip> : null}
            </div>
          )) : <p class="muted small pad">Todavía nadie avisó. Cuando alguien abre la app con internet, aparece aquí con el nombre que puso.</p>}
          <p class="muted small mt-s">Cada celular avisa cuando abre la app (con el nombre que escribió). Solo tú ves esta lista.</p>
        </div>
      </section>
      <section class="settings-group">
        <h3>Este equipo</h3>
        <div class="card">
          <p class="small mt-s">Encargado desde {admin.value.at ? fmtShort(admin.value.at) : '—'}{admin.value.login ? ' · GitHub: ' + admin.value.login : ''}</p>
          <MenuItem icon="close" danger title="Dejar de ser encargado en este equipo" hint="Se borra la clave de GitHub de este equipo (las canciones siguen publicadas)" onClick={async () => {
            if (await confirm({ title: '¿Dejar de ser encargado aquí?', text: 'Este equipo ya no podrá editar ni publicar. Puedes volver a activarlo con tu clave.', yes: 'Dejar', danger: true })) { leaveAdmin(); go('/crear', { replace: true }); }
          }} />
        </div>
      </section>
      <BackupPassSheet open={passOpen} onClose={() => setPassOpen(false)} />
      {confirmUi}
    </Page>
  );
}

function BackupPassSheet({ open, onClose }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = a.length >= 6 && a === b;
  const go2 = async () => {
    setBusy(true); setErr('');
    try { await setBackupPass(a); notify('Copia privada guardada en tu GitHub (cifrada)', { kind: 'ok' }); setA(''); setB(''); onClose(); }
    catch (e) { setErr(e.message || String(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Clave de la copia privada">
      <p class="muted small">Elige una clave que no olvides (mínimo 6 letras o números). Con ella recuperas en otro celular tu sala en vivo, tu buzón, la lista del grupo, tus favoritas y quién practica. Las canciones y los repertorios no la necesitan: ya están en la nube.</p>
      <Field label="Clave"><input type="password" autocomplete="new-password" value={a} onInput={(e) => setA(e.currentTarget.value)} /></Field>
      <Field label="Otra vez"><input type="password" autocomplete="new-password" value={b} onInput={(e) => setB(e.currentTarget.value)} /></Field>
      {a && b && a !== b && <p class="err-msg">No son iguales.</p>}
      {err && <p class="err-msg">{err}</p>}
      <Btn kind="primary" block icon="lock" disabled={!ok || busy} onClick={go2}>{busy ? 'Guardando…' : 'Guardar la copia'}</Btn>
    </Sheet>
  );
}

/* ---------------- una propuesta (encargado) ---------------- */
/** diferencias renglón por renglón (lo que se quita y lo que se agrega) */
export function lineDiff(a, b) {
  const A = String(a || '').split('\n'), B = String(b || '').split('\n');
  const n = A.length, m = B.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ t: ' ', s: A[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ t: '-', s: A[i++] });
    else out.push({ t: '+', s: B[j++] });
  }
  while (i < n) out.push({ t: '-', s: A[i++] });
  while (j < m) out.push({ t: '+', s: B[j++] });
  return out;
}
const pretty = (line) => line.replace(/\[([^\]]*)\]/g, '‹$1›');

export function PropuestaView({ id }) {
  const p = inbox.value[id];
  const [note, setNote] = useState('');
  const [view, setView] = useState('cambios');
  const d = p ? decisions.value[p.id] : null;
  const cur = p && p.songId ? songById.value.get(p.songId) : null;
  const model = useMemo(() => (p ? buildModel({ ...p.song, id: 'prop' }) : null), [p && p.id]);
  const fmt = useMemo(() => chordFormatter({ shift: 0, notation: setting('notation'), key: model && model.key, keepSpelling: true }), [model]);
  if (!isAdmin.value) return <MisPropuestasPage />;
  if (!p) return <Page env="crear" title="Propuesta" backTo="/grupo"><Empty title="No encontré esta propuesta" /></Page>;
  const diff = p.kind === 'edit' && cur ? lineDiff(cur.src, p.song.src) : null;
  const metaCh = p.kind === 'edit' && cur ? [['Título', cur.title, p.song.title], ['Autor', cur.author || '', p.song.author || ''], ['Tono', cur.key || '', p.song.key || '']].filter((x) => String(x[1]).trim() !== String(x[2]).trim()) : [];
  const decide = (ok, songId) => {
    decisions.value = { ...decisions.value, [p.id]: { ok, note: note.trim(), at: Date.now(), title: p.song.title, by: p.by, kind: p.kind, songId: songId || p.songId || null } };
    notify(ok ? 'Aprobada: le llega a todos en un minuto' : 'Listo: se le avisa que no por ahora', { kind: 'ok' });
    go('/grupo', { replace: true });
  };
  const approve = () => {
    if (p.kind === 'edit' && cur) {
      saveSong({ ...cur, title: p.song.title || cur.title, author: p.song.author, src: p.song.src, key: p.song.key, refs: p.song.refs && p.song.refs.length ? p.song.refs : cur.refs, mass: p.song.mass || cur.mass, section: cur.section });
      decide(true, cur.id);
    } else {
      const nid = saveSong({ title: p.song.title, author: p.song.author, src: p.song.src, key: p.song.key, refs: p.song.refs || [], section: p.song.section || '', mass: p.song.mass || null, by: p.by || 'alguien del grupo' });
      decide(true, nid);
    }
  };
  return (
    <Page env="crear" title={p.kind === 'new' ? 'Canción nueva propuesta' : 'Corrección propuesta'} sub={(p.by || 'Sin nombre') + ' · ' + ago(p.at)} backTo="/grupo">
      <div class="card mb">
        <p class="mt-s"><b>{p.song.title || p.baseTitle}</b>{p.kind === 'edit' && cur && p.base && p.base !== hash32(String(cur.src || '')) ? <Chip>la canción cambió después de que la propuso</Chip> : null}</p>
        {p.note && <p class="mt-s">«{p.note}»</p>}
        <p class="muted small mt-s">Propuesta por <b>{p.by || 'alguien sin nombre'}</b> el {new Date(p.at).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.</p>
        {d && <p class="mt-s"><Chip>{d.ok ? 'Ya la aprobaste' : 'Ya dijiste que no por ahora'}</Chip></p>}
      </div>
      {p.kind === 'edit' && (
        <div class="seg-row mb">
          <button type="button" class={'chip big' + (view === 'cambios' ? ' on' : '')} onClick={() => setView('cambios')}>Lo que cambió</button>
          <button type="button" class={'chip big' + (view === 'hoja' ? ' on' : '')} onClick={() => setView('hoja')}>Cómo queda</button>
        </div>
      )}
      {p.kind === 'edit' && view === 'cambios' && (
        <div class="card mb diff">
          {metaCh.map(([k, a, b]) => <p class="small"><b>{k}:</b> <del>{a || '—'}</del> → <ins>{b || '—'}</ins></p>)}
          {diff && diff.every((x) => x.t === ' ') && !metaCh.length && <p class="muted small">No cambió nada de la letra.</p>}
          {diff && compactDiff(diff).map((x) => x.t === '…' ? <p class="diff-gap">…</p> : <p class={'diff-l ' + (x.t === '+' ? 'add' : x.t === '-' ? 'del' : '')}>{x.t === '+' ? '+ ' : x.t === '-' ? '− ' : '  '}{pretty(x.s) || ' '}</p>)}
          <p class="muted small mt-s">En verde lo que agrega, en rojo lo que quita. Los acordes van entre ‹ ›.</p>
        </div>
      )}
      {(p.kind === 'new' || view === 'hoja') && model && (
        <div class="card mb"><SongSheet model={model} mode="chords" fmt={fmt} /></div>
      )}
      {!d && (
        <div class="card">
          <Field label="Mensaje para quien la propuso (opcional)"><input value={note} onInput={(e) => setNote(e.currentTarget.value)} placeholder="Gracias, ya está / La dejamos para después…" /></Field>
          <div class="row gap wrap">
            <Btn kind="primary" icon="check" onClick={approve}>Aprobar</Btn>
            <Btn kind="soft" icon="pencil" onClick={() => go('/crear/cancion/' + (p.kind === 'edit' && cur ? cur.id : 'nueva') + '?propuesta=' + p.id)}>Aprobar y retocar</Btn>
            <Btn kind="ghost" icon="close" onClick={() => decide(false)}>No por ahora</Btn>
          </div>
        </div>
      )}
    </Page>
  );
}
/** solo los renglones que cambian y uno alrededor */
function compactDiff(diff) {
  const keep = diff.map((x, k) => x.t !== ' ' || (diff[k - 1] && diff[k - 1].t !== ' ') || (diff[k + 1] && diff[k + 1].t !== ' '));
  const out = [];
  diff.forEach((x, k) => { if (keep[k]) out.push(x); else if (out.length && out[out.length - 1].t !== '…') out.push({ t: '…' }); });
  return out;
}

/* ---------------- los demás: sus propuestas ---------------- */
export function MisPropuestas() {
  const list = myProps.value;
  // al verlas, las respuestas dejan de avisarse en el inicio
  useEffect(() => { if (list.some((p) => p.status !== 'pending' && !p.seen)) myProps.value = list.map((p) => (p.status !== 'pending' ? { ...p, seen: true } : p)); }, [list.length]);
  if (!list.length) return <p class="muted small pad">Todavía no propusiste nada. Si falta una canción o ves un error en una letra, propónselo a {(credits.value.contact && credits.value.contact.name) || 'Paolo'}.</p>;
  return (
    <div class="list">
      {list.map((p) => (
        <div class="song-row as-div">
          <span class="sr-num"><Icon name={p.kind === 'new' ? 'plus' : 'pencil'} size={18} /></span>
          <span class="sr-t"><b>{p.song.title || p.baseTitle}</b>
            <small>{p.status === 'pending' ? 'Esperando respuesta · ' + ago(p.at) : p.status === 'ok' ? '✓ Aprobada' + (p.dnote ? ' · «' + p.dnote + '»' : '') : 'No por ahora' + (p.dnote ? ' · «' + p.dnote + '»' : '')}</small></span>
          {p.status === 'pending' ? <Btn kind="ghost" size="sm" onClick={() => withdraw(p.id)}>Quitar</Btn>
            : p.status === 'ok' && p.songId && songById.value.get(p.songId) ? <Btn kind="ghost" size="sm" onClick={() => go('/cantar/' + p.songId)}>Ver</Btn> : null}
        </div>
      ))}
    </div>
  );
}
function MisPropuestasPage() {
  return (
    <Page env="crear" title="Mis propuestas" backTo="/crear">
      <MisPropuestas />
    </Page>
  );
}

/* ---------------- nombre (para que el encargado sepa quién tiene la app) ---------------- */
const ROLES = ['Canto', 'Guitarra', 'Piano', 'Bombo', 'Otro'];
export function NameCard({ onDone }) {
  const [n, setN] = useState(setting('name') || '');
  const [r, setR] = useState(setting('role') || '');
  const who = (credits.value.contact && credits.value.contact.name) || 'Paolo';
  const ok = () => { setSetting('name', n.trim()); if (r) setSetting('role', r); try { localStorage.setItem('fdp3.nameAsked', '1'); } catch (e) { /* nada */ } announce({ force: true }); onDone && onDone(); };
  return (
    <div class="card name-card mb">
      <p><b>¿Cómo te llamas?</b> Así {who} sabe quién tiene el cancionero (solo lo ve {who}).</p>
      <input value={n} onInput={(e) => setN(e.currentTarget.value)} placeholder="Tu nombre" aria-label="Tu nombre" maxLength={40} />
      <div class="chips-wrap mt-s">{ROLES.map((x) => <button type="button" class={'chip' + (r === x ? ' on' : '')} onClick={() => setR(r === x ? '' : x)}>{x}</button>)}</div>
      <div class="row gap mt-s">
        <Btn kind="primary" size="sm" disabled={!n.trim()} onClick={ok}>Listo</Btn>
        <Btn kind="ghost" size="sm" onClick={() => { try { localStorage.setItem('fdp3.nameAsked', '1'); } catch (e) { /* nada */ } announce({ force: true }); onDone && onDone(); }}>Ahora no</Btn>
      </div>
    </div>
  );
}
