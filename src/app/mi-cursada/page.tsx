import { and, asc, desc, eq, gte, isNull } from 'drizzle-orm';
import Link from 'next/link';

import { Field, Installments, pct, StatusBadge } from '@/components/bits';
import { ExpireOnOpen, Share } from '@/components/client-bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, EmptyState, Timeline } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { loadCursadas, type Cursada } from '@/domain/cursadas';
import { fmtDate, fmtDateTime, fmtDay, money } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Mi cursada' };

function headline(c: Cursada) {
  const e = c.enrollment;
  if (e.status === 'preinscripta') return `Reservamos tu lugar: pagá la primera cuota antes del ${fmtDateTime(e.deadline!)}.`;
  if (e.status === 'certificada') return '¡Corte y queda! Tu certificado está listo.';
  if (e.status === 'vencida') return 'La preinscripción venció. Podés volver a inscribirte si hay lugar.';
  if (e.status === 'baja' || e.status === 'cancelada') return 'Esta inscripción está dada de baja.';
  if (c.work.state !== 'aprobado') return 'Te falta una entrega aprobada para certificar.';
  if (c.money.overdue > 0) return 'Tenés cuotas vencidas: saldalas para poder certificar.';
  return `Ya tenés tu lugar en el taller: ${c.workshop.scheduleText.toLowerCase()}.`;
}

export default async function MiCursada() {
  const viewer = await requireRole('alumno');
  const [me] = await db.select().from(s.students).where(eq(s.students.userId, viewer.userId));
  const [list, requests, waits, credits, bookings] = me
    ? await Promise.all([
        loadCursadas(db, eq(s.enrollments.studentId, me.id)),
        db.select().from(s.levelRequests).where(eq(s.levelRequests.studentId, me.id)).orderBy(desc(s.levelRequests.createdAt)),
        db.select({ w: s.waitlist, c: s.commissions.name, t: s.workshops.name }).from(s.waitlist).innerJoin(s.commissions, eq(s.commissions.id, s.waitlist.commissionId)).innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId)).where(and(eq(s.waitlist.studentId, me.id), eq(s.waitlist.status, 'esperando'))),
        db.select().from(s.creditNotes).where(eq(s.creditNotes.studentId, me.id)),
        db.select({ r: s.reservations, f: s.screenings }).from(s.reservations).innerJoin(s.screenings, eq(s.screenings.id, s.reservations.screeningId)).where(and(eq(s.reservations.studentId, me.id), isNull(s.reservations.cancelledAt), gte(s.screenings.startsAt, new Date().toISOString()))).orderBy(asc(s.screenings.startsAt)),
      ])
    : [[], [], [], [], []] as const;
  const used = list.flatMap((c) => c.payments).filter((p) => p.method === 'nota_credito' && !p.voided).reduce((a, p) => a + p.amount, 0);
  const balance = credits.reduce((a, x) => a + x.amount, 0) - used;
  return (
    <AppPage title="Mi cursada" description={`Hola, ${me?.name ?? viewer.name}. Acá están tus talleres, pagos y certificados.`}>
      <ExpireOnOpen />
      {!list.length && !waits.length && <Card><EmptyState title="Todavía no tenés cursadas" text="Elegí un taller y reservá tu lugar." action={<Link className={button.primary} href="/">Ver talleres</Link>} /></Card>}
      {waits.map(({ w, c, t }) => <Card key={w.id} title={t}><p>Estás en la lista de espera de «{c}» desde el {fmtDateTime(w.createdAt)}. Si se libera un lugar vas a tener 48 horas para pagar.</p></Card>)}
      {[...list].sort((a, b) => b.enrollment.createdAt.localeCompare(a.enrollment.createdAt)).map((c) => {
        const next = c.encounters.find((x) => x.status === 'programado');
        const live = !['vencida', 'baja', 'cancelada'].includes(c.enrollment.status);
        return (
          <Card key={c.enrollment.id} title={c.workshop.name} action={<StatusBadge status={c.enrollment.status} />}>
            <p className="text-lg font-semibold">{headline(c)}</p>
            <p className="text-muted">{c.commission.name}</p>
            {live && (
              <>
                <div className="my-4">
                  <Timeline items={c.encounters.map((x) => {
                    const mark = c.marks.get(x.id);
                    return { id: x.id, label: fmtDay(x.startsAt), sub: x.status === 'cancelado' ? 'Cancelado' : mark ?? x.module, tone: mark === 'presente' ? 'green' : mark === 'ausente' ? 'red' : mark === 'justificado' ? 'amber' : x.id === next?.id ? 'blue' : 'gray' };
                  })} />
                </div>
                <p>Asistencia: <b>{pct(c.attendance.percent)}</b> (mínimo {c.commission.rule.minAttendance} %) · Trabajo final: <b>{c.work.state}</b></p>
                {c.work.redoUntil && <p>Podés reentregar una sola vez hasta el {fmtDate(c.work.redoUntil)}.</p>}
                {c.deliveries.filter((d) => d.comment).map((d) => <p className="text-sm text-muted" key={d.id}>Devolución: {d.comment}</p>)}
                <div className="mt-2 flex flex-wrap gap-2">
                  <a className={button.secondary} href={`/api/ics/${c.commission.id}`}>Descargar encuentros (.ics)</a>
                  <Share text={`${c.workshop.name} (${c.commission.name}). Próximo encuentro: ${next ? fmtDateTime(next.startsAt) : 'sin fecha'}.`} />
                </div>
              </>
            )}
            <h3 className="mt-5 font-display text-2xl">Mis pagos · debés {money(c.money.debt)}</h3>
            <Installments c={c} />
            {c.payments.length > 0 && (
              <ul className="flex flex-wrap gap-3">
                {c.payments.map((p) => <li key={p.id}><Link className="inline-block py-2 underline" href={`/recibos/${p.id}`}>Recibo {String(p.receipt).padStart(4, '0')}{p.voided && ' (anulado)'}</Link></li>)}
              </ul>
            )}
            {c.work.canDeliver && ['confirmada', 'cursando', 'finalizada'].includes(c.enrollment.status) && (
              <CommandForm type="entregar" revision={undefined} values={{ enrollmentId: c.enrollment.id }} submit="Entregar trabajo" className="mt-4 grid gap-3">
                <Field label="Enlace a tu trabajo final" name="link" type="url" placeholder="https://" />
              </CommandForm>
            )}
            {c.certificates.map((x) => (
              <p className="mt-4 flex flex-wrap items-center gap-2" key={x.id}>
                <Link className={button.primary} href={`/certificados/${x.id}`}>Ver certificado {x.code}</Link>
                {x.voided && <Badge tone="red">Anulado</Badge>}
              </p>
            ))}
          </Card>
        );
      })}
      {requests.length > 0 && (
        <Card title="Solicitudes de Nivel 2">
          {requests.map((r) => <p key={r.id}><Badge tone={r.status === 'aprobada' ? 'green' : r.status === 'rechazada' ? 'red' : 'amber'}>{r.status}</Badge> {r.detail} {r.reason && <span className="text-muted">— {r.reason}</span>}</p>)}
        </Card>
      )}
      {credits.length > 0 && <Card title="Nota de crédito"><p>Tenés <b>{money(balance)}</b> a favor para otro taller.</p></Card>}
      {bookings.length > 0 && <Card title="Cineclub">{bookings.map((b) => <p key={b.r.id}>{fmtDateTime(b.f.startsAt)} · {b.f.title}</p>)}<Link className="underline" href="/cineclub">Gestionar mis reservas</Link></Card>}
    </AppPage>
  );
}
