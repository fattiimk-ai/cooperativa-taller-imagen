import { Field, Select } from '@/components/bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { arDate, hours } from '@/domain/dates';
import { hoursByMonth } from '@/domain/reports';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Asociados' };

export default async function Asociados({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  await requireRole('administracion', 'coordinacion');
  const raw = (await searchParams).mes ?? '';
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(raw) ? raw : arDate(new Date()).slice(0, 7);
  const [all, report] = await Promise.all([db.select().from(s.associates).orderBy(s.associates.name).limit(200), hoursByMonth(month)]);
  return (
    <AppPage title="Asociados y horas" description="Las horas salen de los encuentros cerrados. Si hay dos docentes, se reparten en partes iguales.">
      <Card>
        <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" method="get">
          <Field label="Mes" name="mes" type="month" defaultValue={month} />
          <button className={button.primary} type="submit">Ver mes</button>
        </form>
      </Card>
      <Card title="Asociados">
        {all.map((a) => (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand/10 py-2" key={a.id}>
            <span><b>{a.name}</b> <span className="text-sm text-muted">{a.kind}</span></span>
            <span className="flex items-center gap-3">
              <b className="tabular-nums">{hours(report.totals.find((t) => t.id === a.id)?.minutes ?? 0)}</b>
              {a.archivedAt ? <Badge tone="gray">Archivado</Badge> : <CommandForm type="archivarAsociado" values={{ associateId: a.id }} submit="Archivar" variant="secondary" className="grid" />}
            </span>
          </div>
        ))}
      </Card>
      <Card title="Nuevo asociado">
        <CommandForm type="nuevoAsociado" submit="Agregar" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Field label="Nombre" name="name" />
          <Select label="Rol" name="kind" options={[['docente', 'Docente'], ['tecnico', 'Técnico'], ['administracion', 'Administración']]} />
        </CommandForm>
      </Card>
    </AppPage>
  );
}
