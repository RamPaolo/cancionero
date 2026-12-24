/* Piezas de interfaz reutilizables */
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Icon } from './icons.jsx';
import { back } from './router.js';
import { VivoStrip } from './VivoStrip.jsx';
import { toast } from '../state/store.js';

export function Btn({ kind = 'soft', icon, children, onClick, size, block, disabled, title, href, class: cls, type, ...rest }) {
  const c = ['btn', 'btn-' + kind, size && 'btn-' + size, block && 'btn-block', cls].filter(Boolean).join(' ');
  const inner = (<>{icon && <Icon name={icon} size={size === 'lg' ? 24 : 20} />}{children && <span>{children}</span>}</>);
  if (href) return <a class={c} href={href} title={title} target={/^https?:/.test(href) ? '_blank' : undefined} rel="noopener" {...rest}>{inner}</a>;
  return <button type={type || 'button'} class={c} onClick={onClick} disabled={disabled} title={title} {...rest}>{inner}</button>;
}
export function IconBtn({ icon, label, onClick, active, class: cls, size = 22, badge, disabled, ...rest }) {
  return (
    <button type="button" class={'ibtn ' + (active ? 'on ' : '') + (cls || '')} onClick={onClick} aria-label={label} title={label} disabled={disabled} {...rest}>
      <Icon name={icon} size={size} />
      {badge != null && badge !== '' && <span class="ibtn-badge">{badge}</span>}
    </button>
  );
}

/** Pantalla con barra de arriba: volver, título, acciones. env = 'cantar' | 'practicar' | 'vivo' | 'crear'.
    strip: la franja «En vivo» (la pone sola mientras se dirige; la pantalla de tocar pone la suya) */
export function Page({ env, title, sub, backTo, onBack, actions, children, class: cls, bare, headerExtra, strip }) {
  useEffect(() => { document.body.dataset.env = env || 'home'; }, [env]);
  return (
    <div class={'page env-' + (env || 'home') + ' ' + (cls || '')}>
      {!bare && (
        <header class="topbar">
          {(backTo || onBack) && <IconBtn icon="back" label="Volver" onClick={onBack || (() => back(backTo))} class="topbar-back" />}
          <div class="topbar-title">
            <h1>{title}</h1>
            {sub && <p>{sub}</p>}
          </div>
          <div class="topbar-actions">{actions}</div>
          {strip === undefined ? <VivoStrip /> : strip}
          {headerExtra}
        </header>
      )}
      <main class="page-body">{children}</main>
    </div>
  );
}

export function Sheet({ open, onClose, title, children, wide, class: cls, footer }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const k = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', k);
    const prev = document.activeElement;
    setTimeout(() => { const f = ref.current && ref.current.querySelector('[autofocus], input, button, [tabindex]'); if (f) f.focus({ preventScroll: true }); }, 30);
    return () => { window.removeEventListener('keydown', k); if (prev && prev.focus) prev.focus({ preventScroll: true }); };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div class="sheet-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose && onClose(); }}>
      <div class={'sheet ' + (wide ? 'sheet-wide ' : '') + (cls || '')} ref={ref} role="dialog" aria-modal="true" aria-label={title}>
        <div class="sheet-head">
          <span class="sheet-grip" />
          {title && <h2>{title}</h2>}
          <IconBtn icon="close" label="Cerrar" onClick={onClose} class="sheet-x" />
        </div>
        <div class="sheet-body">{children}</div>
        {footer && <div class="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Seg({ value, options, onChange, size, label, class: cls }) {
  return (
    <div class={'seg ' + (size ? 'seg-' + size + ' ' : '') + (cls || '')} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" role="radio" aria-checked={o.v === value} class={o.v === value ? 'on' : ''} onClick={() => onChange(o.v)} title={o.title}>
          {o.icon && <Icon name={o.icon} size={18} />}{o.label != null && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}
export function Switch({ checked, onChange, label, hint, disabled }) {
  return (
    <label class={'switch-row' + (disabled ? ' dis' : '')}>
      <span class="switch-text"><b>{label}</b>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="switch" aria-hidden="true" />
    </label>
  );
}
export function Stepper({ value, onChange, min = -99, max = 99, step = 1, format, label, small }) {
  return (
    <div class={'stepper' + (small ? ' sm' : '')} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))} disabled={value <= min} aria-label={'Menos ' + (label || '')}><Icon name="minus" size={18} /></button>
      <span class="stepper-v">{format ? format(value) : value}</span>
      <button type="button" onClick={() => onChange(Math.min(max, +(value + step).toFixed(2)))} disabled={value >= max} aria-label={'Más ' + (label || '')}><Icon name="plus" size={18} /></button>
    </div>
  );
}
export function Field({ label, hint, children }) {
  return (<label class="field"><span class="field-l">{label}</span>{children}{hint && <small class="field-h">{hint}</small>}</label>);
}
export function Empty({ icon = 'music', title, text, children }) {
  return (
    <div class="empty">
      <div class="empty-ic"><Icon name={icon} size={34} /></div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}
export function Chip({ children, color, onClick, active, icon, class: cls }) {
  const st = color ? { '--chip': color } : undefined;
  const C = onClick ? 'button' : 'span';
  return <C type={onClick ? 'button' : undefined} class={'chip' + (active ? ' on' : '') + (color ? ' tinted' : '') + (cls ? ' ' + cls : '')} style={st} onClick={onClick}>{icon && <Icon name={icon} size={15} />}{children}</C>;
}
export function Toasts() {
  const t = toast.value;
  if (!t) return null;
  return (
    <div class={'toast toast-' + t.kind} role="status" key={t.id}>
      <span>{t.text}</span>
      {t.action && <button type="button" onClick={() => { t.action.run(); toast.value = null; }}>{t.action.label}</button>}
    </div>
  );
}
/** pregunta de confirmación (devuelve una promesa) */
export function useConfirm() {
  const [st, setSt] = useState(null);
  const ask = (opts) => new Promise((res) => setSt({ ...opts, res }));
  const ui = st && (
    <Sheet open title={st.title} onClose={() => { st.res(false); setSt(null); }}>
      {st.text && <p class="muted">{st.text}</p>}
      <div class="row gap end mt">
        <Btn kind="ghost" onClick={() => { st.res(false); setSt(null); }}>{st.no || 'Cancelar'}</Btn>
        <Btn kind={st.danger ? 'danger' : 'primary'} onClick={() => { st.res(true); setSt(null); }}>{st.yes || 'Sí'}</Btn>
      </div>
    </Sheet>
  );
  return [ask, ui];
}
/** Lista de menú (para hojas de opciones) */
export function MenuItem({ icon, title, hint, onClick, href, danger, right, disabled }) {
  const inner = (
    <>
      {icon && <span class="mi-ic"><Icon name={icon} size={20} /></span>}
      <span class="mi-t"><b>{title}</b>{hint && <small>{hint}</small>}</span>
      {right || (href || onClick ? <Icon name="next" size={18} class="mi-go" /> : null)}
    </>
  );
  if (href) return <a class={'mi' + (danger ? ' danger' : '')} href={href} target={/^https?:/.test(href) ? '_blank' : undefined} rel="noopener">{inner}</a>;
  return <button type="button" class={'mi' + (danger ? ' danger' : '')} onClick={onClick} disabled={disabled}>{inner}</button>;
}
export function Spinner({ size = 22 }) { return <span class="spin" style={{ width: size, height: size }} aria-label="Cargando" />; }
