import { and, count, eq, gte, inArray, isNull } from 'drizzle-orm';
import Link from 'next/link';

import { ExpireOnOpen, ResetDemo } from '@/components/client-bits';
import { AppPage, button, Card, Stat } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { ACTIVE, loadCursadas } from '@/domain/cursadas';
import { arDate, money } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Tablero' };

export default async function Tablero() {
  await requireRole('coordinacion');
  const month = arDate(new Date()).slice(0, 7);
  const [cursadas, [waiting], [requests], [proposals], pays] = await Promise.all([
    loadCursadas(db, inArray(s.enrollments.status, ACTIVE.filter((x) => x !== 'certificada'))),
    db.select({ n: count() }).from(s.waitlist).where(eq(s.waitlist.status, 'esperando')),
    db.select({ n: count() }).from(s.levelRequests).where(eq(s.levelRequests.status, 'pendiente')),
    db.select({ n: count() }).from(s.proposals).where(eq(s.proposals.status, 'pendiente')),
    db.select({ amount: s.payments.amount }).from(s.payments).leftJoin(s.paymentVoids, eq(s.paymentVoids.paymentId, s.payments.id)).where(and(gte(s.payments.paidOn, `${month}-01`), isNull(s.paymentVoids.paymentId))),
  ]);
  const studying = cursadas.filter((c) => c.enrollment.status !== 'finalizada').length;
  const overdue = cursadas.reduce((a, c) => a + c.money.overdue, 0);
  return (
    <AppPage title="Tablero" description="La escuela hoy." action={process.env.TOTALUM_ENV === 'dev' ? <ResetDemo /> : undefined}>
      <ExpireOnOpen />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Inscripciones activas" value={String(studying)} />
        <Stat label="Preinscriptas sin pagar" value={String(cursadas.filter((c) => c.enrollment.status === 'preinscripta').length)} />
        <Stat label="En lista de espera" value={String(waiting?.n ?? 0)} />
        <Stat label="Cobrado este mes" value={money(pays.reduce((a, p) => a + p.amount, 0))} />
        <Stat label="Deuda vencida" value={money(overdue)} hint={`${String(cursadas.filter((c) => c.money.overdue > 0).length)} cursadas`} />
        <Stat label="Listas para certificar" value={String(cursadas.filter((c) => c.enrollment.status === 'finalizada' && c.condition.ok).length)} />
        <Stat label="Solicitudes de Nivel 2" value={String(requests?.n ?? 0)} />
        <Stat label="Correcciones por decidir" value={String(proposals?.n ?? 0)} />
      </div>
      <Card title="Accesos">
        <div className="flex flex-wrap gap-2">
          {[['/gestion/comisiones', 'Comisiones'], ['/gestion/solicitudes', 'Solicitudes'], ['/gestion/pagos', 'Cobrar'], ['/gestion/certificados', 'Certificados'], ['/gestion/historial', 'Historial']].map(([href, label]) => <Link key={href} className={button.secondary} href={href!}>{label}</Link>)}
        </div>
      </Card>
    </AppPage>
  );
}
