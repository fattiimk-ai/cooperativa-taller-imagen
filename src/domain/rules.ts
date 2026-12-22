// Motor de reglas: funciones puras, sin base de datos ni pantallas. Importes en pesos enteros.
import type { CertRule, Mark } from '@/db/schema';

export const SURCHARGE = 8; // % desde el día siguiente al vencimiento (día 11)
export const SINGLE_DISCOUNT = 10; // % por pago único
export const FIRST_DEADLINE_H = 72;
export const WAITLIST_DEADLINE_H = 48;
export const REDO_DAYS = 15;
export const NO_SHOW_LIMIT = 2;
export const NO_SHOW_WINDOW_H = 48;

const pct = (n: number, p: number) => Math.round((n * p) / 100);

export type Price = { total: number; installments: number; installmentAmount: number };

/** Cuotas congeladas al inscribirse: vencen el 10 de cada mes desde el mes de inicio, nunca antes de hoy. */
export function buildPlan(price: Price, plan: 'unico' | 'cuotas', startDate: string, today: string) {
  const count = plan === 'unico' ? 1 : price.installments;
  const amount = plan === 'unico' ? price.total - (price.installments > 1 ? pct(price.total, SINGLE_DISCOUNT) : 0) : price.installmentAmount;
  const base = startDate > today ? startDate : today;
  let y = Number(base.slice(0, 4));
  let m = Number(base.slice(5, 7));
  if (Number(base.slice(8, 10)) > 10) m += 1;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 + i, 10));
    return { number: i + 1, dueDate: d.toISOString().slice(0, 10), amount };
  });
}

/** Lo que hay que cobrar por una cuota en una fecha: primero la beca, después el recargo. */
export function quote(amount: number, grantPercent: number, dueDate: string, onDate: string) {
  const discount = pct(amount, grantPercent);
  const surcharge = onDate > dueDate ? pct(amount - discount, SURCHARGE) : 0;
  return { base: amount, discount, surcharge, total: amount - discount + surcharge };
}

export type InstallmentRow = { id: string; number: number; dueDate: string; amount: number; annulledAt: string | null };
export type PaymentRow = { id: string; installmentId: string; base: number; discount: number; surcharge: number; amount: number; receipt: number; paidOn: string; voided: boolean };
export type InstallmentState = 'Pagada' | 'Pendiente' | 'Vencida' | 'Becada parcial' | 'Anulada';

/** La deuda se calcula siempre a partir de las cuotas y los pagos no anulados. */
export function ledger(rows: InstallmentRow[], pays: PaymentRow[], grant: number, today: string) {
  const lines = [...rows].sort((a, b) => a.number - b.number).map((i) => {
    const payment = pays.find((p) => p.installmentId === i.id && !p.voided);
    if (payment) return { ...i, state: 'Pagada' as InstallmentState, due: 0, base: payment.base, discount: payment.discount, surcharge: payment.surcharge, total: payment.amount, payment };
    if (i.annulledAt) return { ...i, state: 'Anulada' as InstallmentState, due: 0, base: i.amount, discount: 0, surcharge: 0, total: 0, payment: undefined };
    const q = quote(i.amount, grant, i.dueDate, today);
    const state: InstallmentState = today > i.dueDate ? 'Vencida' : grant ? 'Becada parcial' : 'Pendiente';
    return { ...i, state, due: q.total, ...q, payment: undefined };
  });
  return {
    lines,
    debt: lines.reduce((s, l) => s + l.due, 0),
    overdue: lines.filter((l) => l.state === 'Vencida').reduce((s, l) => s + l.due, 0),
    paid: pays.filter((p) => !p.voided).reduce((s, p) => s + p.amount, 0),
  };
}

export type EncounterRow = { id: string; module: string; status: 'programado' | 'cerrado' | 'cancelado'; startsAt: string };

/** Asistencia efectiva: solo encuentros cerrados; el justificado cuenta como presente hasta el máximo de la regla. */
export function attendanceOf(encounters: EncounterRow[], marks: Map<string, Mark>, rule: CertRule) {
  const closed = encounters.filter((e) => e.status === 'cerrado').sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  let excused = 0;
  let effective = 0;
  const modules = new Set<string>();
  for (const e of closed) {
    const mark = marks.get(e.id);
    const counts = mark === 'presente' || (mark === 'justificado' && ++excused <= rule.maxJustified);
    if (counts) {
      effective += 1;
      modules.add(e.module);
    }
  }
  return {
    closed: closed.length,
    effective,
    excused,
    percent: closed.length ? Math.round((effective / closed.length) * 1000) / 10 : null,
    modulesDone: rule.modules.filter((m) => modules.has(m)),
    modulesMissing: rule.modules.filter((m) => !modules.has(m)),
  };
}

export type Work = 'sin entregar' | 'entregado' | 'aprobado' | 'a rehacer' | 'desaprobado';
export function workState(list: { attempt: number; result: 'aprobado' | 'rehacer' | 'desaprobado' | null; redoUntil: string | null }[], now: string) {
  const last = [...list].sort((a, b) => b.attempt - a.attempt)[0];
  if (!last) return { state: 'sin entregar' as Work, redoUntil: null, canDeliver: true };
  if (!last.result) return { state: 'entregado' as Work, redoUntil: null, canDeliver: false };
  if (last.result === 'rehacer') {
    const open = last.attempt < 2 && !!last.redoUntil && now <= last.redoUntil;
    return { state: 'a rehacer' as Work, redoUntil: last.redoUntil, canDeliver: open };
  }
  return { state: last.result as Work, redoUntil: null, canDeliver: false };
}

export function certification(input: { attendance: ReturnType<typeof attendanceOf>; rule: CertRule; work: Work; debt: number; finished: boolean }) {
  const { attendance: a, rule } = input;
  const missing: string[] = [];
  if (!input.finished) missing.push('Falta cerrar la cursada');
  if (a.percent === null || a.percent < rule.minAttendance) missing.push(`Asistencia ${a.percent === null ? 'sin datos' : `${String(a.percent)} %`} (mínimo ${String(rule.minAttendance)} %)`);
  if (a.modulesMissing.length) missing.push(`Falta completar: ${a.modulesMissing.join(', ')}`);
  if (input.work !== 'aprobado') missing.push('Falta el trabajo final aprobado');
  if (input.debt > 0) missing.push('Hay cuotas sin saldar');
  return { ok: missing.length === 0, missing };
}
