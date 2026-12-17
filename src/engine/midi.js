/* Teclados y pianos por cable (USB/MIDI). Sirve para el KeyLab y para cualquier piano digital con salida USB:
   en la laptop directo, y en un celular Android con un cable o adaptador USB‑C (OTG) usando Chrome. */
import { signal } from '@preact/signals';

export const midi = signal({ supported: typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator, status: 'off', inputs: [], error: null, last: null });
const patch = (o) => { midi.value = { ...midi.value, ...o }; };
const listeners = new Set();
const held = new Map();          // nota → {vel, t}
const sustained = new Set();
let pedal = false, access = null;

export function onMidi(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(ev) { for (const fn of listeners) { try { fn(ev); } catch (e) { console.warn(e); } } }

export async function enableMidi() {
  if (!midi.value.supported) { patch({ status: 'unsupported' }); return false; }
  if (access) { refresh(); return true; }
  patch({ status: 'asking', error: null });
  try {
    access = await navigator.requestMIDIAccess({ sysex: false });
  } catch (e) {
    patch({ status: 'denied', error: e && e.message });
    return false;
  }
  access.onstatechange = (e) => { const was = midi.value.inputs.length; refresh(); if (e.port && e.port.type === 'input') emit({ type: 'device', state: e.port.state, name: e.port.name, before: was }); };
  refresh();
  return true;
}
function refresh() {
  if (!access) return;
  const ins = [];
  access.inputs.forEach((inp) => {
    if (inp.state === 'disconnected') return;
    ins.push({ id: inp.id, name: inp.name || 'Teclado', maker: inp.manufacturer || '' });
    inp.onmidimessage = onMsg;
  });
  patch({ status: ins.length ? 'on' : 'none', inputs: ins });
}
function onMsg(e) {
  const d = e.data;
  if (!d || d.length < 2) return;
  const cmd = d[0] & 0xf0, n = d[1], v = d.length > 2 ? d[2] : 0;
  if (cmd === 0x90 && v > 0) noteOn(n, v, 'midi');
  else if (cmd === 0x80 || (cmd === 0x90 && v === 0)) noteOff(n, 'midi');
  else if (cmd === 0xb0 && n === 64) setPedal(v >= 64);
  else if (cmd === 0xb0 && (n === 123 || n === 120)) allOff();
}
export function noteOn(n, vel = 90, src = 'pantalla') {
  held.set(n, { vel, t: performance.now() });
  sustained.delete(n);
  patch({ last: { n, vel, t: Date.now() } });
  emit({ type: 'on', note: n, vel, src });
}
export function noteOff(n, src = 'pantalla') {
  if (!held.has(n)) return;
  held.delete(n);
  if (pedal) sustained.add(n);
  emit({ type: 'off', note: n, src, sustained: pedal });
}
function setPedal(on) {
  pedal = on;
  if (!on) { const rel = [...sustained]; sustained.clear(); for (const n of rel) emit({ type: 'off', note: n, src: 'pedal' }); }
  emit({ type: 'pedal', on });
}
export function allOff() { held.clear(); sustained.clear(); emit({ type: 'alloff' }); }
/** notas que suenan ahora (apretadas o sostenidas con el pedal) */
export const sounding = () => [...held.keys(), ...sustained].sort((a, b) => a - b);
/** solo las apretadas (para juzgar un acorde sin el pedal) */
export const pressed = () => [...held.keys()].sort((a, b) => a - b);
