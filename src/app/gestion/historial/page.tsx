import { desc, eq, inArray, lt } from 'drizzle-orm';
import Link from 'next/link';

import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, input } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDateTime } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Historial' };

export default async function Historial({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  await requireRole('coordinacion');
  const before = String((await searchParams).antes ?? '').slice(0, 30);
  const [commands, proposals] = await Promise.all([
    db.select().from(s.commands).where(before ? lt(s.commands.at, before) : undefined).orderBy(desc(s.commands.at)).limit(25),
    db.select({ p: s.proposals, name: s.students.name, at: s.encounters.startsAt, commission: s.commissions.name }).from(s.proposals)
      .innerJoin(s.enrollments, eq(s.enrollments.id, s.proposals.enrollmentId))
      .innerJoin(s.students, eq(s.students.id, s.enrollments.studentId))
      .innerJoin(s.encounters, eq(s.encounters.id, s.proposals.entityId))
      .innerJoin(s.commissions, eq(s.commissions.id, s.encounters.commissionId))
      .orderBy(desc(s.proposals.createdAt)).limit(20),
  ]);
  const events = await db.select().from(s.events).where(inArray(s.events.commandId, commands.map((c) => c.id)));
  return (
    <AppPage title="Historial" description="Cada acción confirmada o rechazada, y las correcciones por decidir. Nada se borra.">
      <Card title="Propuestas de corrección">
        {proposals.map(({ p, name, at, commission }) => (
          <div className="border-b border-brand/10 py-3" key={p.id}>
            <p><Badge tone={p.status === 'pendiente' ? 'amber' : p.status === 'aprobada' ? 'green' : 'red'}>{p.status}</Badge> <b>{name}</b> → {p.value} · {commission} · {fmtDateTime(at)}</p>
            <p className="text-sm">Motivo: {p.reason} · Versión base {p.baseRevision}{p.decisionReason && ` · Decisión: ${p.decisionReason}`}</p>
            {p.status === 'pendiente' && (
              <CommandForm type="decidirPropuesta" values={{ proposalId: p.id, encounterId: p.entityId }} submit={null} className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
                <label className="text-sm font-semibold">Motivo de la decisión<input className={input} name="reason" required /></label>
                <button className={button.primary} type="submit" name="decision" value="aprobada">Aprobar</button>
                <button className={button.secondary} type="submit" name="decision" value="rechazada">Rechazar</button>
              </CommandForm>
            )}
          </div>
        ))}
      </Card>
      <Card title="Comandos">
        {commands.map((c) => {
          const ev = events.find((x) => x.commandId === c.id);
          return (
            <div className="border-b border-brand/10 py-2 text-sm" key={c.id}>
              <p><Badge tone={c.status === 'aplicado' ? 'green' : 'red'}>{c.status}</Badge> <b>{c.type}</b> · {c.entity} · {fmtDateTime(c.at)}</p>
              {ev ? <p>{ev.effect}: {ev.prevState} → {ev.newState} (revisión {ev.revision}){ev.reason && ` · ${ev.reason}`}</p> : <p>Sin cambios.</p>}
              {c.entity === 'inscripción' && <Link className="underline" href={`/gestion/inscripciones/${c.entityId}`}>Ver ficha</Link>}
              <p className="break-all text-muted">{c.id} · {c.actor}</p>
            </div>
          );
        })}
        {commands.length === 25 && <Link className={`${button.secondary} mt-3 inline-block`} href={`/gestion/historial?antes=${commands.at(-1)!.at}`}>Ver anteriores</Link>}
      </Card>
    </AppPage>
  );
}
