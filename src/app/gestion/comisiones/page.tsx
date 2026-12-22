import { asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import Link from 'next/link';

import { Field, Select } from '@/components/bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, Card, input } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { ACTIVE } from '@/domain/cursadas';
import { arDate, fmtDate, money } from '@/domain/dates';
import { priceFor } from '@/domain/ops';
import type { DB } from '@/domain/types';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Comisiones' };

export default async function Comisiones() {
  await requireRole('coordinacion');
  const [rows, workshops, teachers] = await Promise.all([
    db.select({ c: s.commissions, w: s.workshops.name }).from(s.commissions).innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId)).orderBy(desc(s.commissions.startDate)).limit(30),
    db.select().from(s.workshops).orderBy(asc(s.workshops.sort)).limit(30),
    db.select().from(s.associates).where(eq(s.associates.kind, 'docente')).orderBy(asc(s.associates.name)).limit(100),
  ]);
  const used = await db.select({ id: s.enrollments.commissionId, n: count(sql`1`) }).from(s.enrollments)
    .where(sql`${inArray(s.enrollments.commissionId, rows.map((r) => r.c.id))} and ${inArray(s.enrollments.status, ACTIVE)}`).groupBy(s.enrollments.commissionId);
  const prices = await Promise.all(workshops.map((w) => priceFor(db as unknown as DB, w.id, arDate(new Date()))));
  const options = teachers.filter((t) => !t.archivedAt).map((t): [string, string] => [t.id, t.name]);
  return (
    <AppPage title="Comisiones y talleres">
      <Card title="Comisiones">
        <ul className="divide-y divide-brand/10">
          {rows.map(({ c, w }) => (
            <li key={c.id}>
              <Link className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 hover:bg-brand/5" href={`/gestion/comisiones/${c.id}`}>
                <span><b>{w}</b> · {c.name} <span className="text-sm text-muted">{fmtDate(c.startDate)}</span></span>
                <span className="flex items-center gap-2 tabular-nums">{used.find((u) => u.id === c.id)?.n ?? 0}/{c.capacity} {c.closedAt && <Badge tone="gray">Cerrada</Badge>}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Nueva comisión">
        <CommandForm type="nuevaComision" submit="Crear comisión" className="grid gap-4 sm:grid-cols-3">
          <Select label="Taller" name="workshopId" options={workshops.map((w): [string, string] => [w.id, w.name])} />
          <Field label="Nombre" name="name" placeholder="Sábados otoño" />
          <Field label="Primer encuentro" name="startDate" type="date" />
          <Field label="Hora" name="startTime" type="time" />
          <Field label="Cupo" name="capacity" type="number" min={1} max={200} />
          <Select label="Docente" name="teacher" options={options} />
          <Select label="Segundo docente (opcional)" name="teacher2" required={false} options={[['', 'Ninguno'], ...options]} />
        </CommandForm>
      </Card>
      <Card title="Talleres y precios">
        {workshops.map((w, i) => (
          <details className="border-b border-brand/10" key={w.id}>
            <summary className="cursor-pointer py-3 font-semibold">{w.name} · {prices[i] ? money(prices[i].total) : 'sin precio'}</summary>
            <div className="grid gap-6 pb-4 md:grid-cols-2">
              <CommandForm type="editarTaller" values={{ workshopId: w.id }} submit="Guardar taller" variant="secondary">
                <Field label="Nombre" name="name" defaultValue={w.name} />
                <Field label="Descripción" name="description"><textarea className={input} name="description" rows={3} defaultValue={w.description} required /></Field>
              </CommandForm>
              <CommandForm type="nuevoPrecio" values={{ workshopId: w.id }} submit="Guardar precio nuevo" variant="secondary">
                <p className="text-sm text-muted">Solo afecta a las inscripciones nuevas.</p>
                <Field label="Vigente desde" name="validFrom" type="date" defaultValue={arDate(new Date())} />
                <Field label="Precio total" name="total" type="number" min={1} />
                <Field label="Cantidad de cuotas" name="installments" type="number" min={1} max={12} defaultValue={prices[i]?.installments ?? 1} />
              </CommandForm>
            </div>
          </details>
        ))}
      </Card>
    </AppPage>
  );
}
