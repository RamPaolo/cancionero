/* Tiempos litúrgicos (para la misa: Gloria y Aleluya según el tiempo) */
const D = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const addDays = (dt, n) => new Date(dt.getTime() + n * 86400000);
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return D(y, month, day);
}
function adventStart(y) {
  const xmas = D(y, 12, 25);
  const dow = xmas.getUTCDay();                   // domingo = 0
  return addDays(xmas, -(dow === 0 ? 28 : dow + 21));
}
/** {id, name, color, gloria, aleluya, hint} para una fecha (texto 'AAAA-MM-DD' o Date) */
export function season(date) {
  const dt = typeof date === 'string' ? new Date(date + 'T12:00:00Z') : new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12));
  const y = dt.getUTCFullYear();
  const E = easter(y), ash = addDays(E, -46), pent = addDays(E, 49);
  const adv = adventStart(y);
  // Navidad del año anterior: hasta el domingo después del 6 de enero (Bautismo del Señor)
  const jan6 = D(y, 1, 6), bapt = addDays(jan6, 7 - (jan6.getUTCDay() || 7));
  const t = dt.getTime();
  if (t >= adv.getTime() && t < D(y, 12, 25).getTime()) return { id: 'adviento', name: 'Adviento', color: '#6b3fa0', gloria: false, aleluya: true, hint: 'En Adviento no se canta el Gloria (salvo fiestas).' };
  if (t >= D(y, 12, 25).getTime() || t <= bapt.getTime()) return { id: 'navidad', name: 'Navidad', color: '#d4a017', gloria: true, aleluya: true, hint: 'Tiempo de Navidad: sí se canta el Gloria.' };
  if (t >= ash.getTime() && t < addDays(E, -3).getTime()) return { id: 'cuaresma', name: 'Cuaresma', color: '#6b3fa0', gloria: false, aleluya: false, hint: 'En Cuaresma no se canta el Gloria ni el Aleluya (se usa otra aclamación).' };
  if (t >= addDays(E, -3).getTime() && t < E.getTime()) return { id: 'triduo', name: 'Triduo Pascual', color: '#b3122d', gloria: true, aleluya: false, hint: 'Triduo Pascual: liturgia especial.' };
  if (t >= E.getTime() && t <= pent.getTime()) return { id: 'pascua', name: 'Pascua', color: '#d4a017', gloria: true, aleluya: true, hint: t === pent.getTime() ? '¡Pentecostés! Fiesta del Espíritu Santo.' : 'Tiempo de Pascua: Gloria y Aleluya con alegría.' };
  return { id: 'ordinario', name: 'Tiempo ordinario', color: '#2f8553', gloria: true, aleluya: true, hint: 'Tiempo ordinario: el Gloria va en la misa dominical.' };
}
/* Solemnidades y fiestas de fecha fija (calendario general y las propias del Perú): ese día se canta el Gloria aunque no sea domingo */
const FIESTAS = {
  '1-1': 'Santa María, Madre de Dios', '1-25': 'Conversión de San Pablo', '2-2': 'Presentación del Señor', '2-22': 'Cátedra de San Pedro', '3-19': 'San José', '3-25': 'Anunciación del Señor',
  '4-25': 'San Marcos', '4-27': 'Santo Toribio de Mogrovejo', '5-3': 'Santos Felipe y Santiago', '5-14': 'San Matías', '5-31': 'Visitación de María', '6-24': 'San Juan Bautista', '6-29': 'San Pedro y San Pablo',
  '7-3': 'Santo Tomás', '7-22': 'Santa María Magdalena', '7-25': 'Santiago', '8-6': 'Transfiguración del Señor', '8-10': 'San Lorenzo', '8-15': 'Asunción de María', '8-24': 'San Bartolomé', '8-30': 'Santa Rosa de Lima',
  '9-8': 'Natividad de María', '9-14': 'Exaltación de la Santa Cruz', '9-21': 'San Mateo', '9-29': 'Santos Arcángeles', '10-18': 'San Lucas', '10-28': 'Señor de los Milagros', '11-1': 'Todos los Santos', '11-3': 'San Martín de Porres',
  '11-9': 'Dedicación de Letrán', '11-30': 'San Andrés', '12-8': 'Inmaculada Concepción', '12-12': 'Nuestra Señora de Guadalupe', '12-25': 'Navidad', '12-26': 'San Esteban', '12-27': 'San Juan', '12-28': 'Santos Inocentes',
};
/**
 * La misa de un día: {kind: 'dominical' | 'diaria', gloria, aleluya, name, color, hint}. tarde: ¿es ya de noche? (la misa del sábado
 * por la tarde es la del domingo; la del 24 de diciembre en la noche, la de Navidad). Son avisos: quien toca decide.
 */
export function misaDe(date, { tarde = false } = {}) {
  let dt = new Date(date + 'T12:00:00Z'); const mes = dt.getUTCMonth() + 1, dia = dt.getUTCDate(), dow0 = dt.getUTCDay();
  if (tarde && (dow0 === 6 || (mes === 12 && (dia === 24 || dia === 31)))) dt = addDays(dt, 1);
  const iso = dt.toISOString().slice(0, 10), s = season(iso), m = dt.getUTCMonth() + 1, d = dt.getUTCDate(), dom = dt.getUTCDay() === 0, f = FIESTAS[m + '-' + d];
  const E = easter(dt.getUTCFullYear()), pascua = Math.round((Date.UTC(dt.getUTCFullYear(), m - 1, d) - E.getTime()) / 86400000);
  const octava = (m === 12 && d >= 25) || (m === 1 && d === 1) || (pascua >= 0 && pascua <= 7);
  const movil = { '-7': 'Domingo de Ramos', '-3': 'Jueves Santo', '-2': 'Viernes Santo', '-1': 'Vigilia Pascual', 0: 'Domingo de Resurrección', 49: 'Pentecostés', 60: 'Corpus Christi', 68: 'Sagrado Corazón de Jesús' }[pascua];
  const fija = f && (!dom || ['1-1', '2-2', '6-24', '6-29', '8-6', '8-15', '9-14', '11-1', '11-9', '12-25'].includes(m + '-' + d)) ? f : null;       // en domingo, solo las más grandes
  const gloria = pascua === -2 || pascua === -7 ? false : octava || pascua === -3 || pascua === -1 || pascua === 60 || pascua === 68 || !!fija || (dom && s.id !== 'adviento' && s.id !== 'cuaresma');
  const nombre = m === 12 && d === 25 && tarde && dia === 24 ? 'Nochebuena' : movil || fija || (dom ? (m === 12 && d > 25 ? 'Sagrada Familia' : 'Domingo') : null);
  return { ...s, kind: dom || !!fija || !!movil || octava ? 'dominical' : 'diaria', gloria, dia: nombre, hint: (nombre && nombre !== 'Domingo' ? nombre + ': ' : '') + (gloria ? (s.aleluya ? 'va el Gloria' : 'va el Gloria; el Aleluya no') : (s.aleluya ? 'no va el Gloria' : 'no van el Gloria ni el Aleluya')) };
}
/** la misa de ahora mismo (según la hora del celular) */
export function misaDeAhora(now = new Date()) { const z = new Date(now.getTime() - now.getTimezoneOffset() * 60000); return misaDe(z.toISOString().slice(0, 10), { tarde: now.getHours() >= 16 }); }
/** próximo día de la semana (0 = domingo, 6 = sábado), hoy incluido */
export function nextWeekday(dow, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (d.getDay() !== dow) d.setDate(d.getDate() + 1);
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
