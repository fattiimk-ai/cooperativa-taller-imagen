import { desc, eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { Field, Installments, pct, Select, StatusBadge } from '@/components/bits';
import { Share } from '@/components/client-bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, input } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { revisionOf } from '@/domain/commands';
import { ACTIVE, loadCursadas } from '@/domain/cursadas';
import { arDate, fmtDate, fmtDateTime, money } from '@/domain/dates';
import type { DB } from '@/domain/types';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Ficha de cursada' };

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole('administracion', 'coordinacion');
  const coord = viewer.role === 'coordinacion';
  const { id } = await params;
  const [c] = await loadCursadas(db, eq(s.enrollments.id, id));
  if (!c) notFound();
  const [revision, history] = await Promise.all([
    revisionOf({ db: db as unknown as DB }, id),
    db.select().from(s.events).where(eq(s.events.entityId, id)).orderBy(desc(s.events.revision)).limit(20),
  ]);
  const e = c.enrollment;
  const active = ACTIVE.includes(e.status);
  const values = { enrollmentId: id };
  return (
    <AppPage title={c.student.name} description={`${c.workshop.name} · ${c.commission.name}`} action={<StatusBadge status={e.status} />}>
      <Card>
        <p>Documento {c.student.doc} · {c.student.phone} · {c.student.email}</p>
        <p>Plan: {e.plan === 'unico' ? 'pago único' : 'cuotas'} · Precio congelado {money(e.listPrice)}{c.grant && ` · Beca ${String(c.grant.percent)} % (${c.grant.reason})`}</p>
        <p>Asistencia {pct(c.attendance.percent)} · Trabajo {c.work.state} · Debe <b>{money(c.money.debt)}</b></p>
        {e.status === 'preinscripta' && e.deadline && <p className="font-semibold">Vence si no paga antes del {fmtDateTime(e.deadline)}.</p>}
        <Share text={`Hola ${c.student.name}. ${c.money.debt > 0 ? `Tenés un saldo de ${money(c.money.debt)} en ${c.workshop.name}.` : `Tu cursada de ${c.workshop.name} está al día.`} Cooperativa Taller Imagen.`} />
      </Card>
      <Card title="Cuotas">
        <Installments c={c} action={(l) => (active && !l.payment && l.state !== 'Anulada' ? (
          <details>
            <summary className="cursor-pointer py-2 font-semibold underline">Registrar pago de {money(l.total)}</summary>
            <CommandForm type="pago" revision={revision} values={{ ...values, installmentId: l.id }} submit="Registrar pago" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <Select label="Medio" name="method" options={[['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['nota_credito', 'Nota de crédito']]} />
              <Field label="Fecha del pago" name="paidOn" type="date" defaultValue={arDate(new Date())} />
            </CommandForm>
          </details>
        ) : null)} />
      </Card>
      <Card title="Recibos">
        {!c.payments.length && <p className="text-muted">Todavía no hay pagos.</p>}
        {c.payments.map((p) => (
          <div className="border-b border-brand/10 py-2" key={p.id}>
            <Link className="underline" href={`/recibos/${p.id}`}>Recibo {String(p.receipt).padStart(4, '0')}</Link> · {money(p.amount)} · {fmtDate(p.paidOn)} {p.voided ? <><Badge tone="red">Anulado</Badge> {p.voidReason}</> : (
              <details>
                <summary className="cursor-pointer py-2 text-sm underline">Anular pago</summary>
                <CommandForm type="anularPago" revision={revision} values={{ ...values, paymentId: p.id }} submit="Anular pago" variant="secondary"><Field label="Motivo" name="reason" /></CommandForm>
              </details>
            )}
          </div>
        ))}
      </Card>
      <Card title="Certificado">
        {c.certificates.map((x) => (
          <div className="mb-3" key={x.id}>
            <Link className="underline" href={`/certificados/${x.id}`}>{x.code}</Link> {x.voided ? <><Badge tone="red">Anulado</Badge> {x.voidReason}</> : (
              <details>
                <summary className="cursor-pointer py-2 text-sm underline">Anular certificado</summary>
                <CommandForm type="anularCertificado" revision={revision} values={{ ...values, certificateId: x.id }} submit="Anular certificado" variant="secondary"><Field label="Motivo" name="reason" /></CommandForm>
              </details>
            )}
          </div>
        ))}
        {!c.certificate && (c.condition.ok
          ? <CommandForm type="emitirCertificado" revision={revision} values={values} submit="Emitir certificado" />
          : <><p className="font-semibold">Todavía no está en condición:</p><ul className="list-disc pl-5">{c.condition.missing.map((m) => <li key={m}>{m}</li>)}</ul></>)}
      </Card>
      {coord && active && (
        <Card title="Coordinación">
          <div className="grid gap-6 md:grid-cols-2">
            {!c.grant && (
              <CommandForm type="beca" revision={revision} values={values} submit="Asignar beca" variant="secondary">
                <Select label="Beca" name="percent" options={[['25', '25 %'], ['50', '50 %']]} />
                <Field label="Motivo de la beca" name="reason" />
              </CommandForm>
            )}
            <CommandForm type="baja" revision={revision} values={values} submit="Registrar" variant="secondary">
              <Select label="Dar de baja" name="mode" options={[['baja', 'Baja pedida por el alumno'], ['cancelada', 'Cancelada por la escuela']]} />
              <Field label="Motivo de la baja" name="reason"><input className={input} name="reason" required /></Field>
            </CommandForm>
          </div>
        </Card>
      )}
      <Card title="Historial">
        {!history.length && <p className="text-muted">Sin movimientos registrados.</p>}
        {history.map((h) => <p className="border-b border-brand/10 py-1 text-sm" key={h.id}>{fmtDateTime(h.at)} · {h.effect} · {h.prevState} → {h.newState}{h.reason && ` · ${h.reason}`}</p>)}
      </Card>
      {coord && <Link className={button.secondary} href={`/gestion/comisiones/${c.commission.id}`}>Volver a la comisión</Link>}
    </AppPage>
  );
}
