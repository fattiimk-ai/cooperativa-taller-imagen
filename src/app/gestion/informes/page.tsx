import { Field } from '@/components/bits';
import { AppPage, button, Card, EmptyState, Stat } from '@/components/ui';
import { arDate, fmtDate, hours, money } from '@/domain/dates';
import { collections, hoursByMonth } from '@/domain/reports';
import { requireRole } from '@/lib/viewer';

export const metadata = { title: 'Informes' };

export default async function Informes({ searchParams }: { searchParams: Promise<{ desde?: string; hasta?: string; mes?: string }> }) {
  await requireRole('administracion', 'coordinacion');
  const q = await searchParams;
  const today = arDate(new Date());
  const date = (v: string | undefined, f: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : f);
  const from = date(q.desde, `${today.slice(0, 4)}-01-01`);
  const to = date(q.hasta, today);
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q.mes ?? '') ? q.mes! : today.slice(0, 7);
  const [money_, work] = await Promise.all([collections(from, to), hoursByMonth(month)]);
  return (
    <AppPage title="Informes">
      <Card title="Recaudación">
        <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" method="get">
          <Field label="Desde" name="desde" type="date" defaultValue={from} />
          <Field label="Hasta" name="hasta" type="date" defaultValue={to} />
          <input type="hidden" name="mes" value={month} />
          <button className={button.primary} type="submit">Ver</button>
        </form>
        <div className="my-4 grid grid-cols-2 gap-3">
          <Stat label="Cobrado" value={money(money_.total)} hint={`${String(money_.rows.length)} pagos`} />
          <Stat label="Anulados (no suman)" value={String(money_.voided.length)} />
        </div>
        <a className={button.secondary} href={`/api/informes/csv?tipo=recaudacion&desde=${from}&hasta=${to}`}>Descargar CSV</a>
        {!money_.rows.length && <EmptyState title="Sin pagos en el período" text="Probá con otras fechas." />}
        <ul className="mt-3 max-h-96 overflow-y-auto">
          {money_.rows.map(({ p, student, workshop }) => (
            <li className="flex justify-between gap-2 border-b border-brand/10 py-1 text-sm" key={p.id}><span>{String(p.receipt).padStart(4, '0')} · {fmtDate(p.paidOn)} · {student} · {workshop}</span><b className="tabular-nums">{money(p.amount)}</b></li>
          ))}
        </ul>
      </Card>
      <Card title="Horas por asociado">
        <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" method="get">
          <Field label="Mes" name="mes" type="month" defaultValue={month} />
          <input type="hidden" name="desde" value={from} />
          <input type="hidden" name="hasta" value={to} />
          <button className={button.primary} type="submit">Ver</button>
        </form>
        <p className="my-3">{work.encounters} encuentros cerrados · {hours(work.minutes)}</p>
        {!work.encounters && <EmptyState title="Sin encuentros cerrados este mes" text="Las horas aparecen al cerrar cada encuentro." />}
        {work.totals.filter((t) => t.minutes > 0).map((t) => <p className="flex justify-between border-b border-brand/10 py-1" key={t.id}><span>{t.name}</span><b>{hours(t.minutes)}</b></p>)}
        <a className={`${button.secondary} mt-3 inline-block`} href={`/api/informes/csv?tipo=horas&mes=${month}`}>Descargar CSV</a>
      </Card>
    </AppPage>
  );
}
