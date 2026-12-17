/* Adornos: flores de las esquinas (como en el cancionero impreso), la llama, el Buen Pastor y los créditos */
import { credits } from '../state/store.js';
import { Icon } from './icons.jsx';
import { Btn } from './kit.jsx';

export function Flame({ size = 40 }) {
  return (
    <svg class="flame" width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <linearGradient id="fl-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ef4f5f" /><stop offset="1" stop-color="#b3122d" /></linearGradient>
        <linearGradient id="fl-in" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d1" /><stop offset="1" stop-color="#ffc23d" /></linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill="url(#fl-bg)" />
      <g transform="translate(256 262) scale(1.02) translate(-256 -250)">
        <path d="M256 70 C278 136 352 176 358 266 C364 352 314 424 256 430 C194 436 148 384 150 318 C152 262 184 228 206 192 C214 234 232 258 250 268 C236 206 236 134 256 70 Z" fill="#fff" />
        <path d="M262 236 C282 280 320 302 316 354 C313 396 288 414 258 414 C226 414 202 390 204 356 C206 322 230 302 244 282 C248 304 258 314 268 320 C258 292 252 262 262 236 Z" fill="url(#fl-in)" />
      </g>
    </svg>
  );
}

/** ramito de flores (dibujo propio, suave) para las esquinas */
export function Blossom({ class: cls, flip }) {
  return (
    <svg class={'blossom ' + (cls || '')} viewBox="0 0 160 120" aria-hidden="true" style={flip ? { transform: 'scaleX(-1)' } : null}>
      <g opacity="0.9">
        <path d="M8 112 C40 96 64 70 84 34" stroke="#b9c9a5" stroke-width="2.4" fill="none" />
        <path d="M40 94 C34 82 38 72 50 70 C52 82 48 90 40 94 Z" fill="#c9d8b4" />
        <path d="M66 62 C70 50 80 46 88 50 C84 60 76 64 66 62 Z" fill="#c9d8b4" />
        <Petals cx={84} cy={32} r={13} c1="#f7b6c2" c2="#f08da0" />
        <Petals cx={52} cy={64} r={10} c1="#fbd0d8" c2="#f4a7b6" />
        <Petals cx={112} cy={22} r={8} c1="#fde2e7" c2="#f7bcc8" />
        <circle cx="24" cy="98" r="4" fill="#f7bcc8" />
        <circle cx="128" cy="44" r="3" fill="#f7bcc8" />
      </g>
    </svg>
  );
}
function Petals({ cx, cy, r, c1, c2 }) {
  const ps = [0, 72, 144, 216, 288];
  return (
    <g transform={`translate(${cx} ${cy})`}>
      {ps.map((a) => <ellipse cx="0" cy={-r * 0.62} rx={r * 0.52} ry={r * 0.7} fill={c1} transform={`rotate(${a})`} />)}
      <circle r={r * 0.34} fill={c2} />
      <circle r={r * 0.14} fill="#fff3c4" />
    </g>
  );
}

/** El Buen Pastor (dibujo propio). place: 'side' (al costado, al final de la canción) | 'center' */
export function Shepherd({ size = 120, place = 'side' }) {
  return <img class={'shepherd shepherd-' + place} src="imagenes/jesus-cordero.webp" width={Math.round(size * 0.5)} height={size} alt="Jesús con un corderito" loading="lazy" decoding="async" />;
}

/** Créditos que acompañan cada canción (para que se sepa de dónde viene y cómo unirse) */
export function Credits({ compact }) {
  const c = credits.value;
  const wa = c.contact && c.contact.whatsapp ? String(c.contact.whatsapp).replace(/[^\d+]/g, '') : '';
  const waNum = wa.replace(/^\+/, '');
  return (
    <aside class={'credits' + (compact ? ' compact' : '')}>
      <div class="credits-txt">
        <p class="credits-k">Cancionero</p>
        <p class="credits-n">{c.name}</p>
        <p class="credits-s">{c.subtitle}{c.place ? ' · ' + c.place : ''}</p>
        {!compact && c.group && <p class="credits-g">{c.group}{c.meeting ? ' — ' + c.meeting : ''}</p>}
        {!compact && c.invite && <p class="credits-i">{c.invite}</p>}
        {!compact && waNum && <Btn kind="soft" size="sm" icon="phone" href={'https://wa.me/' + waNum}>Escribir a {(c.contact && c.contact.name) || 'Paolo'}</Btn>}
        <p class="credits-by">Hecho con cariño por {c.by || 'Paolo'} para el ministerio de música.</p>
      </div>
    </aside>
  );
}
export function SongEnd({ compact }) {
  return (
    <div class={'song-end' + (compact ? ' compact' : '')}>
      <Shepherd size={compact ? 84 : 112} />
      <Credits compact={compact} />
    </div>
  );
}
export function Dove({ size = 22 }) { return <Icon name="dove" size={size} />; }
