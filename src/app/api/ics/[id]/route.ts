// Calendario de una comisión en .ics (oferta pública: solo fechas y nombre del taller).
import { asc, eq } from 'drizzle-orm';

import { db } from '@/db';
import * as s from '@/db/schema';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = await db.select({ e: s.encounters, w: s.workshops.name, c: s.commissions.name }).from(s.encounters)
    .innerJoin(s.commissions, eq(s.commissions.id, s.encounters.commissionId))
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId))
    .where(eq(s.encounters.commissionId, id)).orderBy(asc(s.encounters.startsAt)).limit(100);
  if (!rows.length) return new Response('No encontrado', { status: 404 });
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const esc = (t: string) => t.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const events = rows.flatMap(({ e, w, c }) => [
    'BEGIN:VEVENT', `UID:${e.id}@taller-imagen`, `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(new Date(e.startsAt))}`, `DTEND:${stamp(new Date(new Date(e.startsAt).getTime() + e.durationMin * 60000))}`,
    `SUMMARY:${esc(`${w} · encuentro ${String(e.number)}`)}`, `DESCRIPTION:${esc(`${c} · ${e.module}`)}`,
    `STATUS:${e.status === 'cancelado' ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT',
  ]);
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cooperativa Taller Imagen//ES', ...events, 'END:VCALENDAR'].join('\r\n');
  return new Response(body, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="encuentros.ics"' } });
}
