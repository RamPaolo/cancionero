/* Ajustes: datos del grupo y créditos, la sala en vivo del grupo, apariencia, publicar el cancionero para todos,
   copias de seguridad y lo de la versión anterior. */
import { useEffect, useState } from 'preact/hooks';
import { go } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, Btn, Field, Seg, Switch, Sheet, MenuItem, useConfirm, Stepper } from '../ui/kit.jsx';
import { settings, setting, setSetting, groupInfo, credits, book, userSongs, setlists, notify, load, save, songs, saveSong, saveSetlist, songById, isAdmin, admin } from '../state/store.js';
import { buildBook } from '../state/admin.js';
import { CloudStatus } from './Grupo.jsx';
import { profiles, progressFor, displayTitle } from '../state/store.js';
import { leaderKey, exportLeaderKey, importLeaderKey, prettyRoom } from '../sync/room.js';
import { InstrumentPicker, NotationPicker } from './shared.jsx';
import { download } from '../lib/util.js';
import { ShareRoom } from './Vivo.jsx';
import { VozCard } from '../ui/VozCard.jsx';

/** el cancionero tal como lo verían todos (para descargarlo a mano si hiciera falta) */
export function buildPublishedBook() {
  const b = buildBook(load('buzon', null) && load('buzon', null).pub);
  b.version = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  return b;
}

export function Ajustes() {
  const g = credits.value;
  const gi = groupInfo.value;
  const [room, setRoom] = useState(null);
  const [qr, setQr] = useState(false);
  const [confirm, confirmUi] = useConfirm();
  const boss = isAdmin.value;
  useEffect(() => { if (boss) leaderKey().then((k) => setRoom(k.room)).catch(() => {}); }, []);
  const setG = (k, v) => { groupInfo.value = { ...groupInfo.value, [k]: v }; };
  const setC = (k, v) => { groupInfo.value = { ...groupInfo.value, contact: { ...(groupInfo.value.contact || {}), [k]: v } }; };
  const edits = Object.keys(userSongs.value).length;
  const backup = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('fdp3.') && !['fdp3.book', 'fdp3.gh', 'fdp3.leaderKey', 'fdp3.admin', 'fdp3.buzon', 'fdp3.respaldo'].includes(k)) data[k] = localStorage.getItem(k); }
    download('cancionero-copia-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify({ app: 'cancionero-fdp3', at: new Date().toISOString(), data }, null, 1));
  };
  const restore = (file) => {
    const rd = new FileReader();
    rd.onload = async () => {
      try {
        const j = JSON.parse(rd.result);
        if (j.app !== 'cancionero-fdp3' || !j.data) throw new Error('no es una copia del cancionero');
        if (!(await confirm({ title: '¿Recuperar la copia?', text: 'Reemplaza tus canciones editadas, repertorios, avance y ajustes de este equipo.', yes: 'Recuperar', danger: true }))) return;
        for (const k in j.data) localStorage.setItem(k, j.data[k]);
        location.reload();
      } catch (e) { notify('No se pudo leer: ' + e.message, { kind: 'bad' }); }
    };
    rd.readAsText(file);
  };
  const importOld = () => {
    let n = 0, sN = 0;
    try {
      const local = JSON.parse(localStorage.getItem('cfp.b.grupo.local') || 'null');
      if (local && local.songs) {
        for (const id in local.songs) {
          const o = local.songs[id];
          if (!o || !o.src) continue;
          const exists = songById.value.get(o.id) || songs.value.find((x) => x.title === o.title);
          if (exists && exists.src === o.src) continue;
          saveSong({ id: exists ? exists.id : undefined, title: o.title, author: o.author || '', src: o.src, key: o.key || '', refs: o.refs || [], section: exists ? exists.section : '' });
          n++;
        }
      }
      if (local && local.setlists) {
        for (const id in local.setlists) {
          const o = local.setlists[id];
          const items = (o.items || o.songs || []).map((x) => (typeof x === 'string' ? { songId: x } : { songId: x.songId || x.id, shift: x.shift || 0 })).filter((x) => x.songId);
          if (items.length) { saveSetlist({ name: o.name || 'Repertorio anterior', kind: 'reunion', date: o.date || '', items }); sN++; }
        }
      }
    } catch (e) { /* nada */ }
    notify(n || sN ? 'Traje ' + n + ' canciones y ' + sN + ' repertorios de la versión anterior' : 'No encontré datos de la versión anterior en este equipo', { kind: n || sN ? 'ok' : 'info', ms: 5000 });
  };
  const exportKey = async () => {
    if (!(await confirm({ title: '¿Llevar la dirección a otro equipo?', text: 'Se descarga un archivo con la clave de tu sala. Quien lo tenga puede dirigir la sala del grupo: guárdalo solo para ti.', yes: 'Descargar' }))) return;
    download('sala-del-grupo-' + prettyRoom(room) + '.json', JSON.stringify({ app: 'cancionero-fdp3-sala', key: exportLeaderKey() }));
  };
  const importKey = (file) => {
    const rd = new FileReader();
    rd.onload = () => { try { const j = JSON.parse(rd.result); if (j.app === 'cancionero-fdp3-sala' && importLeaderKey(j.key)) { notify('Listo: ahora diriges la sala ' + prettyRoom(j.key.room), { kind: 'ok' }); setTimeout(() => location.reload(), 900); } else throw new Error(); } catch (e) { notify('Ese archivo no es una sala del cancionero', { kind: 'bad' }); } };
    rd.readAsText(file);
  };
  const who = (g.contact && g.contact.name) || 'Paolo';
  return (
    <Page env="crear" title="Ajustes" sub={boss ? 'Cancionero, grupo y este equipo' : 'Este celular'} backTo="/crear">
      {boss && (
        <section class="settings-group">
          <h3>Encargado</h3>
          <div class="card">
            <CloudStatus />
            <MenuItem icon="users" title="Grupo: propuestas, quién tiene la app y la nube" onClick={() => go('/grupo')} />
            <MenuItem icon="download" title="Descargar cancionero.json" hint="Solo si alguna vez hiciera falta subirlo a mano" onClick={() => download('cancionero.json', JSON.stringify(buildPublishedBook()))} />
          </div>
        </section>
      )}
      <section class="settings-group">
        <h3>Tú</h3>
        <div class="card">
          <Field label="Tu nombre" hint={boss ? 'Aparece al dirigir en vivo' : 'Así ' + who + ' sabe quién tiene el cancionero y quién propone (solo lo ve ' + who + ')'}><input value={setting('name') || ''} maxLength={40} onInput={(e) => setSetting('name', e.currentTarget.value)} placeholder="Tu nombre" /></Field>
        </div>
      </section>
      {boss && (
        <section class="settings-group">
          <h3>Datos del grupo (van en la hoja y al final de cada canción)</h3>
          <div class="card">
            <Field label="Nombre del cancionero"><input value={g.name} onInput={(e) => setG('name', e.currentTarget.value)} /></Field>
            <Field label="Nombre corto del grupo" hint="Va arriba a la derecha de la hoja de letras. Corto: por ejemplo «RCC Amén - Cusco»."><input value={g.tag || ''} maxLength={28} onInput={(e) => setG('tag', e.currentTarget.value)} placeholder="RCC Amén - Cusco" /></Field>
            <Field label="Grupo"><input value={g.group || ''} onInput={(e) => setG('group', e.currentTarget.value)} placeholder="Grupo de oración …" /></Field>
            <Field label="Lugar (dirección)" hint="Va solo en los datos de abajo, no en la hoja."><input value={g.place || ''} onInput={(e) => setG('place', e.currentTarget.value)} /></Field>
            <Field label="Cuándo se reúnen"><input value={g.meeting || ''} onInput={(e) => setG('meeting', e.currentTarget.value)} placeholder="Sábados, 6:00 p. m." /></Field>
            <Field label="Nombre para el contacto"><input value={(g.contact && g.contact.name) || ''} onInput={(e) => setC('name', e.currentTarget.value)} /></Field>
            <Field label="WhatsApp para que te escriban" hint="Con código de país, por ejemplo +51 9…. Si lo dejas vacío no se muestra el botón."><input inputMode="tel" value={(g.contact && g.contact.whatsapp) || ''} onInput={(e) => setC('whatsapp', e.currentTarget.value)} placeholder="+51 …" /></Field>
            <Field label="Invitación"><textarea rows={2} value={g.invite || ''} onInput={(e) => setG('invite', e.currentTarget.value)} /></Field>
            <p class="muted small mb">Le llegan a todos con el cancionero: así, aunque compartan las letras, se sabe de dónde vienen y cómo unirse.</p>
          </div>
        </section>
      )}
      {boss && (
        <section class="settings-group">
          <h3>Sala en vivo del grupo</h3>
          <div class="card">
            <p class="mt-s">Tu sala: <b>{room ? prettyRoom(room) : '…'}</b> {gi.liveRoom === room || g.liveRoom === room ? '· es la sala del grupo' : ''}</p>
            <p class="muted small">Si es la sala del grupo, todos ven «El grupo está en vivo» en su app sin escanear nada.</p>
            <div class="row gap wrap mt-s mb">
              {room && g.liveRoom !== room && <Btn kind="primary" size="sm" onClick={() => { setG('liveRoom', room); notify('Ahora es la sala del grupo: le llega a todos en un minuto', { kind: 'ok', ms: 5000 }); }}>Usar como sala del grupo</Btn>}
              <Btn kind="soft" size="sm" icon="qr" onClick={() => setQr(true)}>Ver enlace y QR</Btn>
            </div>
            <MenuItem icon="download" title="Llevar la dirección a otro equipo" hint="Para dirigir la misma sala desde la laptop y el celular" onClick={exportKey} />
            <label class="mi"><span class="mi-ic"><Icon name="upload" /></span><span class="mi-t"><b>Recibir la dirección de otro equipo</b><small>Elige el archivo de la sala</small></span><input type="file" accept="application/json,.json" class="sr-only" onChange={(e) => e.currentTarget.files[0] && importKey(e.currentTarget.files[0])} /></label>
          </div>
        </section>
      )}
      <section class="settings-group">
        <h3>Cómo se ve</h3>
        <div class="card">
          <Field label="Colores"><Seg value={setting('theme')} onChange={(v) => setSetting('theme', v)} options={[{ v: 'light', label: 'Claro' }, { v: 'dark', label: 'Oscuro' }, { v: 'auto', label: 'Automático' }]} label="Colores" /></Field>
          <Field label="Tamaño de la letra para cantar" hint="100 % = el tamaño normal de la hoja"><Stepper value={setting('lyricScale')} min={0.7} max={2.4} step={0.1} onChange={(v) => setSetting('lyricScale', v)} format={(v) => Math.round(v * 100) + ' %'} label="tamaño" /></Field>
          <Switch checked={setting('keepAwake')} onChange={(v) => setSetting('keepAwake', v)} label="Pantalla siempre encendida al cantar" />
          <InstrumentPicker />
          <NotationPicker />
          <MenuItem icon="usb" title="Teclado, piano y micrófono" onClick={() => go('/practicar/equipo')} />
          <div class="pad-sm"><VozCard /></div>
        </div>
      </section>
      <FichasSection />
      <section class="settings-group">
        <h3>Copias y versión anterior</h3>
        <div class="card">
          <MenuItem icon="download" title="Guardar una copia en este equipo" hint="Favoritas, avance, ajustes y repertorios, en un archivo" onClick={backup} />
          <label class="mi"><span class="mi-ic"><Icon name="upload" /></span><span class="mi-t"><b>Recuperar una copia</b><small>Elige el archivo de la copia</small></span><input type="file" accept="application/json,.json" class="sr-only" onChange={(e) => e.currentTarget.files[0] && restore(e.currentTarget.files[0])} /></label>
          {boss && <MenuItem icon="repeat" title="Traer mis canciones de la versión anterior" hint="Si usabas la app anterior en este mismo navegador" onClick={importOld} />}
          <MenuItem icon="back" title="Abrir la versión anterior" hint="Tal como estaba, por si necesitas algo de allí" onClick={() => { location.href = 'anterior/'; }} />
        </div>
      </section>
      <section class="settings-group">
        <h3>Ayuda</h3>
        <div class="card">
          <MenuItem icon="help" title="¿Cómo se usa?" hint="Cantar, compartir, tocar, practicar y proponer" onClick={() => go('/ayuda')} />
          {!boss && <MenuItem icon="lock" title={'¿Eres ' + who + '? Activar el modo encargado'} hint="Con tu clave de GitHub: editar y publicar para todos" onClick={() => go('/encargado')} />}
          <p class="mt-s small">Versión {typeof __APPV__ !== 'undefined' ? __APPV__ : ''} · cancionero del {book.value && book.value.version ? book.value.version.slice(0, 10) : ''} · {songs.value.length} canciones</p>
          <p class="muted small mb">Letras de sus autores, compartidas para la oración. Fuentes y bibliotecas libres: ver LICENCIAS.txt.</p>
        </div>
      </section>
      <Sheet open={qr} onClose={() => setQr(false)} title="Enlace del grupo">{room && <ShareRoom room={room} />}</Sheet>
      {confirmUi}
    </Page>
  );
}

/** fichas de quienes practican en este equipo: cuánto practicaron y qué canciones */
function FichasSection() {
  const list = profiles.value;
  if (!list.length) return null;
  return (
    <section class="settings-group">
      <h3>Quienes practican en este equipo</h3>
      <div class="card">
        {list.map((p) => {
          const f = progressFor(p.id);
          const recent = f.list.slice(0, 3).map((x) => { const so = songById.value.get(x.songId); return so ? displayTitle(so) : null; }).filter(Boolean);
          return (
            <div class="ficha">
              <b>{p.name}</b> <small class="muted">{p.inst}{p.notation === 'num' ? ' · con números' : ''}</small>
              <p class="small">{f.songs ? f.songs + ' canciones practicadas · ' + f.learned + ' casi de memoria · ' + Math.round(f.mins) + ' min' + (f.last ? ' · última vez ' + new Date(f.last).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }) : '') : 'Todavía no practicó en este equipo.'}</p>
              {recent.length > 0 && <p class="small muted">Últimas: {recent.join(' · ')}</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
