import { and, asc, count, eq, gte, inArray, isNull } from 'drizzle-orm';
import Link from 'next/link';

import { Field } from '@/components/bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { DAY, fmtDateTime } from '@/domain/dates';
import { getViewer } from '@/lib/viewer';

export const metadata = { title: 'Cineclub' };

export default async function Cineclub() {
  const viewer = await getViewer();
  const since = new Date(Date.now() - DAY).toISOString();
  const list = await db.select().from(s.screenings).where(gte(s.screenings.startsAt, since)).orderBy(asc(s.screenings.startsAt)).limit(12);
  const ids = list.map((x) => x.id);
  const [taken, [me], booked] = await Promise.all([
    db.select({ id: s.reservations.screeningId, n: count() }).from(s.reservations).where(and(inArray(s.reservations.screeningId, ids), isNull(s.reservations.cancelledAt))).groupBy(s.reservations.screeningId),
    viewer ? db.select().from(s.students).where(eq(s.students.userId, viewer.userId)) : Promise.resolve([]),
    viewer?.role === 'coordinacion'
      ? db.select({ r: s.reservations, name: s.students.name, userId: s.students.userId }).from(s.reservations).innerJoin(s.students, eq(s.students.id, s.reservations.studentId)).where(and(inArray(s.reservations.screeningId, ids), isNull(s.reservations.cancelledAt))).orderBy(asc(s.students.name))
      : viewer ? db.select({ r: s.reservations, name: s.students.name, userId: s.students.userId }).from(s.reservations).innerJoin(s.students, eq(s.students.id, s.reservations.studentId)).where(and(eq(s.students.userId, viewer.userId), isNull(s.reservations.cancelledAt))) : Promise.resolve([]),
  ]);
  return (
    <AppPage title="Cineclub de los viernes" description="Temporada de verano, enero y febrero, a las 19:00. Gratis, con reserva: 30 butacas y un lugar por persona.">
      <p className="text-muted">Si reservás y faltás dos veces en la temporada, después podés reservar recién 48 horas antes de cada función.</p>
      {!list.length && <Card><EmptyState title="No hay funciones programadas" text="Volvé antes de la próxima temporada de verano." /></Card>}
      <div className="grid gap-4 md:grid-cols-2">
        {list.map((f) => {
          const free = f.capacity - (taken.find((t) => t.id === f.id)?.n ?? 0);
          const mine = booked.find((b) => b.r.screeningId === f.id && b.userId === viewer?.userId);
          return (
            <Card key={f.id} title={f.title}>
              <p className="font-semibold">{fmtDateTime(f.startsAt)}</p>
              <p className="my-2"><Badge tone={free > 0 ? 'green' : 'red'}>{free > 0 ? `Quedan ${String(free)} butacas` : 'Sala completa'}</Badge></p>
              {!viewer ? <Link className={button.primary} href="/login">Ingresá para reservar</Link>
                : viewer.role === 'alumno' ? (
                  mine ? (
                    <CommandForm type="cancelarReserva" values={{ reservationId: mine.r.id }} submit="Cancelar mi reserva" variant="secondary"><p className="font-semibold">Tenés tu butaca.</p></CommandForm>
                  ) : free > 0 && (
                    <CommandForm type="reservar" values={{ screeningId: f.id }} submit="Reservar mi butaca">
                      {me ? <><input type="hidden" name="name" value={me.name} /><input type="hidden" name="doc" value={me.doc} /></>
                        : <><Field label="Nombre y apellido" name="name" /><Field label="Documento" name="doc" /></>}
                    </CommandForm>
                  )
                ) : viewer.role === 'coordinacion' ? (
                  <details>
                    <summary className="cursor-pointer py-2 font-semibold">Reservas y asistencia</summary>
                    <ul className="divide-y divide-brand/10">
                      {booked.filter((b) => b.r.screeningId === f.id).map((b) => (
                        <li className="flex flex-wrap items-center justify-between gap-2 py-2" key={b.r.id}>
                          <span>{b.name} {b.r.attended !== null && <Badge tone={b.r.attended ? 'green' : 'red'}>{b.r.attended ? 'Asistió' : 'No asistió'}</Badge>}</span>
                          <span className="flex gap-2">
                            <CommandForm type="asistenciaCine" values={{ reservationId: b.r.id, attended: '1' }} submit="Asistió" variant="secondary" className="grid" />
                            <CommandForm type="asistenciaCine" values={{ reservationId: b.r.id, attended: '0' }} submit="No asistió" variant="secondary" className="grid" />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
            </Card>
          );
        })}
      </div>
    </AppPage>
  );
}
