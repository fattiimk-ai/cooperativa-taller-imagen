// Pruebas de dominio y casos adversos. `npx tsx --test tests/dominio.test.ts` (reloj fijo, datos sintéticos aislados).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { and, eq, sql } from 'drizzle-orm';

import * as s from '@/db/schema';
import { runCommand } from '@/domain/commands';
import { loadCursadas } from '@/domain/cursadas';
import { arDate } from '@/domain/dates';
import { execute, expireStale, priceFor } from '@/domain/ops';
import { attendanceOf, buildPlan, quote } from '@/domain/rules';
import { seedStatements } from '@/domain/seed';
import type { Ctx, DB, Role } from '@/domain/types';
import { memoryDb } from './memoria';

const T0 = new Date('2026-12-22T15:00:00Z');
let n = 0;
const cid = () => `prueba-${String(++n).padStart(6, '0')}`;

async function setup() {
  const mem = memoryDb();
  await mem.db.batch(seedStatements(mem.db, T0, 'x') as Parameters<DB['batch']>[0]);
  const ctx = (role: Role, userId = `demo-${role}`, now = T0): Ctx => ({ db: mem.db, now, role, userId, associateId: role === 'docente' ? 'as-A' : null });
  return { ...mem, ctx };
}
const person = (k: number) => ({ name: `Prueba ${String(k)}`, doc: `PR-00000${String(k)}`, phone: '11 0000 0000', email: `p${String(k)}@example.com` });
const get = async (db: DB, id: string, now = T0) => (await loadCursadas(db, eq(s.enrollments.id, id), now))[0]!;
const total = async (db: DB, table: string) => ((await db.values(sql.raw(`select count(*) from ${table}`))) as number[][])[0]![0]!;

test('recargo desde el día 11, beca antes del recargo, pago único con 10 %', () => {
  assert.equal(quote(60000, 0, '2027-03-10', '2027-03-10').total, 60000);
  assert.equal(quote(60000, 0, '2027-03-10', '2027-03-11').total, 64800);
  assert.deepEqual(quote(60000, 25, '2027-03-10', '2027-03-11'), { base: 60000, discount: 15000, surcharge: 3600, total: 48600 });
  const price = { total: 180000, installments: 3, installmentAmount: 60000 };
  assert.equal(buildPlan(price, 'unico', '2027-03-06', '2026-12-22')[0]!.amount, 162000);
  assert.deepEqual(buildPlan(price, 'cuotas', '2027-03-06', '2026-12-22').map((c) => c.dueDate), ['2027-03-10', '2027-04-10', '2027-05-10']);
});

test('justificados: cuentan hasta 2; 8 de 10 es 80 %; módulo cancelado no cumple; sin datos no es 0 %', () => {
  const rule = { minAttendance: 75, maxJustified: 2, modules: ['A', 'B'] };
  const enc = (i: number, module = 'A', status: 'cerrado' | 'cancelado' = 'cerrado') => ({ id: String(i), module, status, startsAt: `2026-01-${String(i + 10)}` });
  const list = Array.from({ length: 10 }, (_, i) => enc(i));
  const marks = new Map(list.map((e, i) => [e.id, i < 8 ? ('presente' as const) : ('ausente' as const)]));
  assert.equal(attendanceOf(list, marks, rule).percent, 80);
  const just = new Map(list.map((e, i) => [e.id, i < 5 ? ('presente' as const) : ('justificado' as const)]));
  assert.equal(attendanceOf(list, just, rule).percent, 70);
  const cancelled = attendanceOf([enc(0), enc(1, 'B', 'cancelado')], new Map([['0', 'presente'], ['1', 'presente']]), rule);
  assert.deepEqual(cancelled.modulesMissing, ['B']);
  assert.equal(attendanceOf([], new Map(), rule).percent, null);
});

test('caso del encargo: espera, vencimiento a las 72 h, pago, certificado y precio futuro', async () => {
  const { db, ctx } = await setup();
  const a = await execute(ctx('alumno', 'u-a'), 'inscribir', cid(), undefined, { commissionId: 'cm-n1-ultimo', plan: 'cuotas', ...person(1) });
  assert.ok(a.ok, a.message);
  const b = await execute(ctx('alumno', 'u-b'), 'inscribir', cid(), undefined, { commissionId: 'cm-n1-ultimo', plan: 'cuotas', ...person(2) });
  assert.equal(b.code, 'SIN_CUPO');
  assert.ok((await execute(ctx('alumno', 'u-b'), 'espera', cid(), undefined, { commissionId: 'cm-n1-ultimo', plan: 'cuotas', ...person(2) })).ok);
  const later = new Date(T0.getTime() + 73 * 3_600_000);
  await expireStale(ctx('coordinacion', 'demo-coordinacion', later));
  assert.equal((await get(db, a.ref!, later)).enrollment.status, 'vencida');
  const [promoted] = await db.select({ id: s.enrollments.id }).from(s.enrollments).innerJoin(s.students, eq(s.students.id, s.enrollments.studentId)).where(and(eq(s.students.userId, 'u-b'), eq(s.enrollments.commissionId, 'cm-n1-ultimo')));
  const p = await get(db, promoted!.id, later);
  const paid = await execute(ctx('administracion', 'demo-administracion', later), 'pago', cid(), undefined, { enrollmentId: p.enrollment.id, installmentId: p.money.lines[0]!.id, method: 'efectivo', paidOn: arDate(later) });
  assert.ok(paid.ok, paid.message);
  assert.equal((await get(db, promoted!.id, later)).enrollment.status, 'confirmada');
  const places = (await loadCursadas(db, eq(s.enrollments.commissionId, 'cm-n1-ultimo'), later)).filter((c) => c.enrollment.status !== 'vencida');
  assert.equal(places.length, 3);

  // Alumno 01: cumple asistencia y trabajo, pero debe una cuota vencida
  const admin = ctx('administracion');
  const c = await get(db, 'en-cm-n1-prim-01');
  assert.equal(c.condition.ok, false);
  assert.ok((c.attendance.percent ?? 0) >= 80);
  assert.ok(c.money.overdue > 0);
  assert.equal((await execute(admin, 'emitirCertificado', cid(), undefined, { enrollmentId: c.enrollment.id })).code, 'NO_CUMPLE');
  const line = c.money.lines.find((l) => l.due > 0)!;
  assert.ok((await execute(admin, 'pago', cid(), undefined, { enrollmentId: c.enrollment.id, installmentId: line.id, method: 'efectivo', paidOn: arDate(T0) })).ok);
  const first = await execute(admin, 'emitirCertificado', cid(), undefined, { enrollmentId: c.enrollment.id });
  const second = await execute(admin, 'emitirCertificado', cid(), undefined, { enrollmentId: c.enrollment.id });
  assert.equal(first.ref, second.ref);
  assert.equal(await total(db, 'certificates'), 13);

  // precio con vigencia futura: la inscripción confirmada no cambia
  const before = (await get(db, 'en-cm-n1-marzo-23')).enrollment.listPrice;
  assert.equal((await priceFor(db, 'w-n1', '2027-04-01'))!.total, 216000);
  assert.equal((await get(db, 'en-cm-n1-marzo-23')).enrollment.listPrice, before);
});

test('nivel 2 exige nivel 1 o solicitud aprobada (también en la base)', async () => {
  const { db, ctx } = await setup();
  const r = await execute(ctx('alumno', 'u-x'), 'inscribir', cid(), undefined, { commissionId: 'cm-n2-curso', plan: 'cuotas', ...person(3) });
  assert.equal(r.code, 'REQUIERE_NIVEL_1');
  await assert.rejects(async () => { await db.insert(s.enrollments).values({ id: 'x', commissionId: 'cm-n2-curso', studentId: 'st-45', status: 'preinscripta', plan: 'unico', listPrice: 1, createdAt: T0.toISOString() }); });
});

test('mismo id: un solo efecto; datos distintos: rechazo; revisión vieja: conflicto', async () => {
  const { db, ctx } = await setup();
  const admin = ctx('administracion');
  const c = await get(db, 'en-cm-n1-marzo-32');
  const data = { enrollmentId: c.enrollment.id, installmentId: c.money.lines[0]!.id, method: 'efectivo', paidOn: arDate(T0) };
  const id = cid();
  const one = await execute(admin, 'pago', id, 0, data);
  const again = await execute(admin, 'pago', id, 0, data); // se perdió la respuesta
  assert.deepEqual(one, again);
  assert.equal(await total(db, 'payments'), 71);
  assert.equal((await execute(admin, 'pago', id, 0, { ...data, method: 'transferencia' })).code, 'ID_REUTILIZADO');
  assert.equal((await execute(admin, 'pago', cid(), 0, data)).code, 'REVISION');
  assert.equal(await total(db, 'payments'), 71);
});

test('dos sesiones por el último lugar: entra una sola', async () => {
  const { db, ctx } = await setup();
  const [a, b] = await Promise.all([1, 2].map((k) => execute(ctx('alumno', `u-${String(k)}`), 'inscribir', cid(), undefined, { commissionId: 'cm-n1-ultimo', plan: 'unico', ...person(k) })));
  assert.equal([a!, b!].filter((r) => r.ok).length, 1);
  assert.equal([a!, b!].find((r) => !r.ok)!.code, 'SIN_CUPO');
  assert.equal((await loadCursadas(db, eq(s.enrollments.commissionId, 'cm-n1-ultimo'), T0)).length, 3);
});

test('error a mitad del procedimiento: no queda nada', async () => {
  const { db, ctx } = await setup();
  const before = [await total(db, 'enrollments'), await total(db, 'commands'), await total(db, 'events')];
  const r = await runCommand(ctx('coordinacion'), { id: cid(), type: 'prueba', entity: 'x', entityId: 'x-1', data: {} }, async () => ({
    writes: [
      db.insert(s.enrollments).values({ id: 'parcial', commissionId: 'cm-n1-marzo', studentId: 'st-45', status: 'preinscripta', plan: 'unico', listPrice: 1, createdAt: T0.toISOString() }),
      db.insert(s.installments).values({ id: 'falla', enrollmentId: 'no-existe', number: 1, dueDate: '2027-03-10', amount: 1 }),
    ],
    prev: '', next: '', effect: '', message: '',
  }));
  assert.equal(r.ok, false);
  assert.deepEqual([await total(db, 'enrollments'), await total(db, 'commands'), await total(db, 'events')], before);
});

test('permisos: lo ajeno no se toca; historial inmutable; anulación recalcula', async () => {
  const { db, ctx } = await setup();
  const other = await execute(ctx('alumno', 'demo-alumno2'), 'entregar', cid(), undefined, { enrollmentId: 'en-cm-n1-prim-12', link: 'https://example.com/a' });
  assert.equal(other.code, 'NO_EXISTE');
  assert.equal((await execute(ctx('alumno'), 'pago', cid(), undefined, {})).code, 'SIN_PERMISO');
  const foreign = await execute(ctx('docente'), 'corregir', cid(), undefined, { enrollmentId: 'en-cm-cam-prim-19', result: 'aprobado' });
  assert.equal(foreign.code, 'SIN_PERMISO');
  await assert.rejects(async () => { await db.delete(s.payments); });
  const c = await get(db, 'en-cm-n1-prim-02');
  assert.equal(c.money.debt, 0);
  const p = c.payments[0]!;
  assert.ok((await execute(ctx('administracion'), 'anularPago', cid(), undefined, { enrollmentId: c.enrollment.id, paymentId: p.id, reason: 'error' })).ok);
  const after = await get(db, c.enrollment.id);
  assert.ok(after.money.debt > 0 && !after.condition.ok && after.payments.some((x) => x.voided));
});

test('cupo de becas, horas repartidas y cineclub', async () => {
  const { db, ctx } = await setup();
  const coord = ctx('coordinacion');
  assert.equal((await execute(coord, 'beca', cid(), undefined, { enrollmentId: 'en-cm-n2-curso-02', percent: '25', reason: 'x' })).code, 'TOPE_BECAS');
  const shared = await db.select().from(s.encounterTeachers).where(eq(s.encounterTeachers.encounterId, 'cm-n2-curso-e1'));
  assert.equal(shared.length, 2);
  await db.update(s.reservations).set({ attended: 0 }).where(eq(s.reservations.id, 'rv-demo-01'));
  await db.insert(s.reservations).values({ id: 'rv-b', screeningId: 'fn-2', studentId: 'st-01', createdAt: T0.toISOString(), attended: 0 });
  const r = await execute(ctx('alumno'), 'reservar', cid(), undefined, { screeningId: 'fn-8', name: 'Alumno 01', doc: 'EJ-000001' });
  assert.equal(r.code, 'AUSENCIAS');
});
