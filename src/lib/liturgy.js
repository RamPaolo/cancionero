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
/** próximo día de la semana (0 = domingo, 6 = sábado), hoy incluido */
export function nextWeekday(dow, from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  while (d.getDay() !== dow) d.setDate(d.getDate() + 1);
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
}
