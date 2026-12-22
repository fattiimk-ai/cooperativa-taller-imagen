import { asc, eq, inArray } from 'drizzle-orm';
import Link from 'next/link';

import { AppPage, Badge, button, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDateTime } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Mis comisiones' };

export default async function Docente() {
  const viewer = await requireRole('docente', 'coordinacion');
  const own = db.select({ id: s.commissionTeachers.commissionId }).from(s.commissionTeachers).where(eq(s.commissionTeachers.associateId, viewer.associateId ?? ''));
  const rows = await db.select({ c: s.commissions, w: s.workshops.name }).from(s.commissions)
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
    .where(viewer.role === 'coordinacion' ? undefined : inArray(s.commissions.id, own))
    .orderBy(asc(s.commissions.startDate)).limit(30);
  const encs = await db.select().from(s.encounters).where(inArray(s.encounters.commissionId, rows.map((r) => r.c.id))).orderBy(asc(s.encounters.startsAt));
  return (
    <AppPage title="Mis comisiones" description="Asistencia, entregas y devoluciones.">
      {!rows.length && <Card><EmptyState title="No tenés comisiones asignadas" text="Pedile a coordinación que te asigne una." /></Card>}
      <div className="grid gap-4 md:grid-cols-2">
        {rows.map(({ c, w }) => {
          const next = encs.find((e) => e.commissionId === c.id && e.status === 'programado');
          return (
            <Card key={c.id} title={w} action={c.closedAt ? <Badge tone="gray">Cerrada</Badge> : <Badge tone="blue">En curso</Badge>}>
              <p>{c.name}</p>
              <p className="my-2 text-muted">{next ? `Próximo sin cerrar: ${fmtDateTime(next.startsAt)}` : 'Sin encuentros pendientes'}</p>
              <div className="flex flex-wrap gap-2">
                {next && <Link className={button.primary} href={`/docente/encuentros/${next.id}`}>Tomar asistencia</Link>}
                <Link className={button.secondary} href={`/docente/comisiones/${c.id}`}>Ver comisión</Link>
              </div>
            </Card>
          );
        })}
      </div>
    </AppPage>
  );
}
