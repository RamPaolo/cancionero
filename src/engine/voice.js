/* Órdenes con la voz mientras se toca: «siguiente», «anterior», «baja», «sube», «pausa», «dale», «otra vez».
   Usa el reconocimiento de voz del navegador (Chrome; necesita internet). Solo cuenta frases cortas (hasta 3
   palabras) para que la letra que se canta no mueva nada; y no usa palabras comunes en las canciones («para», «sigue»). */
import { signal } from '@preact/signals';

export const voice = signal({ on: false, status: 'off', heard: '', supported: typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition) });
const patch = (o) => { voice.value = { ...voice.value, ...o }; };
const WORDS = [
  [/^(siguiente|la siguiente|proxima|la proxima|otra cancion)$/, 'siguiente'],
  [/^(anterior|la anterior|atras|regresa|volver)$/, 'anterior'],
  [/^(baja|bajar|abajo|mas abajo)$/, 'baja'],
  [/^(sube|subir|arriba|mas arriba)$/, 'sube'],
  [/^(pausa|detente|stop|espera)$/, 'pausa'],
  [/^(dale|continua|avanza|play)$/, 'dale'],
  [/^(otra vez|de nuevo|desde el inicio|al inicio|inicio)$/, 'otra'],
];
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zñ ]/g, ' ').replace(/\s+/g, ' ').trim();
export function parseCommand(text) {
  const t = fold(text);
  if (!t || t.split(' ').length > 3) return null;
  for (const [re, cmd] of WORDS) if (re.test(t)) return cmd;
  return null;
}

/** escucha órdenes y llama a fn(orden). Devuelve una función para dejar de escuchar. */
export function voiceCommands(fn) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { patch({ status: 'unsupported' }); return () => {}; }
  let rec = null, alive = true, last = { cmd: null, at: 0 };
  const start = () => {
    if (!alive) return;
    rec = new SR();
    rec.lang = 'es-PE'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        for (let a = 0; a < r.length; a++) {
          const cmd = parseCommand(r[a].transcript);
          if (!cmd) continue;
          const now = Date.now();
          if (cmd === last.cmd && now - last.at < 1600) return;
          last = { cmd, at: now };
          patch({ heard: r[a].transcript.trim() });
          fn(cmd);
          return;
        }
      }
    };
    rec.onstart = () => patch({ status: 'on' });
    rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { alive = false; patch({ status: 'denied', on: false }); } else patch({ status: e.error === 'network' ? 'offline' : 'on' }); };
    rec.onend = () => { if (alive) setTimeout(start, 250); else patch({ status: 'off' }); };
    try { rec.start(); } catch (e) { setTimeout(start, 800); }
  };
  start();
  return () => { alive = false; try { rec && rec.abort(); } catch (e) { /* nada */ } patch({ status: 'off' }); };
}
