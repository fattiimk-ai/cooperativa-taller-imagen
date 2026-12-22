import { desc, eq, inArray, like, lt } from 'drizzle-orm';
import Link from 'next/link';

import { Field, StatusBadge } from '@/components/bits';
import { AppPage, Badge, button, Card } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDate, money } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Pagos' };

export default async function Pagos({ searchParams }: { searchParams: Promise<{ alumno?: string; antes?: string }> }) {
  await requireRole('administracion', 'coordinacion');
  const q = await searchParams;
  const term = String(q.alumno ?? '').replace(/[%_]/g, '').trim().slice(0, 60);
  const before = Number(q.antes) || 0;
  const [found, pays] = await Promise.all([
    term
      ? db.select({ e: s.enrollments, name: s.students.name, w: s.workshops.name }).from(s.enrollments)
          .innerJoin(s.students, eq(s.students.id, s.enrollments.studentId))
          .innerJoin(s.commissions, eq(s.commissions.id, s.enrollments.commissionId))
          .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
          .where(inArray(s.enrollments.studentId, db.select({ id: s.students.id }).from(s.students).where(like(s.students.name, `%${term}%`)).limit(20)))
          .orderBy(s.students.name).limit(40)
      : Promise.resolve([]),
    db.select({ p: s.payments, v: s.paymentVoids.paymentId, name: s.students.name }).from(s.payments)
      .innerJoin(s.students, eq(s.students.id, s.payments.studentId))
      .leftJoin(s.paymentVoids, eq(s.paymentVoids.paymentId, s.payments.id))
      .where(before ? lt(s.payments.receipt, before) : undefined).orderBy(desc(s.payments.receipt)).limit(25),
  ]);
  return (
    <AppPage title="Pagos" description="Buscá al alumno para registrar o anular un pago.">
      <Card>
        <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" method="get">
          <Field label="Alumno" name="alumno" defaultValue={term} />
          <button className={button.primary} type="submit">Buscar</button>
        </form>
        {term && !found.length && <p className="mt-3">No encontramos a nadie con ese nombre.</p>}
        {found.map((x) => (
          <Link className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-brand/10 py-2 hover:bg-brand/5" key={x.e.id} href={`/gestion/inscripciones/${x.e.id}`}>
            <span><b>{x.name}</b> · {x.w}</span><StatusBadge status={x.e.status} />
          </Link>
        ))}
      </Card>
      <Card title="Recibos">
        {pays.map((x) => (
          <Link className="flex min-h-11 items-center justify-between gap-2 border-b border-brand/10 py-2 hover:bg-brand/5" key={x.p.id} href={`/recibos/${x.p.id}`}>
            <span>{String(x.p.receipt).padStart(4, '0')} · {x.name}<span className="block text-sm text-muted">{fmtDate(x.p.paidOn)}</span></span>
            <span className="flex items-center gap-2">{x.v && <Badge tone="red">Anulado</Badge>}<b className="tabular-nums">{money(x.p.amount)}</b></span>
          </Link>
        ))}
        {pays.length === 25 && <Link className={`${button.secondary} mt-3 inline-block`} href={`/gestion/pagos?antes=${String(pays.at(-1)!.p.receipt)}`}>Ver anteriores</Link>}
      </Card>
    </AppPage>
  );
}
