import { eq } from 'drizzle-orm';

import { Field } from '@/components/bits';
import { AppPage, Badge, button, Card } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { fmtDate, hours } from '@/domain/dates';

export const metadata = { title: 'Verificar certificado' };

export default async function Verificar({ searchParams }: { searchParams: Promise<{ codigo?: string }> }) {
  const code = String((await searchParams).codigo ?? '').trim().toUpperCase().slice(0, 30);
  // solo los campos del certificado: nunca el documento completo ni la ficha del alumno
  const [row] = code ? await db.select({ c: s.certificates, v: s.certificateVoids }).from(s.certificates).leftJoin(s.certificateVoids, eq(s.certificateVoids.certificateId, s.certificates.id)).where(eq(s.certificates.code, code)) : [];
  return (
    <AppPage title="Verificar certificado" description="Escribí el código impreso en el certificado.">
      <Card>
        <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" method="get">
          <Field label="Código" name="codigo" defaultValue={code} placeholder="CTI-EJ26-0001" />
          <button className={button.primary} type="submit">Verificar</button>
        </form>
      </Card>
      {code && !row && <Card title="No encontramos ese código"><p>Revisá que esté igual que en el certificado, con los guiones.</p></Card>}
      {row && (
        <Card title={row.c.code} action={<Badge tone={row.v ? 'red' : 'green'}>{row.v ? 'Certificado anulado' : 'Certificado válido'}</Badge>}>
          <dl className="grid gap-2">
            {([['Alumno', row.c.snapshot.student], ['Taller', row.c.snapshot.workshop], ['Carga horaria', hours(row.c.snapshot.hours * 60)], ['Emitido', fmtDate(row.c.issuedAt)], ...(row.v ? [['Anulado', fmtDate(row.v.voidedAt)]] : [])] as [string, string][]).map(([k, v]) => (
              <div className="flex flex-wrap gap-x-2" key={k}><dt className="text-muted">{k}:</dt><dd className="font-semibold">{v}</dd></div>
            ))}
          </dl>
        </Card>
      )}
    </AppPage>
  );
}
