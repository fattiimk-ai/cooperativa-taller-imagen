import { eq } from 'drizzle-orm';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { Field, Select } from '@/components/bits';
import { CommandForm } from '@/components/command-form';
import { AppPage, Badge, button, Card, input, Slate } from '@/components/ui';
import { db } from '@/db';
import * as s from '@/db/schema';
import { ACTIVE, loadCursadas } from '@/domain/cursadas';
import { revisionOf } from '@/domain/commands';
import { fmtDate } from '@/domain/dates';
import { assertTeaches } from '@/domain/ops';
import type { DB } from '@/domain/types';
import { requireRole, toCtx } from '@/lib/viewer';

export const metadata = { title: 'Asistencia' };
const MARKS: [s.Mark, string][] = [['presente', 'Presente'], ['ausente', 'Ausente'], ['justificado', 'Justificado']];

export default async function Encuentro({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireRole('docente', 'coordinacion');
  const { id } = await params;
  const [row] = await db.select({ e: s.encounters, c: s.commissions, w: s.workshops.name }).from(s.encounters)
    .innerJoin(s.commissions, eq(s.commissions.id, s.encounters.commissionId))
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
    .where(eq(s.encounters.id, id));
  if (!row) notFound();
  if (!(await assertTeaches(toCtx(viewer), row.c.id).then(() => true, () => false))) redirect('/docente');
  const { e, c } = row;
  const [all, revision] = await Promise.all([loadCursadas(db, eq(s.enrollments.commissionId, c.id)), revisionOf({ db: db as unknown as DB }, id)]);
  const list = all.filter((x) => ACTIVE.includes(x.enrollment.status) && x.enrollment.status !== 'preinscripta');
  return (
    <AppPage title="Asistencia" description={`${row.w} · ${c.name}`} action={<Link className={button.secondary} href={`/docente/comisiones/${c.id}`}>Volver</Link>}>
      <Slate scene={String(e.number)} take="1" date={fmtDate(e.startsAt)}>
        <p className="font-semibold">{e.module}</p>
        <Badge tone={e.status === 'cerrado' ? 'green' : e.status === 'cancelado' ? 'red' : 'blue'}>{e.status}</Badge>
      </Slate>
      {!list.length && <Card><p>No hay alumnos confirmados en esta comisión.</p></Card>}
      {e.status === 'programado' && list.length > 0 && (
        <Card title="Tomar asistencia">
          <CommandForm type="asistencia" revision={revision} values={{ encounterId: id }} submit={null}>
            <ul className="divide-y divide-brand/10">
              {list.map((x) => (
                <li className="py-3" key={x.enrollment.id}>
                  <fieldset>
                    <legend className="font-semibold">{x.student.name}</legend>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {MARKS.map(([value, label]) => (
                        <label key={value} className="flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-brand/30 px-1 text-center text-sm font-semibold has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2">
                          <input className="sr-only" type="radio" name={`m:${x.enrollment.id}`} value={value} defaultChecked={(x.marks.get(id) ?? 'presente') === value} />
                          {label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">Al cerrar, el encuentro suma horas a quien lo dictó y ya no se edita.</p>
            <div className="flex flex-wrap gap-2">
              <button className={button.secondary} type="submit" name="close" value="no">Guardar sin cerrar</button>
              <button className={button.primary} type="submit" name="close" value="si">Cerrar encuentro</button>
            </div>
          </CommandForm>
        </Card>
      )}
      {e.status === 'cerrado' && (
        <Card title="Encuentro cerrado · las correcciones se proponen">
          <ul className="divide-y divide-brand/10">
            {list.map((x) => (
              <li className="py-3" key={x.enrollment.id}>
                <p className="flex justify-between gap-2"><b>{x.student.name}</b><span>{x.marks.get(id) ?? 'sin marca'}</span></p>
                <details>
                  <summary className="cursor-pointer py-2 text-sm underline">Proponer corrección</summary>
                  <CommandForm type="proponerAjuste" values={{ encounterId: id, enrollmentId: x.enrollment.id }} submit="Enviar propuesta" variant="secondary" className="grid gap-3 sm:grid-cols-[14rem_1fr_auto] sm:items-end">
                    <Select label="Debería ser" name="value" options={MARKS} />
                    <Field label="Motivo" name="reason"><input className={input} name="reason" required maxLength={500} /></Field>
                  </CommandForm>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </AppPage>
  );
}
