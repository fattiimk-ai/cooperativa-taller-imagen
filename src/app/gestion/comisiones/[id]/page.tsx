import { and, asc, eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Field, pct, Select, StatusBadge } from '@/components/bits';
import { ExpireOnOpen, Share } from '@/components/client-bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, input } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { revisionOf } from '@/domain/commands';
import { ACTIVE, loadCursadas } from '@/domain/cursadas';
import { fmtDateTime, money } from '@/domain/dates';
import type { DB } from '@/domain/types';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Comisión' };

export default async function ComisionGestion({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('coordinacion');
  const { id } = await params;
  const [row] = await db.select({ c: s.commissions, w: s.workshops.name }).from(s.commissions).innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId)).where(eq(s.commissions.id, id));
  if (!row) notFound();
  const { c, w } = row;
  const [list, waits, encs, revision] = await Promise.all([
    loadCursadas(db, eq(s.enrollments.commissionId, id)),
    db.select({ w: s.waitlist, name: s.students.name, phone: s.students.phone }).from(s.waitlist).innerJoin(s.students, eq(s.students.id, s.waitlist.studentId)).where(and(eq(s.waitlist.commissionId, id), eq(s.waitlist.status, 'esperando'))).orderBy(asc(s.waitlist.createdAt)),
    db.select().from(s.encounters).where(eq(s.encounters.commissionId, id)).orderBy(asc(s.encounters.startsAt)),
    revisionOf({ db: db as unknown as DB }, id),
  ]);
  const taken = list.filter((x) => ACTIVE.includes(x.enrollment.status)).length;
  return (
    <AppPage title={w} description={`${c.name} · ${String(taken)} de ${String(c.capacity)} lugares ocupados`} action={<Link className={button.secondary} href="/gestion/comisiones">Volver</Link>}>
      <ExpireOnOpen />
      <Card title={`Inscripciones (${String(list.length)})`}>
        <ul className="divide-y divide-brand/10">
          {list.map((x) => (
            <li key={x.enrollment.id}>
              <Link className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 hover:bg-brand/5" href={`/gestion/inscripciones/${x.enrollment.id}`}>
                <span><b>{x.student.name}</b><span className="block text-sm text-muted">Asistencia {pct(x.attendance.percent)} · {x.work.state} · debe {money(x.money.debt)}</span></span>
                <span className="flex gap-2">{x.enrollment.status === 'finalizada' && <Badge tone={x.condition.ok ? 'green' : 'amber'}>{x.condition.ok ? 'En condición' : 'Le falta'}</Badge>}<StatusBadge status={x.enrollment.status} /></span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={`Lista de espera (${String(waits.length)})`}>
        {!waits.length && <p className="text-muted">No hay nadie esperando.</p>}
        <ol className="list-decimal pl-5">
          {waits.map((x) => <li className="py-1" key={x.w.id}>{x.name} · {x.phone} · desde {fmtDateTime(x.w.createdAt)}</li>)}
        </ol>
        {waits.length > 0 && <Share text={`Hola ${waits[0]!.name}, cuando se libere un lugar en ${w} (${c.name}) vas a tener 48 horas para confirmarlo.`} />}
      </Card>
      {!c.closedAt && (
        <Card title="Cupo y cierre">
          <div className="grid gap-6 md:grid-cols-2">
            <CommandForm type="cupo" revision={revision} values={{ commissionId: id }} submit="Cambiar cupo" variant="secondary">
              <Field label="Cupo" name="capacity" type="number" min={1} defaultValue={c.capacity} />
            </CommandForm>
            <CommandForm type="cerrarCursada" revision={revision} values={{ commissionId: id }} submit="Cerrar cursada">
              <p className="text-sm">Pasa las inscripciones confirmadas a «Finalizada». Requiere todos los encuentros cerrados o cancelados.</p>
            </CommandForm>
          </div>
        </Card>
      )}
      <Card title="Encuentros">
        <ul className="divide-y divide-brand/10">
          {encs.map((e) => (
            <li className="py-2" key={e.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link className="underline" href={`/docente/encuentros/${e.id}`}>{fmtDateTime(e.startsAt)} · {e.module}</Link>
                <Badge tone={e.status === 'cerrado' ? 'green' : e.status === 'cancelado' ? 'red' : 'gray'}>{e.status}</Badge>
              </div>
              {e.status === 'programado' && (
                <details>
                  <summary className="cursor-pointer py-2 text-sm underline">Cancelar encuentro</summary>
                  <CommandForm type="cancelarEncuentro" values={{ encounterId: e.id }} submit="Confirmar cancelación" variant="secondary">
                    <Field label="Motivo" name="reason" />
                  </CommandForm>
                </details>
              )}
            </li>
          ))}
        </ul>
        {!c.closedAt && (
          <CommandForm type="agregarEncuentro" values={{ commissionId: id }} submit="Agregar encuentro" variant="secondary" className="mt-4 grid gap-3 sm:grid-cols-3">
            <Select label="Módulo" name="module" options={c.rule.modules.map((m): [string, string] => [m, m])} />
            <Field label="Fecha" name="date" type="date" />
            <Field label="Hora" name="time"><input className={input} name="time" type="time" defaultValue={c.startTime} required /></Field>
          </CommandForm>
        )}
      </Card>
    </AppPage>
  );
}
