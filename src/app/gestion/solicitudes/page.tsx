import { desc, eq } from 'drizzle-orm';

import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDate } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Solicitudes de Nivel 2' };

export default async function Solicitudes() {
  await requireRole('coordinacion');
  const q = (pending: boolean) => db.select({ r: s.levelRequests, name: s.students.name }).from(s.levelRequests)
    .innerJoin(s.students, eq(s.students.id, s.levelRequests.studentId))
    .where(pending ? eq(s.levelRequests.status, 'pendiente') : undefined).orderBy(desc(s.levelRequests.createdAt)).limit(30);
  const [pending, latest] = await Promise.all([q(true), q(false)]);
  return (
    <AppPage title="Solicitudes de Nivel 2">
      <Card title="Pendientes">
        {!pending.length && <EmptyState title="Nada para revisar" text="Cuando alguien pida entrar al Nivel 2 aparece acá." />}
        {pending.map(({ r, name }) => (
          <div className="border-b border-brand/10 py-3" key={r.id}>
            <p><b>{name}</b> · {r.kind} · {fmtDate(r.createdAt)}</p>
            <p>{r.detail}</p>
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <CommandForm type="resolverSolicitud" values={{ requestId: r.id, decision: 'aprobada', reason: 'Experiencia acreditada' }} submit="Aprobar" />
              <CommandForm type="resolverSolicitud" values={{ requestId: r.id, decision: 'rechazada', reason: 'Falta acreditar experiencia' }} submit="Rechazar" variant="secondary" />
            </div>
          </div>
        ))}
      </Card>
      <Card title="Últimas resueltas">
        {latest.filter(({ r }) => r.status !== 'pendiente').map(({ r, name }) => <p className="py-1" key={r.id}><Badge tone={r.status === 'aprobada' ? 'green' : 'red'}>{r.status}</Badge> {name} · {r.detail}</p>)}
      </Card>
    </AppPage>
  );
}
