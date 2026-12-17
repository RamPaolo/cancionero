/* Lo que suena para marcar los acordes en el tiempo: un video de YouTube, un audio guardado en este equipo,
   o solo el clic. Todos con los mismos botones (tocar, pausa, ir a, velocidad, en qué segundo va). */
import { idbGet, idbSet } from './idb.js';

export function ytId(url) {
  const s = String(url || '');
  const m = /(?:youtu\.be\/|v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/.exec(s);
  return m ? m[1] : null;
}
export function ytStart(url) {
  const m = /[?&#]t=(\d+)(?:s)?/.exec(String(url || ''));
  return m ? +m[1] : 0;
}

let ytReady = null;
function loadYT() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!ytReady) ytReady = new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { ytReady = null; rej(new Error('Sin internet no se puede abrir YouTube.')); };
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('YouTube no respondió.')), 15000);
  });
  return ytReady;
}

/** YouTube dentro de el elemento `el` */
export async function youtubePlayer(el, id, start = 0) {
  const YT = await loadYT();
  return new Promise((res, rej) => {
    const div = document.createElement('div');
    el.innerHTML = ''; el.appendChild(div);
    let p = null;
    const tm = setTimeout(() => rej(new Error('El video no cargó.')), 15000);
    p = new YT.Player(div, {
      videoId: id, width: '100%', height: '100%',
      playerVars: { playsinline: 1, start: Math.floor(start), rel: 0, modestbranding: 1 },
      events: {
        onReady: () => { clearTimeout(tm); res(wrapYT(p)); },
        onError: () => { clearTimeout(tm); rej(new Error('Ese video no se puede reproducir aquí.')); },
      },
    });
  });
}
function wrapYT(p) {
  return {
    kind: 'yt',
    play: () => p.playVideo(), pause: () => p.pauseVideo(), seek: (t) => p.seekTo(Math.max(0, t), true),
    time: () => p.getCurrentTime() || 0, duration: () => p.getDuration() || 0, rate: (r) => p.setPlaybackRate(r),
    playing: () => p.getPlayerState() === 1, destroy: () => { try { p.destroy(); } catch (e) { /* nada */ } },
  };
}

/** audio (archivo o grabación) guardado en este equipo */
export async function audioPlayer(el, key) {
  const blob = await idbGet(key);
  if (!blob) throw new Error('El audio está guardado en otro equipo (o se borró).');
  const a = document.createElement('audio');
  a.src = URL.createObjectURL(blob); a.preload = 'auto'; a.controls = true; a.style.width = '100%';
  el.innerHTML = ''; el.appendChild(a);
  await new Promise((res) => { a.onloadedmetadata = res; setTimeout(res, 2500); });
  return {
    kind: 'audio', el: a,
    play: () => a.play().catch(() => {}), pause: () => a.pause(), seek: (t) => { a.currentTime = Math.max(0, t); },
    time: () => a.currentTime || 0, duration: () => (isFinite(a.duration) ? a.duration : 0), rate: (r) => { a.playbackRate = r; },
    playing: () => !a.paused, destroy: () => { a.pause(); URL.revokeObjectURL(a.src); },
  };
}
export async function saveAudio(songId, blob, name) {
  const key = 'aud:' + songId + ':' + Date.now().toString(36);
  await idbSet(key, blob);
  return { kind: 'audio', key, name: name || 'audio' };
}

/** solo el reloj (con clic): para marcar sin grabación */
export function clockPlayer() {
  let t0 = 0, base = 0, on = false, r = 1;
  const now = () => performance.now() / 1000;
  return {
    kind: 'clock',
    play: () => { if (!on) { t0 = now(); on = true; } }, pause: () => { if (on) { base += (now() - t0) * r; on = false; } },
    seek: (t) => { base = Math.max(0, t); t0 = now(); }, time: () => (on ? base + (now() - t0) * r : base), duration: () => 0,
    rate: (x) => { if (on) { base += (now() - t0) * r; t0 = now(); } r = x; }, playing: () => on, destroy: () => { on = false; },
  };
}
