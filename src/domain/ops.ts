// Las operaciones de la escuela. Cada una declara qué roles pueden usarla, valida los datos y el estado actual, y
// devuelve las escrituras que se confirman juntas. El rol y el dueño salen siempre de la sesión, nunca del formulario.
import { and, asc, count, desc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { z } from 'zod';

import * as s from '@/db/schema';
import { Rule, revisionOf, runCommand, type Command, type Plan } from './commands';
import { ACTIVE, loadCursadas, occupying, type Cursada } from './cursadas';
import { addDays, arDate, arInstant, DAY, HOUR, money } from './dates';
import { buildPlan, FIRST_DEADLINE_H, NO_SHOW_LIMIT, NO_SHOW_WINDOW_H, quote, REDO_DAYS, WAITLIST_DEADLINE_H } from './rules';
import type { Ctx, DB, Result, Role } from './types';

type Writes = BatchItem<'sqlite'>[];
const req = (label: string) => z.string(`Completá ${label}.`).trim().min(1, `Completá ${label}.`).max(500);
const planKind = z.enum(['unico', 'cuotas'], 'Elegí un plan de pago.');
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elegí una fecha.');
const mark = z.enum(['presente', 'ausente', 'justificado']);
const person = {
  name: req('tu nombre y apellido'),
  doc: z.string().trim().regex(/^[0-9A-Za-z.\- ]{6,20}$/, 'Escribí tu documento (entre 6 y 20 caracteres).'),
  phone: z.string().trim().regex(/^[0-9+()\- ]{6,25}$/, 'Escribí un teléfono con característica.'),
  email: z.email('Escribí un e-mail válido.'),
};

export async function priceFor(db: DB, workshopId: string, date: string) {
  const [p] = await db.select().from(s.prices)
    .where(and(eq(s.prices.workshopId, workshopId), lte(s.prices.validFrom, date)))
    .orderBy(desc(s.prices.validFrom), desc(s.prices.createdAt)).limit(1);
  return p;
}
async function commissionOf(db: DB, id: string) {
  const [row] = await db.select({ c: s.commissions, w: s.workshops }).from(s.commissions)
    .innerJoin(s.workshops, eq(s.workshops.id, s.commissions.workshopId)).where(eq(s.commissions.id, id));
  if (!row) throw new Rule('NO_EXISTE', 'Esa comisión no existe.');
  return row;
}
async function occupied(db: DB, commissionId: string) {
  const [r] = await db.select({ n: count() }).from(s.enrollments).where(occupying(commissionId));
  return r?.n ?? 0;
}
async function cursada(ctx: Ctx, enrollmentId: string): Promise<Cursada> {
  const [c] = await loadCursadas(ctx.db, eq(s.enrollments.id, enrollmentId), ctx.now);
  // un alumno solo llega a lo suyo, aunque cambie el id
  if (!c || (ctx.role === 'alumno' && c.student.userId !== ctx.userId)) throw new Rule('NO_EXISTE', 'No encontramos esa cursada.');
  return c;
}
/** Un docente solo ve y modifica sus comisiones (las que tiene asignadas, o los encuentros que dicta). */
export async function assertTeaches(ctx: Ctx, commissionId: string) {
  if (ctx.role === 'coordinacion') return;
  if (ctx.role === 'docente' && ctx.associateId) {
    const own = await ctx.db.select().from(s.commissionTeachers)
      .where(and(eq(s.commissionTeachers.commissionId, commissionId), eq(s.commissionTeachers.associateId, ctx.associateId)));
    if (own.length) return;
  }
  throw new Rule('SIN_PERMISO');
}
async function studentOf(ctx: Ctx, newId: string, data: { name: string; doc: string; phone?: string; email?: string }) {
  const [mine] = await ctx.db.select().from(s.students).where(eq(s.students.userId, ctx.userId));
  const [sameDoc] = await ctx.db.select({ id: s.students.id }).from(s.students).where(eq(s.students.doc, data.doc));
  if (sameDoc && sameDoc.id !== mine?.id) throw new Rule('DOC', 'Ese documento ya está registrado con otra cuenta. Escribile a coordinación.');
  const values = { name: data.name, doc: data.doc, phone: data.phone ?? mine?.phone ?? '', email: data.email ?? mine?.email ?? '' };
  if (mine) return { id: mine.id, writes: [ctx.db.update(s.students).set(values).where(eq(s.students.id, mine.id))] as Writes };
  return { id: newId, writes: [ctx.db.insert(s.students).values({ id: newId, userId: ctx.userId, createdAt: ctx.now.toISOString(), ...values })] as Writes };
}
async function passedLevel1(ctx: Ctx, studentId: string) {
  const [approved] = await ctx.db.select({ id: s.levelRequests.id }).from(s.levelRequests)
    .where(and(eq(s.levelRequests.studentId, studentId), eq(s.levelRequests.status, 'aprobada')));
  if (approved) return true;
  const list = await loadCursadas(ctx.db, eq(s.enrollments.studentId, studentId), ctx.now);
  return list.some((c) => c.workshop.level === 1 && c.work.state === 'aprobado' && ['finalizada', 'certificada'].includes(c.enrollment.status));
}

async function enrollWrites(ctx: Ctx, id: string, commissionId: string, studentId: string, plan: 'unico' | 'cuotas', deadlineHours: number): Promise<Writes> {
  const { c, w } = await commissionOf(ctx.db, commissionId);
  const today = arDate(ctx.now);
  const price = await priceFor(ctx.db, w.id, today);
  if (!price) throw new Rule('SIN_PRECIO', 'Este taller todavía no tiene precio vigente.');
  const rows = buildPlan(price, plan, c.startDate, today);
  return [
    ctx.db.insert(s.enrollments).values({
      id, commissionId, studentId, plan, status: 'preinscripta', listPrice: rows.reduce((a, r) => a + r.amount, 0),
      deadline: new Date(ctx.now.getTime() + deadlineHours * HOUR).toISOString(), createdAt: ctx.now.toISOString(),
    }),
    ctx.db.insert(s.installments).values(rows.map((r) => ({ ...r, id: `${id}-c${String(r.number)}`, enrollmentId: id }))),
  ];
}
/** El lugar que se libera se ofrece, en orden, a quienes esperan: preinscripción con 48 horas para pagar. */
async function promoteWrites(ctx: Ctx, commissionId: string, free: number): Promise<Writes> {
  if (free <= 0) return [];
  const next = await ctx.db.select().from(s.waitlist)
    .where(and(eq(s.waitlist.commissionId, commissionId), eq(s.waitlist.status, 'esperando')))
    .orderBy(asc(s.waitlist.createdAt)).limit(free);
  const writes: Writes = [];
  for (const w of next) {
    writes.push(...(await enrollWrites(ctx, `en-${w.id}`, commissionId, w.studentId, w.plan, WAITLIST_DEADLINE_H)));
    writes.push(ctx.db.update(s.waitlist).set({ status: 'promovida' }).where(eq(s.waitlist.id, w.id)));
  }
  return writes;
}

/** Vence las preinscripciones sin la primera cuota. Se llama al abrir el panel y antes de cada inscripción. */
export async function expireStale(ctx: Ctx) {
  const due = await ctx.db.select().from(s.enrollments)
    .where(and(eq(s.enrollments.status, 'preinscripta'), lte(s.enrollments.deadline, ctx.now.toISOString()))).limit(50);
  let expired = 0;
  for (const e of due) {
    const result = await runCommand(ctx, { id: `vencer:${e.id}`, type: 'vencerPreinscripcion', entity: 'inscripción', entityId: e.id, data: { deadline: e.deadline } }, async () => {
      const c = await loadCursadas(ctx.db, eq(s.enrollments.id, e.id), ctx.now);
      const current = c[0];
      if (!current || current.enrollment.status !== 'preinscripta') return { ok: false, message: 'Sin cambios' };
      if (current.money.lines.some((l) => l.number === 1 && l.payment)) return { ok: false, message: 'Sin cambios' };
      const at = ctx.now.toISOString();
      return {
        writes: [
          ctx.db.update(s.enrollments).set({ status: 'vencida', endedAt: at }).where(eq(s.enrollments.id, e.id)),
          ctx.db.update(s.installments).set({ annulledAt: at, annulReason: 'Preinscripción vencida' }).where(eq(s.installments.enrollmentId, e.id)),
          ...(await promoteWrites(ctx, e.commissionId, 1)),
        ],
        prev: 'Preinscripta', next: 'Vencida', effect: 'Se liberó el lugar y se ofreció a la lista de espera', message: 'Vencida',
      };
    });
    if (result.ok) expired += 1;
  }
  return expired;
}

type Op = {
  roles: Role[];
  entity: string;
  input: z.ZodType<Record<string, unknown>>;
  target: (data: never, commandId: string, ctx: Ctx) => string;
  plan: (ctx: Ctx, data: never, commandId: string) => Promise<Plan | Result>;
};
function op<T extends z.ZodRawShape>(def: {
  roles: Role[]; entity: string; input: T;
  target: (data: z.infer<z.ZodObject<T>>, commandId: string, ctx: Ctx) => string;
  plan: (ctx: Ctx, data: z.infer<z.ZodObject<T>>, commandId: string) => Promise<Plan | Result>;
}): Op {
  return { ...def, input: z.object(def.input) as unknown as Op['input'] } as unknown as Op;
}
const COORD: Role[] = ['coordinacion'];
const ADMIN: Role[] = ['administracion', 'coordinacion'];
const TEACH: Role[] = ['docente', 'coordinacion'];
const STUDENT: Role[] = ['alumno'];

export const OPS = {
  inscribir: op({
    roles: STUDENT, entity: 'inscripción', input: { commissionId: req('la comisión'), plan: planKind, ...person },
    target: (_d, id) => `en-${id}`,
    plan: async (ctx, d, cid) => {
      const { c, w } = await commissionOf(ctx.db, d.commissionId);
      if (c.closedAt) throw new Rule('CERRADA', 'Esa cursada ya terminó. Elegí otra comisión.');
      const st = await studentOf(ctx, `st-${cid}`, d);
      const [dup] = await ctx.db.select().from(s.enrollments)
        .where(and(eq(s.enrollments.commissionId, c.id), eq(s.enrollments.studentId, st.id), inArray(s.enrollments.status, ACTIVE)));
      if (dup) return { ok: true, message: 'Ya tenés tu lugar en esta comisión. Mirá el detalle en Mi cursada.', ref: dup.id };
      if (w.level === 2 && !(await passedLevel1(ctx, st.id))) throw new Rule('REQUIERE_NIVEL_1');
      const [waiting] = await ctx.db.select({ n: count() }).from(s.waitlist).where(and(eq(s.waitlist.commissionId, c.id), eq(s.waitlist.status, 'esperando')));
      if ((waiting?.n ?? 0) > 0) throw new Rule('SIN_CUPO');
      return {
        writes: [...st.writes, ...(await enrollWrites(ctx, `en-${cid}`, c.id, st.id, d.plan, FIRST_DEADLINE_H))],
        prev: 'Sin inscripción', next: 'Preinscripta', effect: 'Lugar reservado por 72 horas',
        message: '¡Ya tenés tu lugar! Pagá la primera cuota dentro de las 72 horas para confirmarlo.', ref: `en-${cid}`,
      };
    },
  }),
  espera: op({
    roles: STUDENT, entity: 'lista de espera', input: { commissionId: req('la comisión'), plan: planKind, ...person },
    target: (_d, id) => `wl-${id}`,
    plan: async (ctx, d, cid) => {
      const { c, w } = await commissionOf(ctx.db, d.commissionId);
      const st = await studentOf(ctx, `st-${cid}`, d);
      const [dup] = await ctx.db.select().from(s.waitlist).where(and(eq(s.waitlist.commissionId, c.id), eq(s.waitlist.studentId, st.id), eq(s.waitlist.status, 'esperando')));
      const [has] = await ctx.db.select().from(s.enrollments).where(and(eq(s.enrollments.commissionId, c.id), eq(s.enrollments.studentId, st.id), inArray(s.enrollments.status, ACTIVE)));
      if (dup || has) return { ok: true, message: dup ? 'Ya estás en la lista de espera.' : 'Ya tenés tu lugar en esta comisión.' };
      if (w.level === 2 && !(await passedLevel1(ctx, st.id))) throw new Rule('REQUIERE_NIVEL_1');
      const free = c.capacity - (await occupied(ctx.db, c.id));
      if (free > 0) throw new Rule('HAY_LUGAR', 'Se liberó un lugar: actualizá los datos e inscribite directamente.');
      return {
        writes: [...st.writes, ctx.db.insert(s.waitlist).values({ id: `wl-${cid}`, commissionId: c.id, studentId: st.id, plan: d.plan, createdAt: ctx.now.toISOString() })],
        prev: 'Sin lugar', next: 'En espera', effect: 'Anotada en la lista de espera',
        message: 'Te anotamos en la lista de espera. Si se libera un lugar vas a tener 48 horas para pagar.',
      };
    },
  }),
  pedirNivel2: op({
    roles: STUDENT, entity: 'solicitud', input: { kind: z.enum(['estudios', 'cortometraje'], 'Elegí tu experiencia.'), detail: req('el detalle de tu experiencia'), ...person },
    target: (_d, id) => `lr-${id}`,
    plan: async (ctx, d, cid) => {
      const st = await studentOf(ctx, `st-${cid}`, d);
      const [open] = await ctx.db.select().from(s.levelRequests).where(and(eq(s.levelRequests.studentId, st.id), inArray(s.levelRequests.status, ['pendiente', 'aprobada'])));
      if (open) return { ok: true, message: open.status === 'aprobada' ? 'Ya tenés la experiencia aprobada: podés inscribirte al Nivel 2.' : 'Tu solicitud ya está en revisión.' };
      return {
        writes: [...st.writes, ctx.db.insert(s.levelRequests).values({ id: `lr-${cid}`, studentId: st.id, kind: d.kind, detail: d.detail, createdAt: ctx.now.toISOString() })],
        prev: 'Sin solicitud', next: 'Pendiente', effect: 'Solicitud enviada a coordinación', message: 'Recibimos tu solicitud. Coordinación la revisa y la ves en Mi cursada.',
      };
    },
  }),
  resolverSolicitud: op({
    roles: COORD, entity: 'solicitud', input: { requestId: req('la solicitud'), decision: z.enum(['aprobada', 'rechazada']), reason: z.string().trim().max(300).optional() },
    target: (d) => d.requestId,
    plan: async (ctx, d) => {
      const [r] = await ctx.db.select().from(s.levelRequests).where(eq(s.levelRequests.id, d.requestId));
      if (!r || r.status !== 'pendiente') throw new Rule('ESTADO', 'Esa solicitud ya fue resuelta. Actualizá los datos.');
      if (d.decision === 'rechazada' && !d.reason) throw new Rule('MOTIVO', 'Escribí el motivo del rechazo.');
      return {
        writes: [ctx.db.update(s.levelRequests).set({ status: d.decision, decidedBy: ctx.userId, decidedAt: ctx.now.toISOString(), reason: d.reason ?? null }).where(eq(s.levelRequests.id, r.id))],
        prev: 'Pendiente', next: d.decision, effect: 'Solicitud de Nivel 2 resuelta', reason: d.reason, message: `Solicitud ${d.decision}.`,
      };
    },
  }),
  beca: op({
    roles: COORD, entity: 'inscripción', input: { enrollmentId: req('la cursada'), percent: z.enum(['25', '50'], 'Elegí 25 % o 50 %.'), reason: req('el motivo de la beca') },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d) => {
      const c = await cursada(ctx, d.enrollmentId);
      if (c.grant) throw new Rule('BECA', 'Esta cursada ya tiene una beca.');
      if (!ACTIVE.includes(c.enrollment.status)) throw new Rule('ESTADO', 'Solo se becan inscripciones vigentes.');
      if (!c.money.debt) throw new Rule('ESTADO', 'No quedan cuotas por pagar.');
      return {
        writes: [ctx.db.insert(s.scholarships).values({ enrollmentId: d.enrollmentId, commissionId: c.commission.id, percent: Number(d.percent), reason: d.reason, grantedBy: ctx.userId, grantedAt: ctx.now.toISOString() })],
        prev: 'Sin beca', next: `Beca ${d.percent} %`, effect: 'Descuento sobre las cuotas impagas, antes del recargo', reason: d.reason, message: `Beca del ${d.percent} % asignada.`,
      };
    },
  }),
  baja: op({
    roles: COORD, entity: 'inscripción', input: { enrollmentId: req('la cursada'), reason: req('el motivo'), mode: z.enum(['baja', 'cancelada']).default('baja') },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d, cid) => {
      const c = await cursada(ctx, d.enrollmentId);
      const e = c.enrollment;
      if (!['preinscripta', 'confirmada', 'cursando'].includes(e.status)) throw new Rule('ESTADO', 'Esa inscripción ya no admite baja.');
      if (d.mode === 'cancelada' && c.money.paid > 0) throw new Rule('ESTADO', 'Tiene pagos: registrala como baja.');
      const second = c.encounters.filter((x) => x.status !== 'cancelado')[1];
      const early = !second || second.startsAt > ctx.now.toISOString();
      const today = arDate(ctx.now);
      const annul = c.money.lines.filter((l) => !l.payment && !l.annulledAt && (early || l.dueDate >= today)).map((l) => l.id);
      const credit = early ? Math.round(c.money.paid / 2) : 0;
      const at = ctx.now.toISOString();
      const writes: Writes = [ctx.db.update(s.enrollments).set({ status: d.mode, endedAt: at, deadline: null }).where(eq(s.enrollments.id, e.id))];
      if (annul.length) writes.push(ctx.db.update(s.installments).set({ annulledAt: at, annulReason: d.mode === 'baja' ? 'Baja' : 'Cancelada' }).where(inArray(s.installments.id, annul)));
      if (credit) writes.push(ctx.db.insert(s.creditNotes).values({ id: `nc-${cid}`, studentId: e.studentId, enrollmentId: e.id, amount: credit, createdAt: at }));
      writes.push(...(await promoteWrites(ctx, e.commissionId, 1)));
      return {
        writes, prev: e.status, next: d.mode, reason: d.reason, effect: `Cuotas anuladas: ${String(annul.length)}. Nota de crédito: ${money(credit)}`,
        message: credit ? `Baja registrada. Se generó una nota de crédito por ${money(credit)}.` : 'Baja registrada. No corresponde devolución.',
      };
    },
  }),
  pago: op({
    roles: ADMIN, entity: 'inscripción', input: { enrollmentId: req('la cursada'), installmentId: req('la cuota'), method: z.enum(['efectivo', 'transferencia', 'nota_credito'], 'Elegí el medio de pago.'), paidOn: dateStr },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d, cid) => {
      const c = await cursada(ctx, d.enrollmentId);
      const line = c.money.lines.find((l) => l.id === d.installmentId);
      if (!line) throw new Rule('NO_EXISTE', 'Esa cuota no es de esta cursada.');
      if (line.payment) throw new Rule('CUOTA_PAGADA');
      if (line.annulledAt) throw new Rule('ESTADO', 'Esa cuota está anulada.');
      if (d.paidOn > arDate(ctx.now)) throw new Rule('FECHA', 'La fecha de pago no puede ser futura.');
      const e = c.enrollment;
      if (e.status === 'preinscripta' && e.deadline && e.deadline <= ctx.now.toISOString()) throw new Rule('VENCIDA', 'La preinscripción venció. Actualizá los datos.');
      const q = quote(line.amount, c.grant?.percent ?? 0, line.dueDate, d.paidOn);
      const writes: Writes = [ctx.db.insert(s.payments).values({
        id: `pg-${cid}`, receipt: sql`(select coalesce(max(receipt),0)+1 from payments)`, enrollmentId: e.id, installmentId: line.id, studentId: e.studentId,
        base: q.base, discount: q.discount, surcharge: q.surcharge, amount: q.total, method: d.method, paidOn: d.paidOn, createdAt: ctx.now.toISOString(), createdBy: ctx.userId,
      })];
      let next: string = e.status;
      if (e.status === 'preinscripta' && line.number === 1) {
        next = c.encounters.some((x) => x.status === 'cerrado') ? 'cursando' : 'confirmada';
        writes.push(ctx.db.update(s.enrollments).set({ status: next as s.EnrollmentStatus, deadline: null }).where(eq(s.enrollments.id, e.id)));
      }
      return { writes, prev: e.status, next, effect: `Pago de la cuota ${String(line.number)} por ${money(q.total)}`, message: `Pago registrado por ${money(q.total)}.`, ref: `pg-${cid}` };
    },
  }),
  anularPago: op({
    roles: ADMIN, entity: 'inscripción', input: { enrollmentId: req('la cursada'), paymentId: req('el pago'), reason: req('el motivo de la anulación') },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d) => {
      const c = await cursada(ctx, d.enrollmentId);
      const p = c.payments.find((x) => x.id === d.paymentId);
      if (!p) throw new Rule('NO_EXISTE', 'Ese pago no es de esta cursada.');
      if (p.voided) return { ok: true, message: 'Ese recibo ya estaba anulado.' };
      return {
        writes: [ctx.db.insert(s.paymentVoids).values({ paymentId: p.id, reason: d.reason, voidedBy: ctx.userId, voidedAt: ctx.now.toISOString() })],
        prev: `Recibo ${String(p.receipt)} vigente`, next: `Recibo ${String(p.receipt)} anulado`, effect: 'Se recalculó la deuda', reason: d.reason, message: 'Pago anulado. La deuda quedó recalculada.',
      };
    },
  }),
  asistencia: op({
    roles: TEACH, entity: 'encuentro', input: { encounterId: req('el encuentro'), close: z.enum(['si', 'no']).default('no'), marks: z.record(z.string(), mark) },
    target: (d) => d.encounterId,
    plan: async (ctx, d) => {
      const [enc] = await ctx.db.select().from(s.encounters).where(eq(s.encounters.id, d.encounterId));
      if (!enc) throw new Rule('NO_EXISTE', 'Ese encuentro no existe.');
      await assertTeaches(ctx, enc.commissionId);
      if (enc.status !== 'programado') throw new Rule('ESTADO', enc.status === 'cerrado' ? 'El encuentro ya está cerrado. Para corregir, proponé un ajuste.' : 'El encuentro está cancelado.');
      const roll = await ctx.db.select().from(s.enrollments)
        .where(and(eq(s.enrollments.commissionId, enc.commissionId), inArray(s.enrollments.status, ['preinscripta', 'confirmada', 'cursando'])));
      const entries = Object.entries(d.marks).filter(([id]) => roll.some((r) => r.id === id));
      const writes: Writes = entries.map(([enrollmentId, value]) =>
        ctx.db.insert(s.attendance).values({ encounterId: enc.id, enrollmentId, value }).onConflictDoUpdate({ target: [s.attendance.encounterId, s.attendance.enrollmentId], set: { value } }));
      if (d.close === 'no') return { writes, prev: 'Programado', next: 'Programado', effect: `Asistencia guardada (${String(entries.length)})`, message: 'Asistencia guardada.' };
      if (new Date(enc.startsAt).getTime() - 2 * HOUR > ctx.now.getTime()) throw new Rule('FECHA', 'Todavía no se puede cerrar: el encuentro no empezó.');
      const unmarked = roll.filter((r) => r.status !== 'preinscripta' && !d.marks[r.id]).length;
      if (unmarked) throw new Rule('FALTAN', `Falta marcar ${String(unmarked)} persona(s) antes de cerrar.`);
      writes.push(ctx.db.update(s.encounters).set({ status: 'cerrado', closedAt: ctx.now.toISOString() }).where(eq(s.encounters.id, enc.id)));
      writes.push(ctx.db.update(s.enrollments).set({ status: 'cursando' }).where(and(eq(s.enrollments.commissionId, enc.commissionId), eq(s.enrollments.status, 'confirmada'))));
      return { writes, prev: 'Programado', next: 'Cerrado', effect: 'Suma horas a quienes lo dictaron', message: 'Encuentro cerrado. Las horas ya cuentan.' };
    },
  }),
  cancelarEncuentro: op({
    roles: COORD, entity: 'encuentro', input: { encounterId: req('el encuentro'), reason: req('el motivo') },
    target: (d) => d.encounterId,
    plan: async (ctx, d) => {
      const [enc] = await ctx.db.select().from(s.encounters).where(eq(s.encounters.id, d.encounterId));
      if (!enc || enc.status !== 'programado') throw new Rule('ESTADO', 'Solo se cancelan encuentros programados.');
      return {
        writes: [ctx.db.update(s.encounters).set({ status: 'cancelado', note: d.reason }).where(eq(s.encounters.id, enc.id))],
        prev: 'Programado', next: 'Cancelado', effect: 'No suma horas ni cumple el módulo', reason: d.reason, message: 'Encuentro cancelado. Si corresponde, agendá su reposición.',
      };
    },
  }),
  agregarEncuentro: op({
    roles: COORD, entity: 'encuentro', input: { commissionId: req('la comisión'), module: req('el módulo'), date: dateStr, time: req('la hora') },
    target: (_d, id) => `ec-${id}`,
    plan: async (ctx, d, cid) => {
      const { c, w } = await commissionOf(ctx.db, d.commissionId);
      if (c.closedAt) throw new Rule('ESTADO', 'La cursada ya está cerrada.');
      if (!c.rule.modules.includes(d.module)) throw new Rule('MODULO', 'Ese módulo no es de esta edición.');
      const [n] = await ctx.db.select({ n: count() }).from(s.encounters).where(eq(s.encounters.commissionId, c.id));
      const teachers = await ctx.db.select().from(s.commissionTeachers).where(eq(s.commissionTeachers.commissionId, c.id));
      return {
        writes: [
          ctx.db.insert(s.encounters).values({ id: `ec-${cid}`, commissionId: c.id, number: (n?.n ?? 0) + 1, module: d.module, startsAt: arInstant(d.date, d.time), durationMin: w.durationMin }),
          ...teachers.map((t) => ctx.db.insert(s.encounterTeachers).values({ encounterId: `ec-${cid}`, associateId: t.associateId })),
        ],
        prev: 'Sin agendar', next: 'Programado', effect: 'Encuentro agregado', message: 'Encuentro agendado.',
      };
    },
  }),
  cerrarCursada: op({
    roles: COORD, entity: 'comisión', input: { commissionId: req('la comisión') },
    target: (d) => d.commissionId,
    plan: async (ctx, d) => {
      const { c } = await commissionOf(ctx.db, d.commissionId);
      if (c.closedAt) return { ok: true, message: 'La cursada ya estaba cerrada.' };
      const encs = await ctx.db.select().from(s.encounters).where(eq(s.encounters.commissionId, c.id));
      const open = encs.filter((e) => e.status === 'programado').length;
      if (open) throw new Rule('ESTADO', `Quedan ${String(open)} encuentro(s) sin cerrar ni cancelar.`);
      if (!encs.some((e) => e.status === 'cerrado')) throw new Rule('ESTADO', 'No hay encuentros cerrados.');
      return {
        writes: [
          ctx.db.update(s.commissions).set({ closedAt: ctx.now.toISOString(), closedBy: ctx.userId }).where(eq(s.commissions.id, c.id)),
          ctx.db.update(s.enrollments).set({ status: 'finalizada' }).where(and(eq(s.enrollments.commissionId, c.id), inArray(s.enrollments.status, ['confirmada', 'cursando']))),
        ],
        prev: 'Abierta', next: 'Cerrada', effect: 'Cursada cerrada: ya se puede ver quién cumple', message: 'Cursada cerrada.',
      };
    },
  }),
  entregar: op({
    roles: STUDENT, entity: 'entrega', input: { enrollmentId: req('la cursada'), link: z.url('Pegá un enlace completo, que empiece con https://').max(500) },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d) => {
      const c = await cursada(ctx, d.enrollmentId);
      if (!['confirmada', 'cursando', 'finalizada'].includes(c.enrollment.status)) throw new Rule('ESTADO', 'Esta cursada no admite entregas.');
      if (!c.work.canDeliver) throw new Rule('ESTADO', c.work.state === 'a rehacer' ? 'Venció el plazo de reentrega.' : 'Ya hay una entrega registrada.');
      const attempt = c.deliveries.length + 1;
      return {
        writes: [ctx.db.insert(s.deliveries).values({ id: `${d.enrollmentId}-t${String(attempt)}`, enrollmentId: d.enrollmentId, attempt, link: d.link, deliveredAt: ctx.now.toISOString() })],
        prev: c.work.state, next: 'entregado', effect: `Entrega ${String(attempt)}`, message: '¡Entrega recibida! Tu docente la va a revisar.',
      };
    },
  }),
  corregir: op({
    roles: TEACH, entity: 'entrega', input: { enrollmentId: req('la cursada'), result: z.enum(['aprobado', 'rehacer', 'desaprobado'], 'Elegí un resultado.'), comment: z.string().trim().max(500).default('') },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d) => {
      const c = await cursada(ctx, d.enrollmentId);
      await assertTeaches(ctx, c.commission.id);
      const pending = c.deliveries.find((x) => !x.result);
      if (!pending && c.work.state !== 'sin entregar') throw new Rule('ESTADO', c.work.state === 'a rehacer' ? 'Falta la reentrega.' : 'El trabajo ya está calificado.');
      const attempt = pending?.attempt ?? 1;
      if (d.result === 'rehacer' && attempt > 1) throw new Rule('ESTADO', 'Ya reentregó una vez: aprobá o desaprobá.');
      const id = pending?.id ?? `${d.enrollmentId}-t1`;
      const writes: Writes = pending ? [] : [ctx.db.insert(s.deliveries).values({ id, enrollmentId: d.enrollmentId, attempt: 1, link: 'Entrega presencial', deliveredAt: ctx.now.toISOString() })];
      writes.push(ctx.db.insert(s.grades).values({ deliveryId: id, result: d.result, comment: d.comment, gradedBy: ctx.userId, gradedAt: ctx.now.toISOString(), redoUntil: d.result === 'rehacer' ? addDays(ctx.now, REDO_DAYS) : null }));
      return { writes, prev: c.work.state, next: d.result, effect: 'Trabajo final calificado', reason: d.comment, message: 'Calificación guardada.' };
    },
  }),
  emitirCertificado: op({
    roles: ADMIN, entity: 'inscripción', input: { enrollmentId: req('la cursada') },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d, cid) => {
      const c = await cursada(ctx, d.enrollmentId);
      if (c.certificate) return { ok: true, message: `Ya estaba emitido con el código ${c.certificate.code}.`, ref: c.certificate.id };
      if (!c.condition.ok) throw new Rule('NO_CUMPLE', `No se puede certificar: ${c.condition.missing.join('; ')}.`);
      const bytes = crypto.getRandomValues(new Uint8Array(8));
      const chars = [...bytes].map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
      const code = `CTI-${chars.slice(0, 4)}-${chars.slice(4)}`;
      const closed = c.encounters.filter((x) => x.status === 'cerrado');
      const snapshot: s.CertSnapshot = {
        student: c.student.name, doc: c.student.doc, workshop: c.workshop.name, commission: c.commission.name,
        hours: closed.reduce((a, x) => a + x.durationMin, 0) / 60, modules: c.attendance.modulesDone, attendance: c.attendance.percent ?? 0,
        from: closed[0]?.startsAt ?? c.commission.startDate, to: closed.at(-1)?.startsAt ?? c.commission.startDate, rule: c.commission.rule,
      };
      return {
        writes: [
          ctx.db.insert(s.certificates).values({ id: `ct-${cid}`, code, enrollmentId: d.enrollmentId, snapshot, issuedAt: ctx.now.toISOString(), issuedBy: ctx.userId }),
          ctx.db.update(s.enrollments).set({ status: 'certificada' }).where(eq(s.enrollments.id, d.enrollmentId)),
        ],
        prev: c.enrollment.status, next: 'certificada', effect: `Certificado ${code} emitido`, message: `Certificado emitido: ${code}.`, ref: `ct-${cid}`,
      };
    },
  }),
  anularCertificado: op({
    roles: ADMIN, entity: 'inscripción', input: { enrollmentId: req('la cursada'), certificateId: req('el certificado'), reason: req('el motivo de la anulación') },
    target: (d) => d.enrollmentId,
    plan: async (ctx, d) => {
      const c = await cursada(ctx, d.enrollmentId);
      const cert = c.certificates.find((x) => x.id === d.certificateId);
      if (!cert) throw new Rule('NO_EXISTE', 'Ese certificado no es de esta cursada.');
      if (cert.voided) return { ok: true, message: 'Ese certificado ya estaba anulado.' };
      return {
        writes: [
          ctx.db.insert(s.certificateVoids).values({ certificateId: cert.id, reason: d.reason, voidedBy: ctx.userId, voidedAt: ctx.now.toISOString() }),
          ctx.db.update(s.enrollments).set({ status: 'finalizada' }).where(eq(s.enrollments.id, d.enrollmentId)),
        ],
        prev: 'certificada', next: 'finalizada', effect: `Certificado ${cert.code} anulado`, reason: d.reason, message: 'Certificado anulado.',
      };
    },
  }),
  proponerAjuste: op({
    roles: TEACH, entity: 'propuesta', input: { encounterId: req('el encuentro'), enrollmentId: req('la persona'), value: mark, reason: req('el motivo') },
    target: (_d, id) => `pr-${id}`,
    plan: async (ctx, d, cid) => {
      const [enc] = await ctx.db.select().from(s.encounters).where(eq(s.encounters.id, d.encounterId));
      if (!enc || enc.status !== 'cerrado') throw new Rule('ESTADO', 'Los ajustes se proponen sobre encuentros cerrados.');
      await assertTeaches(ctx, enc.commissionId);
      const [en] = await ctx.db.select().from(s.enrollments).where(and(eq(s.enrollments.id, d.enrollmentId), eq(s.enrollments.commissionId, enc.commissionId)));
      if (!en) throw new Rule('NO_EXISTE', 'Esa persona no está en la comisión.');
      return {
        writes: [ctx.db.insert(s.proposals).values({ id: `pr-${cid}`, entityId: enc.id, enrollmentId: en.id, baseRevision: await revisionOf(ctx, enc.id), value: d.value, reason: d.reason, createdBy: ctx.userId, createdAt: ctx.now.toISOString() })],
        prev: 'Sin propuesta', next: 'Pendiente', effect: 'Propuesta de ajuste de asistencia', reason: d.reason, message: 'Propuesta enviada a coordinación.',
      };
    },
  }),
  decidirPropuesta: op({
    roles: COORD, entity: 'encuentro', input: { proposalId: req('la propuesta'), encounterId: req('el encuentro'), decision: z.enum(['aprobada', 'rechazada']), reason: z.string().trim().max(300).default('') },
    target: (d) => (d.decision === 'aprobada' ? d.encounterId : d.proposalId),
    plan: async (ctx, d, cid) => {
      const [p] = await ctx.db.select().from(s.proposals).where(eq(s.proposals.id, d.proposalId));
      if (!p || p.status !== 'pendiente' || p.entityId !== d.encounterId) throw new Rule('ESTADO', 'Esa propuesta ya fue resuelta. Actualizá los datos.');
      if (d.decision === 'aprobada' && (await revisionOf(ctx, p.entityId)) !== p.baseRevision) throw new Rule('REVISION', 'El encuentro cambió desde que se hizo la propuesta. Rechazala y pedí una nueva.');
      const at = ctx.now.toISOString();
      const writes: Writes = [ctx.db.update(s.proposals).set({ status: d.decision, decidedBy: ctx.userId, decidedAt: at, decisionReason: d.reason }).where(eq(s.proposals.id, p.id))];
      if (d.decision === 'aprobada') writes.push(ctx.db.insert(s.attendanceAdjustments).values({ id: `aj-${cid}`, encounterId: p.entityId, enrollmentId: p.enrollmentId, value: p.value, proposalId: p.id, createdAt: at }));
      return { writes, prev: 'Pendiente', next: d.decision, effect: d.decision === 'aprobada' ? 'Ajuste vinculado creado' : 'Sin cambios en la asistencia', reason: d.reason || p.reason, message: `Propuesta ${d.decision}.` };
    },
  }),
  nuevaComision: op({
    roles: COORD, entity: 'comisión',
    input: { workshopId: req('el taller'), name: req('el nombre'), startDate: dateStr, startTime: req('la hora'), capacity: z.coerce.number().int().min(1, 'El cupo mínimo es 1.').max(200), teacher: req('el docente'), teacher2: z.string().default('') },
    target: (_d, id) => `cm-${id}`,
    plan: async (ctx, d, cid) => {
      const [w] = await ctx.db.select().from(s.workshops).where(eq(s.workshops.id, d.workshopId));
      if (!w) throw new Rule('NO_EXISTE', 'Ese taller no existe.');
      const id = `cm-${cid}`;
      const teachers = [...new Set([d.teacher, d.teacher2].filter(Boolean))];
      const start = new Date(arInstant(d.startDate, d.startTime)).getTime();
      const encs = Array.from({ length: w.meetings }, (_, i) => ({
        id: `${id}-e${String(i + 1)}`, commissionId: id, number: i + 1, module: w.modules[Math.floor((i * w.modules.length) / w.meetings)]!,
        startsAt: new Date(start + (w.modality === 'Virtual' ? Math.floor(i / 2) * 7 + (i % 2) * 3 : i * 7) * DAY).toISOString(), durationMin: w.durationMin,
      }));
      return {
        writes: [
          ctx.db.insert(s.commissions).values({ id, workshopId: w.id, name: d.name, startDate: d.startDate, startTime: d.startTime, capacity: d.capacity, rule: { minAttendance: 75, maxJustified: 2, modules: w.modules }, createdAt: ctx.now.toISOString() }),
          ...teachers.map((t) => ctx.db.insert(s.commissionTeachers).values({ commissionId: id, associateId: t })),
          ...encs.flatMap((e) => [ctx.db.insert(s.encounters).values(e), ...teachers.map((t) => ctx.db.insert(s.encounterTeachers).values({ encounterId: e.id, associateId: t }))]),
        ],
        prev: 'Sin comisión', next: 'Abierta', effect: `${String(w.meetings)} encuentros agendados`, message: 'Comisión creada con sus encuentros.', ref: id,
      };
    },
  }),
  cupo: op({
    roles: COORD, entity: 'comisión', input: { commissionId: req('la comisión'), capacity: z.coerce.number().int().min(1, 'El cupo mínimo es 1.').max(200) },
    target: (d) => d.commissionId,
    plan: async (ctx, d) => {
      const { c } = await commissionOf(ctx.db, d.commissionId);
      const free = d.capacity - (await occupied(ctx.db, c.id));
      if (free < 0) throw new Rule('CUPO_MENOR');
      return {
        writes: [ctx.db.update(s.commissions).set({ capacity: d.capacity }).where(eq(s.commissions.id, c.id)), ...(await promoteWrites(ctx, c.id, free))],
        prev: `Cupo ${String(c.capacity)}`, next: `Cupo ${String(d.capacity)}`, effect: 'Cupo actualizado', message: 'Cupo actualizado.',
      };
    },
  }),
  editarTaller: op({
    roles: COORD, entity: 'taller', input: { workshopId: req('el taller'), name: req('el nombre'), description: req('la descripción') },
    target: (d) => d.workshopId,
    plan: async (ctx, d) => {
      const [w] = await ctx.db.select().from(s.workshops).where(eq(s.workshops.id, d.workshopId));
      if (!w) throw new Rule('NO_EXISTE', 'Ese taller no existe.');
      return {
        writes: [ctx.db.update(s.workshops).set({ name: d.name, description: d.description }).where(eq(s.workshops.id, w.id))],
        prev: w.name, next: d.name, effect: 'Catálogo editado; los certificados emitidos no cambian', message: 'Taller actualizado.',
      };
    },
  }),
  nuevoPrecio: op({
    roles: COORD, entity: 'precio', input: { workshopId: req('el taller'), validFrom: dateStr, total: z.coerce.number().int().positive('El precio debe ser mayor a 0.'), installments: z.coerce.number().int().min(1).max(12) },
    target: (d) => d.workshopId,
    plan: async (ctx, d, cid) => {
      if (d.validFrom < arDate(ctx.now)) throw new Rule('FECHA', 'La vigencia no puede ser anterior a hoy.');
      return {
        writes: [ctx.db.insert(s.prices).values({ id: `pc-${cid}`, workshopId: d.workshopId, validFrom: d.validFrom, total: d.total, installments: d.installments, installmentAmount: Math.round(d.total / d.installments), createdAt: ctx.now.toISOString() })],
        prev: 'Precio anterior', next: `${money(d.total)} desde ${d.validFrom}`, effect: 'Solo afecta inscripciones nuevas', message: 'Precio cargado. No cambia las inscripciones ya hechas.',
      };
    },
  }),
  nuevoAsociado: op({
    roles: ADMIN, entity: 'asociado', input: { name: req('el nombre'), kind: z.enum(['docente', 'tecnico', 'administracion'], 'Elegí el rol.') },
    target: (_d, id) => `as-${id}`,
    plan: async (ctx, d, cid) => ({ writes: [ctx.db.insert(s.associates).values({ id: `as-${cid}`, ...d })], prev: 'Sin registro', next: 'Activo', effect: 'Asociado agregado', message: 'Asociado agregado.' }),
  }),
  archivarAsociado: op({
    roles: ADMIN, entity: 'asociado', input: { associateId: req('el asociado') },
    target: (d) => d.associateId,
    plan: async (ctx, d) => ({ writes: [ctx.db.update(s.associates).set({ archivedAt: ctx.now.toISOString() }).where(eq(s.associates.id, d.associateId))], prev: 'Activo', next: 'Archivado', effect: 'Fuera de las listas activas; conserva su historial', message: 'Asociado archivado.' }),
  }),
  reservar: op({
    roles: STUDENT, entity: 'reserva', input: { screeningId: req('la función'), name: req('tu nombre y apellido'), doc: person.doc },
    target: (_d, id) => `rv-${id}`,
    plan: async (ctx, d, cid) => {
      const [sc] = await ctx.db.select().from(s.screenings).where(eq(s.screenings.id, d.screeningId));
      if (!sc || sc.startsAt <= ctx.now.toISOString()) throw new Rule('FECHA', 'Esa función ya pasó.');
      const st = await studentOf(ctx, `st-${cid}`, d);
      const [dup] = await ctx.db.select().from(s.reservations).where(and(eq(s.reservations.screeningId, sc.id), eq(s.reservations.studentId, st.id), sql`cancelled_at is null`));
      if (dup) return { ok: true, message: 'Ya tenés tu lugar en esta función.' };
      const [misses] = await ctx.db.select({ n: count() }).from(s.reservations).innerJoin(s.screenings, eq(s.screenings.id, s.reservations.screeningId))
        .where(and(eq(s.reservations.studentId, st.id), eq(s.reservations.attended, 0), eq(s.screenings.season, sc.season)));
      if ((misses?.n ?? 0) >= NO_SHOW_LIMIT && new Date(sc.startsAt).getTime() - ctx.now.getTime() > NO_SHOW_WINDOW_H * HOUR) {
        throw new Rule('AUSENCIAS', 'Faltaste dos veces esta temporada: podés reservar recién 48 horas antes de la función.');
      }
      return {
        writes: [...st.writes, ctx.db.insert(s.reservations).values({ id: `rv-${cid}`, screeningId: sc.id, studentId: st.id, createdAt: ctx.now.toISOString() })],
        prev: 'Sin reserva', next: 'Reservada', effect: 'Lugar en el cineclub', message: '¡Listo! Tenés tu butaca para el viernes.',
      };
    },
  }),
  cancelarReserva: op({
    roles: STUDENT, entity: 'reserva', input: { reservationId: req('la reserva') },
    target: (d) => d.reservationId,
    plan: async (ctx, d) => {
      const [r] = await ctx.db.select({ r: s.reservations, st: s.students }).from(s.reservations).innerJoin(s.students, eq(s.students.id, s.reservations.studentId)).where(eq(s.reservations.id, d.reservationId));
      if (!r || r.st.userId !== ctx.userId) throw new Rule('NO_EXISTE', 'No encontramos esa reserva.');
      if (r.r.cancelledAt) return { ok: true, message: 'La reserva ya estaba cancelada.' };
      return { writes: [ctx.db.update(s.reservations).set({ cancelledAt: ctx.now.toISOString() }).where(eq(s.reservations.id, r.r.id))], prev: 'Reservada', next: 'Cancelada', effect: 'Butaca liberada', message: 'Reserva cancelada.' };
    },
  }),
  asistenciaCine: op({
    roles: COORD, entity: 'reserva', input: { reservationId: req('la reserva'), attended: z.enum(['1', '0']) },
    target: (d) => d.reservationId,
    plan: async (ctx, d) => ({ writes: [ctx.db.update(s.reservations).set({ attended: Number(d.attended) }).where(eq(s.reservations.id, d.reservationId))], prev: 'Reservada', next: d.attended === '1' ? 'Asistió' : 'No asistió', effect: 'Asistencia al cineclub', message: 'Guardado.' }),
  }),
} satisfies Record<string, Op>;
export type OpName = keyof typeof OPS;

/** Punto único de escritura: rol, datos, comando. Lo usan la app y las pruebas. */
export async function execute(ctx: Ctx, type: string, commandId: string, expected: number | undefined, raw: unknown): Promise<Result> {
  const def = (OPS as Record<string, Op>)[type];
  if (!def || !def.roles.includes(ctx.role)) return { ok: false, code: 'SIN_PERMISO', message: 'Tu cuenta no tiene permiso para hacer esto.' };
  const parsed = def.input.safeParse(raw);
  if (!parsed.success) return { ok: false, code: 'DATOS', message: parsed.error.issues[0]?.message ?? 'Revisá los datos.' };
  if (!/^[\w:-]{8,80}$/.test(commandId)) return { ok: false, code: 'DATOS', message: 'Actualizá la pantalla y volvé a intentar.' };
  if (type === 'inscribir' || type === 'espera') await expireStale(ctx);
  const data = parsed.data as never;
  const cmd: Command = { id: commandId, type, entity: def.entity, entityId: def.target(data, commandId, ctx), expected, data };
  return runCommand(ctx, cmd, () => def.plan(ctx, data, commandId));
}
