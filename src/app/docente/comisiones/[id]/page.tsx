import { eq } from 'drizzle-orm';
import { notFound, redirect } from 'next/navigation';

import { Field, pct, Select, StatusBadge } from '@/components/bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Card, input, Timeline } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { ACTIVE, loadCursadas } from '@/domain/cursadas';
import { fmtDate, fmtDay } from '@/domain/dates';
import { assertTeaches } from '@/domain/ops';
import { requireRole, toCtx } from '@/lib/viewer';

export const metadata = { title: 'Comisión' };

export default async function ComisionDocente({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole('docente', 'coordinacion');
  const { id } = await params;
  if (!(await assertTeaches(toCtx(viewer), id).then(() => true, () => false))) redirect('/docente');
  const [[row], encs, all] = await Promise.all([
    db.select({ c: s.commissions, w: s.workshops.name }).from(s.commissions).innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId)).where(eq(s.commissions.id, id)),
    db.select().from(s.encounters).where(eq(s.encounters.commissionId, id)).orderBy(s.encounters.startsAt),
    loadCursadas(db, eq(s.enrollments.commissionId, id)),
  ]);
  if (!row) notFound();
  const list = all.filter((c) => ACTIVE.includes(c.enrollment.status));
  return (
    <AppPage title={row.w} description={row.c.name}>
      <Card title="Calendario · tocá un encuentro">
        <Timeline items={encs.map((e) => ({ id: e.id, label: fmtDay(e.startsAt), sub: e.status === 'programado' ? e.module : e.status === 'cerrado' ? 'Cerrado' : 'Cancelado', tone: e.status === 'cerrado' ? 'green' : e.status === 'cancelado' ? 'red' : 'gray', href: `/docente/encuentros/${e.id}` }))} />
      </Card>
      <Card title={`Alumnos (${String(list.length)})`}>
        <ul className="divide-y divide-brand/10">
          {list.map((c) => {
            const last = [...c.deliveries].sort((a, b) => b.attempt - a.attempt)[0];
            return (
              <li className="py-3" key={c.enrollment.id}>
                <div className="flex flex-wrap items-center justify-between gap-2"><b>{c.student.name}</b><StatusBadge status={c.enrollment.status} /></div>
                <p className="text-sm">Asistencia {pct(c.attendance.percent)} · Trabajo: {c.work.state}{c.work.redoUntil && ` (hasta ${fmtDate(c.work.redoUntil)})`}</p>
                {last && <p className="break-all text-sm"><a className="underline" href={/^https?:\/\//.test(last.link) ? last.link : undefined} target="_blank" rel="noopener noreferrer">Ver entrega {last.attempt}</a>{last.comment && ` · ${last.comment}`}</p>}
                {last && !last.result && (
                  <CommandForm type="corregir" values={{ enrollmentId: c.enrollment.id }} submit="Guardar devolución" className="mt-2 grid gap-3 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
                    <Select label="Resultado" name="result" options={[['aprobado', 'Aprobado'], ['a rehacer', 'A rehacer'], ['desaprobado', 'Desaprobado']]} />
                    <Field label="Devolución" name="comment"><input className={input} name="comment" maxLength={500} /></Field>
                  </CommandForm>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </AppPage>
  );
}
