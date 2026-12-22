import { arDate } from '@/domain/dates';
import { collections, hoursByMonth } from '@/domain/reports';
import { getViewer } from '@/lib/viewer';

const cell = (v: unknown) => {
  const t = String(v);
  return `"${(/^[=+\-@]/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`;
};

export async function GET(request: Request) {
  const viewer = await getViewer();
  if (!viewer) return new Response('Ingresá a tu cuenta', { status: 401 });
  if (viewer.role !== 'administracion' && viewer.role !== 'coordinacion') return new Response('Sin permiso', { status: 403 });
  const q = new URL(request.url).searchParams;
  const today = arDate(new Date());
  const valid = (v: string | null, re: RegExp, fallback: string) => (v && re.test(v) ? v : fallback);
  let name: string;
  let table: unknown[][];
  if (q.get('tipo') === 'horas') {
    const month = valid(q.get('mes'), /^\d{4}-(0[1-9]|1[0-2])$/, today.slice(0, 7));
    const report = await hoursByMonth(month);
    name = `horas-${month}`;
    table = [['Asociado', 'Fecha', 'Taller', 'Comisión', 'Encuentro', 'Horas'], ...report.detail.map((d) => [d.associate, d.date, d.workshop, d.commission, d.number, d.minutes / 60])];
  } else {
    const from = valid(q.get('desde'), /^\d{4}-\d{2}-\d{2}$/, `${today.slice(0, 4)}-01-01`);
    const to = valid(q.get('hasta'), /^\d{4}-\d{2}-\d{2}$/, today);
    const report = await collections(from, to);
    name = `recaudacion-${from}-${to}`;
    table = [['Recibo', 'Fecha', 'Alumno', 'Taller', 'Comisión', 'Medio', 'Cuota', 'Beca', 'Recargo', 'Importe'],
      ...report.rows.map(({ p, student, workshop, commission }) => [p.receipt, p.paidOn, student, workshop, commission, p.method, p.base, p.discount, p.surcharge, p.amount])];
  }
  return new Response(`\uFEFF${table.map((r) => r.map(cell).join(',')).join('\r\n')}`, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"`, 'cache-control': 'no-store' },
  });
}
