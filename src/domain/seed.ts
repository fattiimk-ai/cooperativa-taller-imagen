// Datos de ejemplo (todo sintético), relativos a la fecha en que se cargan. Los usan `scripts/seed.ts` y el botón
// «Reiniciar datos de ejemplo» de la vista previa. Todo entra en una sola transacción.
import { getTableColumns, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';

import * as s from '@/db/schema';
import { arDate, arInstant, DAY, HOUR } from './dates';
import { buildPlan, quote } from './rules';
import type { DB } from './types';

export const DEMO_PASSWORD = 'Claqueta2026!';
export const DEMO_ACCOUNTS = [
  { id: 'demo-coordinacion', email: 'coordinacion@example.com', name: 'Coordinación (ejemplo)', role: 'coordinacion' as const },
  { id: 'demo-administracion', email: 'administracion@example.com', name: 'Administración (ejemplo)', role: 'administracion' as const },
  { id: 'demo-docente', email: 'docente@example.com', name: 'Asociado A', role: 'docente' as const },
  { id: 'demo-alumno', email: 'alumno@example.com', name: 'Alumno 01', role: 'alumno' as const },
  { id: 'demo-alumno2', email: 'alumno2@example.com', name: 'Alumno 39', role: 'alumno' as const },
];

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
const MODULES = ['De la idea al guion', 'Organización y trabajo en equipo', 'Rodaje'];
const img = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=70`;

export function seedStatements(db: DB, now: Date, passwordHash: string): BatchItem<'sqlite'>[] {
  const out: BatchItem<'sqlite'>[] = [];
  const add = <T extends SQLiteTable>(table: T, rows: T['$inferInsert'][]) => {
    const size = Math.floor(95 / Object.keys(getTableColumns(table)).length);
    for (let i = 0; i < rows.length; i += size) out.push(db.insert(table).values(rows.slice(i, i + size)).onConflictDoNothing());
  };
  const iso = (ms: number) => new Date(ms).toISOString();
  const t = now.getTime();
  const today = arDate(now);
  /** El sábado (u otro día) más cercano a `weeks` semanas de hoy. */
  const weekday = (day: number, weeks: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - day + 7) % 7) + weeks * 7);
    return d.toISOString().slice(0, 10);
  };

  out.push(db.insert(s.flags).values({ id: 'reset', value: 1 }).onConflictDoUpdate({ target: s.flags.id, set: { value: 1 } }));
  for (const table of [
    s.events, s.commands, s.revisions, s.proposals, s.reservations, s.screenings, s.certificateVoids, s.certificates, s.grades, s.deliveries,
    s.attendanceAdjustments, s.attendance, s.paymentVoids, s.payments, s.creditNotes, s.scholarships, s.installments, s.enrollments, s.waitlist,
    s.levelRequests, s.encounterTeachers, s.encounters, s.commissionTeachers, s.commissions, s.prices, s.workshops, s.associates, s.students,
  ]) out.push(db.delete(table).where(sql`1 = 1`));

  const born = iso(t - 200 * DAY);
  add(s.users, DEMO_ACCOUNTS.map(({ role: _r, ...u }) => ({ ...u, emailVerified: true, createdAt: new Date(born), updatedAt: new Date(born) })));
  add(s.accounts, DEMO_ACCOUNTS.map((u) => ({ id: `acc-${u.id}`, userId: u.id, accountId: u.id, providerId: 'credential', password: passwordHash, createdAt: new Date(born), updatedAt: new Date(born) })));
  for (const u of DEMO_ACCOUNTS) out.push(db.insert(s.profiles).values({ userId: u.id, role: u.role }).onConflictDoUpdate({ target: s.profiles.userId, set: { role: u.role } }));

  const kinds = ['docente', 'docente', 'docente', 'tecnico', 'tecnico', 'docente', 'administracion', 'administracion'] as const;
  add(s.associates, kinds.map((kind, i) => ({ id: `as-${'ABCDEFGH'[i]!}`, name: `Asociado ${'ABCDEFGH'[i]!}`, kind, userId: i === 0 ? 'demo-docente' : null })));
  add(s.students, Array.from({ length: 45 }, (_, i) => ({
    id: `st-${pad(i + 1)}`, userId: i === 0 ? 'demo-alumno' : i === 38 ? 'demo-alumno2' : null, name: `Alumno ${pad(i + 1)}`,
    doc: `EJ-${pad(i + 1, 6)}`, phone: `11 0000-00${pad(i + 1)}`, email: i === 0 ? 'alumno@example.com' : i === 38 ? 'alumno2@example.com' : `alumno${pad(i + 1)}@example.com`, createdAt: born,
  })));

  const W = {
    n1: { id: 'w-n1', name: 'Filmmaking Nivel 1', level: 1, modality: 'Presencial', scheduleText: 'Sábados de 10:00 a 13:00', meetings: 12, durationMin: 180, modules: MODULES, total: 180000, parts: 3, image: img('photo-1485846234645-a62644f84728'), description: 'Tres meses para pasar de una idea a tu primera escena filmada, en equipo y sin conocimientos previos.' },
    n2: { id: 'w-n2', name: 'Filmmaking Nivel 2', level: 2, modality: 'Presencial', scheduleText: 'Sábados de 14:00 a 17:00', meetings: 12, durationMin: 180, modules: MODULES, total: 210000, parts: 3, image: img('photo-1632187989763-c9c620420b4d'), description: 'Para quienes ya filmaron: un corto propio, con roles de rodaje y producción real.' },
    cam: { id: 'w-cam', name: 'Cámara para filmmaking', level: null, modality: 'Presencial', scheduleText: 'Jueves de 19:00 a 21:30', meetings: 8, durationMin: 150, modules: ['Cámara'], total: 120000, parts: 2, image: img('photo-1576280314550-773c50583407'), description: 'Exposición, lentes, encuadre y movimiento. La cámara en la mano desde el primer jueves.' },
    doc: { id: 'w-doc', name: 'Introducción al cine documental', level: null, modality: 'Virtual', scheduleText: 'Virtual · 8 encuentros en un mes', meetings: 8, durationMin: 120, modules: ['Documental'], total: 70000, parts: 1, image: img('photo-1615310126233-642c6a0df67a'), description: 'Mirar, escuchar y contar lo real: un recorrido en línea por el cine documental.' },
    luz: { id: 'w-luz', name: 'Seminario intensivo de iluminación', level: null, modality: 'Presencial', scheduleText: 'Un sábado de 10:00 a 18:00', meetings: 1, durationMin: 480, modules: ['Iluminación'], total: 45000, parts: 1, image: img('photo-1595406236320-a9aa2a54a00e'), description: 'Un día entero de luces: tres puntos, rebotes y clima para cada escena.' },
  };
  add(s.workshops, Object.values(W).map(({ total: _t, parts: _p, ...w }, i) => ({ ...w, sort: i })));
  add(s.prices, Object.values(W).map((w) => ({ id: `pc-${w.id}`, workshopId: w.id, validFrom: '2026-01-01', total: w.total, installments: w.parts, installmentAmount: w.total / w.parts, createdAt: born })));
  // aumento ya cargado con vigencia futura: no toca lo confirmado
  add(s.prices, [{ id: 'pc-w-n1-futuro', workshopId: 'w-n1', validFrom: arDate(iso(t + 60 * DAY)), total: 216000, installments: 3, installmentAmount: 72000, createdAt: iso(t - DAY) }]);

  type Com = { id: string; w: keyof typeof W; name: string; start: string; time: string; capacity: number; teachers: string[]; closed?: boolean; done: number; cancelled?: number; extra?: boolean };
  const coms: Com[] = [
    { id: 'cm-n1-prim', w: 'n1', name: 'Sábados mañana · primavera', start: weekday(6, -13), time: '10:00', capacity: 16, teachers: ['as-A', 'as-B'], closed: true, done: 12 },
    { id: 'cm-cam-prim', w: 'cam', name: 'Jueves · primavera', start: weekday(4, -10), time: '19:00', capacity: 10, teachers: ['as-C'], closed: true, done: 8 },
    { id: 'cm-n2-curso', w: 'n2', name: 'Sábados tarde · en curso', start: weekday(6, -6), time: '14:00', capacity: 12, teachers: ['as-A', 'as-F'], done: 5, cancelled: 3 },
    { id: 'cm-n1-marzo', w: 'n1', name: 'Sábados mañana · marzo', start: '2027-03-06', time: '10:00', capacity: 16, teachers: ['as-A'], done: 0 },
    { id: 'cm-n1-ultimo', w: 'n1', name: 'Sábados tarde · marzo (grupo reducido)', start: '2027-03-06', time: '14:00', capacity: 3, teachers: ['as-A'], done: 0 },
    { id: 'cm-n1-espera', w: 'n1', name: 'Sábados · abril (con lista de espera)', start: '2027-04-03', time: '10:00', capacity: 3, teachers: ['as-A'], done: 0 },
    { id: 'cm-cam-marzo', w: 'cam', name: 'Jueves · marzo', start: '2027-03-04', time: '19:00', capacity: 10, teachers: ['as-C'], done: 0 },
    { id: 'cm-doc-curso', w: 'doc', name: 'Virtual · en curso', start: weekday(1, -2), time: '19:00', capacity: 20, teachers: ['as-B'], done: 4 },
    { id: 'cm-luz-marzo', w: 'luz', name: 'Intensivo de marzo', start: '2027-03-20', time: '10:00', capacity: 15, teachers: ['as-C', 'as-D'], done: 0 },
  ];
  add(s.commissions, coms.map((c) => ({ id: c.id, workshopId: W[c.w].id, name: c.name, startDate: c.start, startTime: c.time, capacity: c.capacity, rule: { minAttendance: 75, maxJustified: 2, modules: W[c.w].modules }, closedAt: c.closed ? iso(t - 2 * DAY) : null, closedBy: c.closed ? 'demo-coordinacion' : null, createdAt: born })));
  add(s.commissionTeachers, coms.flatMap((c) => c.teachers.map((a) => ({ commissionId: c.id, associateId: a }))));
  const encs: (typeof s.encounters.$inferInsert & { teachers: string[] })[] = [];
  for (const c of coms) {
    const w = W[c.w];
    const start = Date.parse(arInstant(c.start, c.time));
    for (let i = 0; i < w.meetings + (c.cancelled ? 1 : 0); i++) {
      const gap = c.w === 'doc' ? Math.floor(i / 2) * 7 + (i % 2) * 3 : i * 7;
      const cancelled = c.cancelled === i + 1;
      // el encuentro cancelado se repone al final con el mismo módulo
      const slot = c.cancelled && i + 1 > c.cancelled ? i - 1 : i;
      const module = w.modules[Math.floor((Math.min(slot, w.meetings - 1) * w.modules.length) / w.meetings)]!;
      const passed = cancelled || (c.cancelled && i + 1 > c.cancelled ? i <= c.done : i < c.done);
      const at = start + gap * DAY;
      encs.push({ id: `${c.id}-e${String(i + 1)}`, commissionId: c.id, number: i + 1, module: cancelled ? w.modules[0]! : module, startsAt: iso(at), durationMin: w.durationMin, status: cancelled ? 'cancelado' : passed ? 'cerrado' : 'programado', note: cancelled ? 'Corte de luz en la sede' : '', closedAt: passed && !cancelled ? iso(Math.min(t, at + 4 * HOUR)) : null, teachers: c.teachers });
    }
  }
  add(s.encounters, encs.map(({ teachers: _x, ...e }) => e));
  add(s.encounterTeachers, encs.flatMap((e) => e.teachers.map((a) => ({ encounterId: e.id!, associateId: a }))));

  add(s.levelRequests, [
    { id: 'lr-1', studentId: 'st-43', kind: 'cortometraje', detail: 'Dirigí un corto de 8 minutos en 2025.', status: 'aprobada', createdAt: iso(t - 50 * DAY), decidedBy: 'demo-coordinacion', decidedAt: iso(t - 48 * DAY), reason: 'Corto visto y aprobado' },
    { id: 'lr-2', studentId: 'st-44', kind: 'estudios', detail: 'Dos años de Comunicación Audiovisual.', status: 'aprobada', createdAt: iso(t - 50 * DAY), decidedBy: 'demo-coordinacion', decidedAt: iso(t - 48 * DAY) },
    { id: 'lr-3', studentId: 'st-40', kind: 'cortometraje', detail: 'Filmé un corto documental sobre mi barrio.', status: 'pendiente', createdAt: iso(t - DAY) },
    { id: 'lr-4', studentId: 'st-41', kind: 'estudios', detail: 'Curso breve de fotografía.', status: 'rechazada', createdAt: iso(t - 9 * DAY), decidedBy: 'demo-coordinacion', decidedAt: iso(t - 7 * DAY), reason: 'Se sugiere cursar el Nivel 1' },
  ]);

  // ——— inscripciones ———
  type En = { com: string; n: number; status: s.EnrollmentStatus; unico?: boolean; paid: number; grant?: number; ago?: number };
  const ens: En[] = [];
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  for (const n of range(1, 14)) ens.push({ com: 'cm-n1-prim', n, status: n >= 2 && n <= 9 ? 'certificada' : 'finalizada', unico: (n >= 6 && n <= 9), paid: n >= 2 && n <= 9 ? 3 : n === 1 ? 2 : 1, ago: 110 });
  for (const n of range(15, 22)) ens.push({ com: 'cm-cam-prim', n, status: n <= 18 ? 'certificada' : 'finalizada', unico: n >= 17 && n <= 18, paid: n <= 18 ? 2 : 1, ago: 90 });
  for (const n of range(23, 35)) ens.push({ com: 'cm-n1-marzo', n, status: n >= 32 ? 'preinscripta' : 'confirmada', paid: n >= 32 ? 0 : 1, grant: n === 23 ? 25 : undefined, ago: n >= 32 ? 0.4 : 12 });
  for (const n of [36, 37]) ens.push({ com: 'cm-n1-ultimo', n, status: 'confirmada', paid: 1, ago: 8 });
  for (const n of [40, 41]) ens.push({ com: 'cm-n1-espera', n, status: 'confirmada', paid: 1, ago: 8 });
  ens.push({ com: 'cm-n1-espera', n: 38, status: 'preinscripta', paid: 0, ago: 73 / 24 });
  for (const n of [42, 43, 44]) ens.push({ com: 'cm-cam-marzo', n, status: n === 42 ? 'baja' : 'confirmada', paid: 1, ago: 15 });
  for (const n of [19, 20, 21, 36, 45]) ens.push({ com: 'cm-doc-curso', n, status: 'cursando', unico: true, paid: 1, ago: 20 });
  for (const n of [15, 16]) ens.push({ com: 'cm-luz-marzo', n, status: 'confirmada', unico: true, paid: 1, ago: 3 });
  const level2: En[] = [2, 3, 4, 5, 6, 7, 8, 9, 43, 44].map((n) => ({ com: 'cm-n2-curso', n, status: 'cursando', paid: 1, grant: n === 7 ? 25 : n === 8 ? 50 : undefined, ago: 50 }));

  type Pay = typeof s.payments.$inferInsert & { optional: boolean };
  const pays: Pay[] = [];
  const insts: (typeof s.installments.$inferInsert)[] = [];
  const eid = (e: En) => `en-${e.com}-${pad(e.n)}`;
  const enrollRows = (list: En[]) => list.map((e) => {
    const c = coms.find((x) => x.id === e.com)!;
    const w = W[c.w];
    const created = t - (e.ago ?? 30) * DAY;
    const unico = !!e.unico || w.parts === 1;
    const plan = buildPlan({ total: w.total, installments: w.parts, installmentAmount: w.total / w.parts }, unico ? 'unico' : 'cuotas', c.start, arDate(iso(created)));
    const gone = e.status === 'baja';
    for (const p of plan) {
      const id = `${eid(e)}-c${String(p.number)}`;
      const paid = p.number <= e.paid;
      insts.push({ ...p, id, enrollmentId: eid(e), annulledAt: gone && !paid ? iso(created + DAY) : null, annulReason: gone && !paid ? 'Baja' : null });
      // un pago por cuota pagada; la segunda cuota de la comisión en curso es opcional para completar 70 recibos
      const optional = e.com === 'cm-n2-curso' && p.number === 2;
      if (paid || optional || (e.com === 'cm-n1-prim' && e.n >= 10 && p.number === 2)) {
        const on = arDate(iso(Math.min(t - DAY, Math.max(created + 2 * HOUR, Date.parse(`${p.dueDate}T12:00:00-03:00`) - 3 * DAY))));
        const q = quote(p.amount, e.grant ?? 0, p.dueDate, on);
        pays.push({ id: `pg-${id}`, receipt: 0, enrollmentId: eid(e), installmentId: id, studentId: `st-${pad(e.n)}`, base: q.base, discount: q.discount, surcharge: q.surcharge, amount: q.total, method: pays.length % 3 ? 'transferencia' : 'efectivo', paidOn: on, createdAt: iso(Date.parse(`${on}T15:00:00Z`)), createdBy: 'demo-administracion', optional: !paid });
      }
    }
    return {
      id: eid(e), commissionId: e.com, studentId: `st-${pad(e.n)}`, status: e.status, plan: unico ? ('unico' as const) : ('cuotas' as const), listPrice: plan.reduce((a, p) => a + p.amount, 0),
      deadline: e.status === 'preinscripta' ? iso(created + 72 * HOUR) : null, createdAt: iso(created), endedAt: gone ? iso(created + DAY) : null,
    };
  });
  add(s.enrollments, enrollRows(ens));

  // ——— entregas (antes del Nivel 2: la base exige el Nivel 1 aprobado) ———
  const delivered: [string, number, 'aprobado' | 'rehacer' | 'desaprobado' | null][] = [
    ...range(1, 10).map((n): [string, number, 'aprobado'] => ['cm-n1-prim', n, 'aprobado']),
    ['cm-n1-prim', 11, 'rehacer'], ['cm-n1-prim', 13, 'desaprobado'], ['cm-n1-prim', 14, 'aprobado'],
    ...range(15, 18).map((n): [string, number, 'aprobado'] => ['cm-cam-prim', n, 'aprobado']),
    ['cm-cam-prim', 19, null], ['cm-cam-prim', 20, 'aprobado'],
  ];
  add(s.deliveries, delivered.map(([c, n]) => ({ id: `en-${c}-${pad(n)}-t1`, enrollmentId: `en-${c}-${pad(n)}`, attempt: 1, link: `https://example.com/cortos/alumno-${pad(n)}`, deliveredAt: iso(t - 9 * DAY) })));
  add(s.grades, delivered.flatMap(([c, n, r]) => (r ? [{ deliveryId: `en-${c}-${pad(n)}-t1`, result: r, comment: r === 'rehacer' ? 'Revisar el sonido de la segunda escena.' : '', redoUntil: r === 'rehacer' ? iso(t + 10 * DAY) : null, gradedBy: 'demo-docente', gradedAt: iso(t - 5 * DAY) }] : [])));
  add(s.enrollments, enrollRows(level2));
  add(s.installments, insts);

  // ——— 70 pagos con recibo correlativo ———
  const must = pays.filter((p) => !p.optional);
  const chosen = [...must, ...pays.filter((p) => p.optional).slice(0, Math.max(0, 70 - must.length))]
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.id!.localeCompare(b.id!)).map(({ optional: _o, ...p }, i) => ({ ...p, receipt: i + 1 }));
  add(s.payments, chosen);
  const wrong = chosen.filter((p) => p.installmentId.startsWith('en-cm-n2-curso') && p.installmentId.endsWith('-c2')).at(-1) ?? chosen.at(-1)!;
  add(s.paymentVoids, [{ paymentId: wrong.id!, reason: 'Transferencia cargada dos veces', voidedBy: 'demo-administracion', voidedAt: iso(t - DAY) }]);
  add(s.scholarships, [...ens, ...level2].filter((e) => e.grant).map((e) => ({ enrollmentId: eid(e), commissionId: e.com, percent: e.grant!, reason: 'Situación económica (ejemplo)', grantedBy: 'demo-coordinacion', grantedAt: iso(t - 10 * DAY) })));
  const dropped = chosen.find((p) => p.studentId === 'st-42')!;
  add(s.creditNotes, [{ id: 'nc-1', studentId: 'st-42', enrollmentId: 'en-cm-cam-marzo-42', amount: Math.round(dropped.amount / 2), createdAt: iso(t - 14 * DAY) }]);
  add(s.waitlist, [{ id: 'wl-demo-39', commissionId: 'cm-n1-espera', studentId: 'st-39', plan: 'cuotas', createdAt: iso(t - 2 * DAY) }]);

  // ——— asistencia ———
  const marks: (typeof s.attendance.$inferInsert)[] = [];
  for (const e of [...ens, ...level2]) {
    if (!['cursando', 'finalizada', 'certificada'].includes(e.status)) continue;
    encs.filter((x) => x.commissionId === e.com && x.status === 'cerrado').forEach((x, i) => {
      const absent = e.n === 1 ? i === 2 || i === 7 : e.n === 10 ? i % 2 === 1 : e.n === 12 ? i < 2 : (i + e.n) % 11 === 0;
      const excused = !absent && (i + e.n) % 13 === 0;
      marks.push({ encounterId: x.id!, enrollmentId: eid(e), value: absent ? 'ausente' : excused ? 'justificado' : 'presente' });
    });
  }
  add(s.attendance, marks);

  // ——— 12 certificados ———
  const certified = ens.filter((e) => e.status === 'certificada');
  add(s.certificates, certified.map((e, i) => {
    const c = coms.find((x) => x.id === e.com)!;
    const closed = encs.filter((x) => x.commissionId === c.id && x.status === 'cerrado');
    const mine = marks.filter((m) => m.enrollmentId === eid(e) && m.value !== 'ausente').length;
    return {
      id: `ct-${pad(i + 1)}`, code: `CTI-EJ26-${pad(i + 1, 4)}`, enrollmentId: eid(e), issuedAt: iso(t - DAY), issuedBy: 'demo-administracion',
      snapshot: { student: `Alumno ${pad(e.n)}`, doc: `EJ-${pad(e.n, 6)}`, workshop: W[c.w].name, commission: c.name, hours: (closed.length * W[c.w].durationMin) / 60, modules: W[c.w].modules, attendance: Math.round((mine / closed.length) * 1000) / 10, from: closed[0]!.startsAt!, to: closed.at(-1)!.startsAt!, rule: { minAttendance: 75, maxJustified: 2, modules: W[c.w].modules } },
    };
  }));

  // ——— cineclub de verano ———
  const films = ['Ciclo óperas primas', 'Cortos de la cooperativa', 'Documental argentino', 'Noche de montaje', 'El plano secuencia', 'Cine y ciudad', 'Comedias de verano', 'Cierre de temporada'];
  add(s.screenings, films.map((title, i) => ({ id: `fn-${String(i + 1)}`, season: 'Verano 2027', startsAt: iso(Date.parse(arInstant('2027-01-08', '19:00')) + i * 7 * DAY), title, capacity: 30 })));
  add(s.reservations, [1, 23, 24, 25, 26, 27].map((n) => ({ id: `rv-demo-${pad(n)}`, screeningId: 'fn-1', studentId: `st-${pad(n)}`, createdAt: iso(t - DAY) })));

  // ——— antecedentes: 5 comandos aplicados + 1 rechazado (no se vuelven a ejecutar) ———
  const subject = 'en-cm-n1-prim-01';
  const history = [
    ['inscribir', 'demo-alumno', 'Sin inscripción', 'Preinscripta', 'Lugar reservado por 72 horas'],
    ['pago', 'demo-administracion', 'preinscripta', 'confirmada', 'Pago de la cuota 1'],
    ['pago', 'demo-administracion', 'confirmada', 'confirmada', 'Pago de la cuota 2'],
    ['entregar', 'demo-alumno', 'sin entregar', 'entregado', 'Entrega 1'],
    ['corregir', 'demo-docente', 'entregado', 'aprobado', 'Trabajo final calificado'],
  ];
  add(s.commands, history.map(([type, actor], i) => ({ id: `seed-cmd-${String(i + 1)}`, type: type!, entity: 'inscripción', entityId: subject, actor: actor!, at: iso(t - (100 - i * 20) * DAY), expectedRevision: i, hash: `ejemplo-${String(i + 1)}`, data: JSON.stringify({ enrollmentId: subject }), status: 'aplicado' as const, result: JSON.stringify({ ok: true, message: 'Aplicado' }) })));
  add(s.commands, [{ id: 'seed-cmd-6', type: 'emitirCertificado', entity: 'inscripción', entityId: subject, actor: 'demo-administracion', at: iso(t - DAY), expectedRevision: 5, hash: 'ejemplo-6', data: JSON.stringify({ enrollmentId: subject }), status: 'rechazado', result: JSON.stringify({ ok: false, code: 'NO_CUMPLE', message: 'No se puede certificar: Hay cuotas sin saldar.' }) }]);
  add(s.events, history.map(([, , prev, next, effect], i) => ({ id: `ev-seed-${String(i + 1)}`, commandId: `seed-cmd-${String(i + 1)}`, entityId: subject, revision: i + 1, prevState: prev!, newState: next!, effect: effect!, at: iso(t - (100 - i * 20) * DAY) })));
  add(s.revisions, [{ entityId: subject, revision: 5 }]);
  add(s.proposals, [
    { id: 'pr-demo-1', entityId: 'cm-n1-prim-e2', enrollmentId: 'en-cm-n1-prim-10', baseRevision: 0, value: 'justificado', reason: 'Presentó certificado médico después del cierre.', createdBy: 'demo-docente', createdAt: iso(t - DAY) },
    { id: 'pr-demo-2', entityId: 'cm-n1-prim-e4', enrollmentId: 'en-cm-n1-prim-12', baseRevision: 0, value: 'presente', reason: 'Dice que llegó sobre el final.', createdBy: 'demo-docente', createdAt: iso(t - 4 * DAY), status: 'rechazada', decidedBy: 'demo-coordinacion', decidedAt: iso(t - 3 * DAY), decisionReason: 'No hay registro de ingreso.' },
  ]);

  out.push(db.update(s.flags).set({ value: 0 }).where(sql`id = 'reset'`));
  return out;
}
