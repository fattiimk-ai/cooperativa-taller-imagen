// Oferta pública: solo estos campos salen sin sesión (nunca datos de alumnos).
import { and, asc, count, eq, inArray, isNull, lte, desc } from 'drizzle-orm';

import { db } from '@/db';
import * as s from '@/db/schema';
import { ACTIVE } from './cursadas';
import { arDate } from './dates';

export async function publicOffer() {
  const [workshops, commissions, prices, taken, waiting] = await db.batch([
    db.select().from(s.workshops).orderBy(asc(s.workshops.sort)),
    db.select({ id: s.commissions.id, workshopId: s.commissions.workshopId, name: s.commissions.name, startDate: s.commissions.startDate, capacity: s.commissions.capacity })
      .from(s.commissions).where(isNull(s.commissions.closedAt)).orderBy(asc(s.commissions.startDate)),
    db.select().from(s.prices).where(lte(s.prices.validFrom, arDate(new Date()))).orderBy(desc(s.prices.validFrom), desc(s.prices.createdAt)),
    db.select({ id: s.enrollments.commissionId, n: count() }).from(s.enrollments)
      .innerJoin(s.commissions, eq(s.commissions.id, s.enrollments.commissionId))
      .where(and(isNull(s.commissions.closedAt), inArray(s.enrollments.status, ACTIVE))).groupBy(s.enrollments.commissionId),
    db.select({ id: s.waitlist.commissionId, n: count() }).from(s.waitlist).where(eq(s.waitlist.status, 'esperando')).groupBy(s.waitlist.commissionId),
  ]);
  return workshops.map((w) => ({
    ...w,
    price: prices.find((p) => p.workshopId === w.id) ?? null,
    commissions: commissions.filter((c) => c.workshopId === w.id).map((c) => {
      const waitingCount = waiting.find((x) => x.id === c.id)?.n ?? 0;
      return { ...c, free: Math.max(0, c.capacity - (taken.find((x) => x.id === c.id)?.n ?? 0)), waiting: waitingCount };
    }),
  }));
}
