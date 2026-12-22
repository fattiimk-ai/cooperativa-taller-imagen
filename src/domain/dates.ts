// Reloj y fechas. Argentina no usa horario de verano: siempre UTC-3. Los instantes se guardan en ISO UTC.
export const DAY = 86_400_000;
export const HOUR = 3_600_000;
export const arDate = (d: Date | string) => new Date(new Date(d).getTime() - 3 * HOUR).toISOString().slice(0, 10);
export const arInstant = (date: string, time: string) => new Date(`${date}T${time}:00-03:00`).toISOString();
export const addDays = (d: string | Date, n: number) => new Date(new Date(d).getTime() + n * DAY).toISOString();

export function fmtDate(d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: '2-digit', year: 'numeric' }) {
  if (!d) return '—';
  const v = d.length === 10 ? `${d}T12:00:00-03:00` : d;
  return new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', ...opts }).format(new Date(v));
}
export const fmtDay = (d: string) => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtDateTime = (d: string) => fmtDate(d, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const money = (n: number) => `$${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(n)}`;
export const hours = (min: number) => `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(min / 60)} h`;
