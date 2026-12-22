import { desc, eq, lt } from 'drizzle-orm';
import Link from 'next/link';

import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, EmptyState } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { loadCursadas } from '@/domain/cursadas';
import { fmtDate } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Certificados' };

export default async function Certificados({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  await requireRole('administracion', 'coordinacion');
  const before = String((await searchParams).antes ?? '').slice(0, 30);
  const [finished, issued] = await Promise.all([
    loadCursadas(db, eq(s.enrollments.status, 'finalizada')),
    db.select({ c: s.certificates, v: s.certificateVoids.certificateId }).from(s.certificates).leftJoin(s.certificateVoids, eq(s.certificateVoids.certificateId, s.certificates.id))
      .where(before ? lt(s.certificates.code, before) : undefined).orderBy(desc(s.certificates.code)).limit(25),
  ]);
  return (
    <AppPage title="Certificados">
      <Card title="Cursadas finalizadas">
        {!finished.length && <EmptyState title="No hay cursadas por certificar" text="Aparecen cuando coordinación cierra una cursada." />}
        {finished.map((c) => (
          <div className="border-b border-brand/10 py-3" key={c.enrollment.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link className="underline" href={`/gestion/inscripciones/${c.enrollment.id}`}>{c.student.name} · {c.workshop.name}</Link>
              <Badge tone={c.condition.ok ? 'green' : 'amber'}>{c.condition.ok ? 'En condición' : 'Le falta'}</Badge>
            </div>
            {c.condition.ok
              ? <CommandForm type="emitirCertificado" values={{ enrollmentId: c.enrollment.id }} submit="Emitir certificado" className="mt-2 flex flex-col items-start gap-2" />
              : <p className="text-sm text-muted">{c.condition.missing.join(' · ')}</p>}
          </div>
        ))}
      </Card>
      <Card title="Emitidos">
        {issued.map(({ c, v }) => (
          <Link className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-brand/10 py-2 hover:bg-brand/5" key={c.id} href={`/gestion/inscripciones/${c.enrollmentId}`}>
            <span><b>{c.code}</b> · {c.snapshot.student}<span className="block text-sm text-muted">{c.snapshot.workshop} · {fmtDate(c.issuedAt)}</span></span>
            <Badge tone={v ? 'red' : 'green'}>{v ? 'Anulado' : 'Vigente'}</Badge>
          </Link>
        ))}
        {issued.length === 25 && <Link className={`${button.secondary} mt-3 inline-block`} href={`/gestion/certificados?antes=${issued.at(-1)!.c.code}`}>Ver anteriores</Link>}
      </Card>
    </AppPage>
  );
}
