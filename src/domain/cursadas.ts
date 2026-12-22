// Lectura de cursadas completas: la usan la ficha, el portal, el docente y las reglas. Nada de esto se guarda calculado.
import { and, asc, eq, inArray, type SQL } from 'drizzle-orm';

import * as s from '@/db/schema';
import type { DB } from './types';
import { arDate } from './dates';
import { attendanceOf, certification, ledger, workState } from './rules';

export async function loadCursadas(db: DB, where: SQL | undefined, now = new Date()) {
  const ids = db.select({ id: s.enrollments.id }).from(s.enrollments).where(where);
  const comIds = db.select({ id: s.enrollments.commissionId }).from(s.enrollments).where(where);
  const [rows, inst, pays, grants, encs, att, adj, works, certs] = await Promise.all([
    db.select({ e: s.enrollments, c: s.commissions, w: s.workshops, st: s.students }).from(s.enrollments)
      .innerJoin(s.commissions, eq(s.commissions.id, s.enrollments.commissionId))
      .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
      .innerJoin(s.students, eq(s.students.id, s.enrollments.studentId))
      .where(where).orderBy(asc(s.students.name)),
    db.select().from(s.installments).where(inArray(s.installments.enrollmentId, ids)),
    db.select({ p: s.payments, v: s.paymentVoids }).from(s.payments).leftJoin(s.paymentVoids, eq(s.paymentVoids.paymentId, s.payments.id)).where(inArray(s.payments.enrollmentId, ids)),
    db.select().from(s.scholarships).where(inArray(s.scholarships.enrollmentId, ids)),
    db.select().from(s.encounters).where(inArray(s.encounters.commissionId, comIds)).orderBy(asc(s.encounters.startsAt)),
    db.select().from(s.attendance).where(inArray(s.attendance.enrollmentId, ids)),
    db.select().from(s.attendanceAdjustments).where(inArray(s.attendanceAdjustments.enrollmentId, ids)).orderBy(asc(s.attendanceAdjustments.createdAt)),
    db.select({ d: s.deliveries, g: s.grades }).from(s.deliveries).leftJoin(s.grades, eq(s.grades.deliveryId, s.deliveries.id)).where(inArray(s.deliveries.enrollmentId, ids)),
    db.select({ c: s.certificates, v: s.certificateVoids }).from(s.certificates).leftJoin(s.certificateVoids, eq(s.certificateVoids.certificateId, s.certificates.id)).where(inArray(s.certificates.enrollmentId, ids)),
  ]);
  const today = arDate(now);
  return rows.map(({ e, c, w, st }) => {
    const payments = pays.filter((x) => x.p.enrollmentId === e.id).map((x) => ({ ...x.p, voided: !!x.v, voidReason: x.v?.reason ?? null }));
    const grant = grants.find((g) => g.enrollmentId === e.id);
    const money = ledger(inst.filter((i) => i.enrollmentId === e.id), payments, grant?.percent ?? 0, today);
    const encounters = encs.filter((x) => x.commissionId === c.id);
    const marks = new Map<string, s.Mark>();
    for (const a of att) if (a.enrollmentId === e.id) marks.set(a.encounterId, a.value);
    for (const a of adj) if (a.enrollmentId === e.id) marks.set(a.encounterId, a.value);
    const attendance = attendanceOf(encounters, marks, c.rule);
    const deliveries = works.filter((x) => x.d.enrollmentId === e.id).map((x) => ({ ...x.d, result: x.g?.result ?? null, redoUntil: x.g?.redoUntil ?? null, comment: x.g?.comment ?? '' }));
    const work = workState(deliveries, now.toISOString());
    const certificates = certs.filter((x) => x.c.enrollmentId === e.id).map((x) => ({ ...x.c, voided: !!x.v, voidReason: x.v?.reason ?? null }));
    const condition = certification({ attendance, rule: c.rule, work: work.state, debt: money.debt, finished: e.status === 'finalizada' || e.status === 'certificada' });
    return { enrollment: e, commission: c, workshop: w, student: st, payments, grant, money, encounters, marks, attendance, deliveries, work, certificates, certificate: certificates.find((x) => !x.voided), condition };
  });
}
export type Cursada = Awaited<ReturnType<typeof loadCursadas>>[number];

export const ACTIVE: s.EnrollmentStatus[] = ['preinscripta', 'confirmada', 'cursando', 'finalizada', 'certificada'];
export const occupying = (commissionId: string) => and(eq(s.enrollments.commissionId, commissionId), inArray(s.enrollments.status, ACTIVE));
