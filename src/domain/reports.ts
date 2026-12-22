// Informes: solo leen y consolidan. La pantalla y el CSV salen de la misma consulta.
import { and, asc, eq, gte, inArray, lt, lte } from 'drizzle-orm';

import { db } from '@/db';
import * as s from '@/db/schema';
import { arDate, arInstant } from './dates';

/** Todos los pagos del período (los anulados se listan aparte y no suman). */
export async function collections(from: string, to: string) {
  const rows = await db.select({ p: s.payments, v: s.paymentVoids, student: s.students.name, workshop: s.workshops.name, commission: s.commissions.name })
    .from(s.payments)
    .innerJoin(s.students, eq(s.students.id, s.payments.studentId))
    .innerJoin(s.enrollments, eq(s.enrollments.id, s.payments.enrollmentId))
    .innerJoin(s.commissions, eq(s.commissions.id, s.enrollments.commissionId))
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
    .leftJoin(s.paymentVoids, eq(s.paymentVoids.paymentId, s.payments.id))
    .where(and(gte(s.payments.paidOn, from), lte(s.payments.paidOn, to)))
    .orderBy(asc(s.payments.receipt)).limit(2000);
  const valid = rows.filter((r) => !r.v);
  return { rows: valid, voided: rows.filter((r) => r.v), total: valid.reduce((a, r) => a + r.p.amount, 0) };
}

/** Horas por asociado: encuentros cerrados del mes, repartidos en partes iguales entre quienes los dictaron. */
export async function hoursByMonth(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const where = and(eq(s.encounters.status, 'cerrado'), gte(s.encounters.startsAt, arInstant(`${month}-01`, '00:00')), lt(s.encounters.startsAt, arInstant(next, '00:00')));
  const encs = await db.select({ e: s.encounters, commission: s.commissions.name, workshop: s.workshops.name }).from(s.encounters)
    .innerJoin(s.commissions, eq(s.commissions.id, s.encounters.commissionId))
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
    .where(where).orderBy(asc(s.encounters.startsAt));
  const [teachers, associates] = await Promise.all([
    db.select().from(s.encounterTeachers).where(inArray(s.encounterTeachers.encounterId, db.select({ id: s.encounters.id }).from(s.encounters).where(where))),
    db.select().from(s.associates),
  ]);
  const detail = encs.flatMap(({ e, commission, workshop }) => {
    const mine = teachers.filter((t) => t.encounterId === e.id);
    return mine.map((t) => ({ associate: associates.find((a) => a.id === t.associateId)!.name, date: arDate(e.startsAt), workshop, commission, number: e.number, minutes: e.durationMin / mine.length, shared: mine.length > 1 }));
  });
  const totals = associates.map((a) => ({ ...a, minutes: detail.filter((d) => d.associate === a.name).reduce((x, d) => x + d.minutes, 0) }))
    .filter((a) => !a.archivedAt || a.minutes > 0).sort((a, b) => a.name.localeCompare(b.name));
  return { detail, totals, encounters: encs.length, minutes: encs.reduce((a, x) => a + x.e.durationMin, 0) };
}
