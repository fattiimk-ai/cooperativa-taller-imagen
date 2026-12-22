import { and, asc, count, eq, inArray } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Field, PersonFields, Select } from '@/components/bits';
import { Share } from '@/components/client-bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, input, Timeline } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { ACTIVE, occupying } from '@/domain/cursadas';
import { arDate, fmtDate, fmtDay, money } from '@/domain/dates';
import { priceFor } from '@/domain/ops';
import { buildPlan } from '@/domain/rules';
import type { DB } from '@/domain/types';
import { getViewer } from '@/lib/viewer';

export const metadata = { title: 'Inscripción' };

export default async function Comision({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row] = await db.select({ c: s.commissions, w: s.workshops }).from(s.commissions).innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId)).where(eq(s.commissions.id, id));
  if (!row) notFound();
  const { c, w } = row;
  const viewer = await getViewer();
  const today = arDate(new Date());
  const [encs, [taken], [waiting], price, [me]] = await Promise.all([
    db.select().from(s.encounters).where(eq(s.encounters.commissionId, id)).orderBy(asc(s.encounters.startsAt)),
    db.select({ n: count() }).from(s.enrollments).where(occupying(id)),
    db.select({ n: count() }).from(s.waitlist).where(and(eq(s.waitlist.commissionId, id), eq(s.waitlist.status, 'esperando'))),
    priceFor(db as unknown as DB, w.id, today),
    viewer ? db.select().from(s.students).where(eq(s.students.userId, viewer.userId)) : Promise.resolve([]),
  ]);
  const free = Math.max(0, c.capacity - (taken?.n ?? 0));
  const full = free === 0 || (waiting?.n ?? 0) > 0;
  const mine = me ? await db.select().from(s.enrollments).where(and(eq(s.enrollments.commissionId, id), eq(s.enrollments.studentId, me.id), inArray(s.enrollments.status, ACTIVE))) : [];
  const single = price && buildPlan(price, 'unico', c.startDate, today)[0]!.amount;
  const next = encs.find((e) => e.status === 'programado');
  return (
    <AppPage title={w.name} description={`${c.name} · ${w.scheduleText} · desde el ${fmtDate(c.startDate)}`}>
      <div className="flex flex-wrap items-center gap-3">
        {c.closedAt ? <Badge tone="gray">Cursada terminada</Badge> : full ? <Badge tone="red">Completa · lista de espera</Badge> : <Badge tone="green">Quedan {free} {free === 1 ? 'lugar' : 'lugares'}</Badge>}
        {price && <span className="font-semibold">{money(price.total)}{price.installments > 1 && ` o ${String(price.installments)} cuotas de ${money(price.installmentAmount)}`}</span>}
      </div>
      <Card title="Calendario de la comisión" action={<a className={button.secondary} href={`/api/ics/${id}`}>Descargar .ics</a>}>
        <Timeline items={encs.map((e) => ({ id: e.id, label: fmtDay(e.startsAt), sub: e.status === 'cancelado' ? 'Cancelado' : e.module, tone: e.status === 'cerrado' ? 'green' : e.status === 'cancelado' ? 'red' : e.id === next?.id ? 'blue' : 'gray' }))} />
        <div className="mt-4">
          <Share text={`${w.name} (${c.name}): ${w.scheduleText}, desde el ${fmtDate(c.startDate)}. ${full ? 'Está completa, hay lista de espera.' : `Quedan ${String(free)} lugares.`} Cooperativa Taller Imagen.`} />
        </div>
      </Card>
      {!c.closedAt && price && (
        <Card title={full ? 'Anotate en la lista de espera' : 'Reservá tu lugar'}>
          {w.level === 2 && <p className="mb-4">El Nivel 2 pide Nivel 1 aprobado o una experiencia aprobada por coordinación.</p>}
          {!viewer ? (
            <div className="flex flex-wrap items-center gap-3">
              <p>Para inscribirte necesitás tu cuenta de alumno.</p>
              <Link className={button.primary} href="/login">Ingresar</Link>
              <Link className={button.secondary} href="/register">Crear cuenta</Link>
            </div>
          ) : viewer.role !== 'alumno' ? (
            <p>Estás con una cuenta del equipo: la inscripción la hace cada alumno desde la suya.</p>
          ) : mine.length ? (
            <p>Ya tenés tu lugar en este taller. <Link className="font-semibold underline" href="/mi-cursada">Ver mi cursada</Link></p>
          ) : (
            <CommandForm type={full ? 'espera' : 'inscribir'} values={{ commissionId: id }} className="grid gap-4 sm:grid-cols-2" submit={full ? 'Anotarme en la lista de espera' : 'Preinscribirme'} fallback={{ type: 'espera', label: 'Anotarme en la lista de espera' }}>
              <PersonFields me={me} />
              <Select label="Plan de pago" name="plan" options={price.installments > 1
                ? [['cuotas', `${String(price.installments)} cuotas de ${money(price.installmentAmount)}`], ['unico', `Pago único ${money(single!)} (10 % de descuento)`]]
                : [['unico', `Pago único ${money(price.total)}`]]} />
              <p className="self-end text-sm text-muted">Tenés 72 horas para pagar la primera cuota en la escuela. Cada cuota vence el día 10; desde el 11 suma 8 % de recargo.</p>
            </CommandForm>
          )}
        </Card>
      )}
      {w.level === 2 && viewer?.role === 'alumno' && (
        <Card title="¿Ya filmaste? Pedí entrar al Nivel 2">
          <CommandForm type="pedirNivel2" className="grid gap-4 sm:grid-cols-2" submit="Enviar solicitud" variant="secondary">
            <PersonFields me={me} />
            <Select label="Tu experiencia" name="kind" options={[['cortometraje', 'Realicé un cortometraje'], ['estudios', 'Estudios audiovisuales o de comunicación']]} />
            <Field label="Contanos un poco más" name="detail"><textarea className={input} name="detail" required rows={3} maxLength={500} /></Field>
          </CommandForm>
        </Card>
      )}
    </AppPage>
  );
}
