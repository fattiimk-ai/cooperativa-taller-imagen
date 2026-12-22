import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';

import { PrintButton, Share } from '@/components/client-bits';
import { AppPage, Badge, Card } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDate, money } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Recibo' };

export default async function Recibo({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole('alumno', 'administracion', 'coordinacion');
  const { id } = await params;
  const [row] = await db.select({ p: s.payments, v: s.paymentVoids, st: s.students, i: s.installments, w: s.workshops.name, c: s.commissions.name }).from(s.payments)
    .innerJoin(s.students, eq(s.students.id, s.payments.studentId))
    .innerJoin(s.installments, eq(s.installments.id, s.payments.installmentId))
    .innerJoin(s.enrollments, eq(s.enrollments.id, s.payments.enrollmentId))
    .innerJoin(s.commissions, eq(s.commissions.id, s.enrollments.commissionId))
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
    .leftJoin(s.paymentVoids, eq(s.paymentVoids.paymentId, s.payments.id))
    .where(eq(s.payments.id, id));
  if (!row || (viewer.role === 'alumno' && row.st.userId !== viewer.userId)) notFound();
  const number = String(row.p.receipt).padStart(4, '0');
  return (
    <AppPage title={`Recibo ${number}`} action={<PrintButton />}>
      <Card title={`Cooperativa Taller Imagen · Recibo ${number}`} action={<Badge tone={row.v ? 'red' : 'green'}>{row.v ? 'Anulado' : 'Vigente'}</Badge>}>
        <p>{fmtDate(row.p.paidOn)} · {row.st.name} ({row.st.doc})</p>
        <p>{row.w} · {row.c} · cuota {row.i.number}</p>
        <p>Medio: {row.p.method.replace('_', ' de ')}</p>
        <table className="mt-4 w-full max-w-sm tabular-nums">
          <tbody>
            <tr><td>Cuota</td><td className="text-right">{money(row.p.base)}</td></tr>
            <tr><td>Beca</td><td className="text-right">− {money(row.p.discount)}</td></tr>
            <tr><td>Recargo</td><td className="text-right">{money(row.p.surcharge)}</td></tr>
            <tr className="border-t-2 border-brand text-xl font-bold"><td>Total</td><td className="text-right">{money(row.p.amount)}</td></tr>
          </tbody>
        </table>
        {row.v && <p className="mt-4 font-semibold text-rec-ink">Anulado el {fmtDate(row.v.voidedAt)}: {row.v.reason}</p>}
      </Card>
      <Share text={`Recibo ${number} de Cooperativa Taller Imagen: ${money(row.p.amount)} por ${row.w}${row.v ? ' (anulado)' : ''}.`} />
    </AppPage>
  );
}
