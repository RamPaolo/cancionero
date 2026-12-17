/* Controles compartidos entre entornos */
import { Seg, Field, Stepper } from '../ui/kit.jsx';
import { setting, setSetting } from '../state/store.js';
import { keyName } from '../lib/music.js';
import { mod12 } from '../lib/music.js';

export const INSTR_LIST = [
  { v: 'guitarra', label: 'Guitarra', icon: 'guitar' },
  { v: 'piano', label: 'Piano', icon: 'keys' },
  { v: 'bajo', label: 'Bajo' },
  { v: 'ukelele', label: 'Ukelele' },
  { v: 'charango', label: 'Charango' },
  { v: 'voz', label: 'Voz', icon: 'mic' },
];
export function InstrumentPicker({ value, onChange, compact }) {
  const v = value || setting('instrument');
  const set = onChange || ((x) => setSetting('instrument', x));
  return (
    <div class="field">
      {!compact && <span class="field-l">Mi instrumento</span>}
      <div class="chips-wrap">
        {INSTR_LIST.map((o) => (
          <button type="button" class={'chip big' + (v === o.v ? ' on' : '')} onClick={() => set(o.v)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
export function NotationPicker() {
  return (
    <Field label="Cómo escribir los acordes" hint={setting('notation') === 'num' ? 'Números como en el teclado: Do = 1, Re = 2 … Si = 7' : setting('notation') === 'deg' ? 'Grados del tono: 1 = la nota del tono (sirve en cualquier tono)' : null}>
      <Seg value={setting('notation')} onChange={(x) => setSetting('notation', x)}
        options={[{ v: 'en', label: 'C D E' }, { v: 'es', label: 'Do Re Mi' }, { v: 'num', label: '1 2 3' }, { v: 'deg', label: 'Grados' }]} label="Notación" />
    </Field>
  );
}
/** cambio de tono: muestra el tono que suena */
export function KeyControl({ model, shift, onChange, label = 'Tono' }) {
  const k = model && model.key ? { pc: mod12(model.key.pc + shift), minor: model.key.minor } : null;
  const notation = setting('notation') === 'es' ? 'es' : 'en';
  return (
    <div class="keyctl">
      <span class="keyctl-l">{label}</span>
      <Stepper small value={shift} min={-11} max={11} onChange={onChange} label="tono" format={() => (k ? keyName(k, notation) : '—') + (shift ? ' (' + (shift > 0 ? '+' : '') + shift + ')' : '')} />
    </div>
  );
}
