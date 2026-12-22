import { eq } from 'drizzle-orm';
import { notFound } from 'next/navigation';

import { PrintButton, Share } from '@/components/client-bits';
import { AppPage } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDate, hours } from '@/domain/dates';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Certificado' };

export default async function Certificado({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole('alumno', 'administracion', 'coordinacion');
  const { id } = await params;
  const [row] = await db.select({ c: s.certificates, v: s.certificateVoids, owner: s.students.userId }).from(s.certificates)
    .innerJoin(s.enrollments, eq(s.enrollments.id, s.certificates.enrollmentId))
    .innerJoin(s.students, eq(s.students.id, s.enrollments.studentId))
    .leftJoin(s.certificateVoids, eq(s.certificateVoids.certificateId, s.certificates.id))
    .where(eq(s.certificates.id, id));
  if (!row || (viewer.role === 'alumno' && row.owner !== viewer.userId)) notFound();
  const { snapshot: d, code, issuedAt } = row.c;
  return (
    <AppPage title="Certificado" action={<PrintButton />}>
      <article className="border-4 border-double border-brand bg-white px-5 py-10 text-center sm:px-12">
        {row.v && <p className="mb-6 border-4 border-rec p-2 font-display text-3xl text-rec-ink">Anulado · {row.v.reason}</p>}
        <p className="font-display text-3xl">Cooperativa Taller Imagen</p>
        <p className="text-muted">Escuela de cine · cooperativa de trabajo desde 2014</p>
        <p className="mt-8">Certifica que</p>
        <p className="mt-2 break-words font-display text-4xl">{d.student}</p>
        <p className="text-muted">Documento {d.doc}</p>
        <p className="mt-6">completó el taller</p>
        <p className="mt-2 font-display text-3xl">{d.workshop}</p>
        <p className="mt-4">{d.commission} · del {fmtDate(d.from)} al {fmtDate(d.to)} · carga horaria {hours(d.hours * 60)} · asistencia {d.attendance} %</p>
        <p className="mt-4">Módulos realizados: {d.modules.join(' · ')}</p>
        <p className="mt-8">Emitido el {fmtDate(issuedAt)}</p>
        <p className="mx-auto mt-4 inline-block border-2 border-brand px-5 py-3 font-mono text-xl font-bold tracking-widest">{code}</p>
        <p className="mt-2 text-sm text-muted">Verificalo en la sección «Verificar certificado» de la escuela.</p>
      </article>
      <Share text={`Mi certificado de «${d.workshop}» en Cooperativa Taller Imagen. Código de verificación: ${code}.`} />
    </AppPage>
  );
}
