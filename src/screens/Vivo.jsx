/* En vivo: elegir qué se va a tocar. «Tocar» abre la letra con acordes (baja sola, pasa de canción al toque);
   «En vivo» además la comparte: todos siguen la canción y el renglón en su celular (enlace fijo o QR). */
import { useEffect, useState } from 'preact/hooks';
import { go, appUrl } from '../ui/router.js';
import { Icon } from '../ui/icons.jsx';
import { Page, IconBtn, Btn, Sheet, Spinner } from '../ui/kit.jsx';
import { QR } from '../ui/QR.jsx';
import { setlists, notify, visibleSets, isAdmin, credits } from '../state/store.js';
import { live, peersCount, prettyRoom, leaderKey } from '../sync/room.js';
import { fmtDate, todayISO, shareText, nCanciones } from '../lib/util.js';

export function ShareRoom({ room, compact }) {
  const url = appUrl('/sala/' + room);
  const share = async () => {
    const r = await shareText({ title: 'Canta con nosotros', text: 'Sigue las canciones en vivo en tu celular (letra grande, sin instalar nada):', url });
    if (r === 'copied') notify('Enlace copiado: pégalo en el grupo de WhatsApp', { kind: 'ok' });
  };
  return (
    <div class="qr-box">
      <QR text={url} label="Código QR para seguir en vivo" />
      <p class="qr-code">{prettyRoom(room)}</p>
      <p class="qr-url">{url}</p>
      <div class="row gap center wrap">
        <Btn kind="primary" icon="share" onClick={share}>Compartir enlace</Btn>
        {!compact && <Btn kind="ghost" icon="copy" onClick={async () => { try { await navigator.clipboard.writeText(url); notify('Enlace copiado', { kind: 'ok' }); } catch (e) { notify('No se pudo copiar'); } }}>Copiar</Btn>}
      </div>
      <p class="muted small">Apuntan con la cámara al código y se abre solo. El enlace es siempre el mismo: puedes dejarlo fijo en el grupo de WhatsApp.</p>
    </div>
  );
}

export function VivoHome() {
  const [room, setRoom] = useState(null);
  const [qrOpen, setQrOpen] = useState(false);
  const boss = isAdmin.value;
  useEffect(() => { if (boss) leaderKey().then((k) => setRoom(k.room)).catch(() => setRoom(null)); }, []);
  const today = todayISO();
  const groupRoom = credits.value.liveRoom;
  const list = visibleSets.value.slice().sort((a, b) => {
    const fa = a.date && a.date >= today, fb = b.date && b.date >= today;
    if (fa !== fb) return fa ? -1 : 1;
    return fa ? a.date.localeCompare(b.date) : (b.updated || 0) - (a.updated || 0);
  });
  const isLeading = live.value.role === 'lead';
  const Row = ({ id, icon, title, sub }) => (
    <div class="rep-row">
      <span class="sr-num"><Icon name={icon} size={18} /></span>
      <span class="sr-t"><b>{title}</b><small>{sub}</small></span>
      <span class="rep-act">
        <Btn kind={boss ? 'ghost' : 'primary'} size="sm" icon="play" onClick={() => go('/tocar/' + id)}>Tocar</Btn>
        {boss && <Btn kind="primary" size="sm" icon="radio" onClick={() => go('/vivo/dirigir/' + id)}>En vivo</Btn>}
      </span>
    </div>
  );
  return (
    <Page env="vivo" class="vivo-start" title="En vivo" sub={boss ? 'Tocar y compartir con el grupo' : 'Tocar y seguir al grupo'} backTo="/"
      actions={room && <IconBtn icon="qr" label="Enlace y QR para el grupo" onClick={() => setQrOpen(true)} />}>
      {isLeading && (
        <button type="button" class="live-banner" onClick={() => history.back()}>
          <span class="live-dot" /><span class="lb-t"><b>Estás en vivo</b><small>{peersCount.value} conectados</small></span>
        </button>
      )}
      {boss ? <p class="lead-txt"><b>Tocar</b>: la letra con acordes, baja sola y pasa de canción al toque. <b>En vivo</b>: además todos siguen tu canción en su celular.</p>
        : <p class="lead-txt"><b>Tocar</b>: la letra con acordes de cada repertorio; baja sola y pasa de canción al toque.</p>}
      {!boss && groupRoom && <Btn kind="primary" block icon="radio" class="mb" onClick={() => go('/sala/' + groupRoom)}>Seguir al grupo en vivo</Btn>}
      <div class="list mb">
        {list.map((sl) => <Row id={sl.id} icon={sl.kind === 'misa' ? 'church' : sl.kind === 'ensayo' ? 'guitar' : 'music'} title={sl.name}
          sub={(sl.date ? fmtDate(sl.date + 'T12:00') + ' · ' : '') + nCanciones(sl.items.filter((it) => it.songId).length)} />)}
        <Row id="libre" icon="plus" title="Sin repertorio" sub="Eliges cada canción en el momento (o la app la reconoce)" />
      </div>
      {boss && <div class="row gap wrap">
        <Btn kind="soft" icon="church" onClick={() => go('/crear/repertorio/nueva-misa')}>Preparar una misa</Btn>
        <Btn kind="soft" icon="list" onClick={() => go('/crear/repertorio/nuevo')}>Preparar una reunión</Btn>
      </div>}
      <Sheet open={qrOpen} onClose={() => setQrOpen(false)} title="Para que el grupo te siga">
        {room ? <ShareRoom room={room} /> : <Spinner />}
      </Sheet>
    </Page>
  );
}
