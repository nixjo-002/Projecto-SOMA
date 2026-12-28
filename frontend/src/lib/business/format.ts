// Formato de «Mi negocio» en la web: el mismo de la app (mobile/src/member/format.ts y
// member/finance/input.ts), para que ambas lean igual. Solo formato, nunca cálculos.
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** "$1,234.50". */
export function money(n: number) {
  const value = Number(n) || 0;
  const [whole, cents] = Math.abs(value).toFixed(2).split(".");
  return `${value < 0 ? "-" : ""}$${group(whole)}.${cents}`;
}
/** "15 de diciembre" (con año si no es el de `today`). */
export function longDay(day: string, today?: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${d} de ${MONTHS[m - 1]}${today && today.slice(0, 4) !== String(y) ? ` de ${y}` : ""}`;
}
/** "Martes, 15 de diciembre". */
export function weekdayLong(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} de ${MONTHS[m - 1]}`;
}
const ECUADOR_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Guayaquil", year: "numeric", month: "2-digit", day: "2-digit" });
/** Día de hoy en Ecuador (AAAA-MM-DD). */
export function todayEcuador(now = new Date()) {
  return ECUADOR_DAY.format(now);
}
/** "1 lote" / "3 lotes". */
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
