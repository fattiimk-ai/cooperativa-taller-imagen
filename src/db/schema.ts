// Modelo de datos. Dato editable (talleres, comisiones), cálculo derivado (deuda, asistencia, horas: nunca se guardan)
// e instantánea histórica (cuotas congeladas, certificados, eventos). Las reglas que no pueden romperse están además
// como disparadores en drizzle/*_reglas.sql.
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export * from './schema.auth';

const id = () => text().primaryKey();

export const profiles = sqliteTable('profiles', {
  userId: text().primaryKey(),
  role: text().$type<'coordinacion' | 'administracion' | 'docente' | 'alumno'>().notNull().default('alumno'),
});

export const students = sqliteTable(
  'students',
  {
    id: id(),
    userId: text(),
    name: text().notNull(),
    doc: text().notNull(),
    phone: text().notNull().default(''),
    email: text().notNull().default(''),
    createdAt: text().notNull(),
  },
  (t) => [uniqueIndex('students_user').on(t.userId), uniqueIndex('students_doc').on(t.doc), index('students_name').on(t.name)],
);

export const associates = sqliteTable(
  'associates',
  {
    id: id(),
    name: text().notNull(),
    kind: text().$type<'docente' | 'tecnico' | 'administracion'>().notNull(),
    userId: text(),
    archivedAt: text(),
  },
  (t) => [uniqueIndex('associates_user').on(t.userId), index('associates_name').on(t.name), index('associates_kind').on(t.kind, t.name)],
);

export const workshops = sqliteTable('workshops', {
  id: id(),
  name: text().notNull(),
  level: integer(),
  modality: text().notNull(),
  scheduleText: text().notNull(),
  description: text().notNull(),
  meetings: integer().notNull(),
  durationMin: integer().notNull(),
  modules: text({ mode: 'json' }).$type<string[]>().notNull(),
  image: text().notNull().default(''),
  sort: integer().notNull().default(0),
}, (t) => [index('workshops_sort').on(t.sort)]);

export const prices = sqliteTable(
  'prices',
  {
    id: id(),
    workshopId: text().notNull().references(() => workshops.id),
    validFrom: text().notNull(),
    total: integer().notNull(),
    installments: integer().notNull(),
    installmentAmount: integer().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('prices_workshop').on(t.workshopId, t.validFrom), index('prices_valid').on(t.validFrom, t.createdAt)],
);

export type CertRule = { minAttendance: number; maxJustified: number; modules: string[] };

export const commissions = sqliteTable(
  'commissions',
  {
    id: id(),
    workshopId: text().notNull().references(() => workshops.id),
    name: text().notNull(),
    startDate: text().notNull(),
    startTime: text().notNull(),
    capacity: integer().notNull(),
    rule: text({ mode: 'json' }).$type<CertRule>().notNull(),
    closedAt: text(),
    closedBy: text(),
    createdAt: text().notNull(),
  },
  (t) => [index('commissions_workshop').on(t.workshopId), index('commissions_start').on(t.startDate)],
);

export const commissionTeachers = sqliteTable(
  'commission_teachers',
  {
    commissionId: text().notNull().references(() => commissions.id),
    associateId: text().notNull().references(() => associates.id),
  },
  (t) => [primaryKey({ columns: [t.commissionId, t.associateId] }), index('commission_teachers_assoc').on(t.associateId)],
);

export const encounters = sqliteTable(
  'encounters',
  {
    id: id(),
    commissionId: text().notNull().references(() => commissions.id),
    number: integer().notNull(),
    module: text().notNull(),
    startsAt: text().notNull(),
    durationMin: integer().notNull(),
    status: text().$type<'programado' | 'cerrado' | 'cancelado'>().notNull().default('programado'),
    note: text().notNull().default(''),
    closedAt: text(),
  },
  (t) => [index('encounters_commission').on(t.commissionId, t.startsAt), index('encounters_status').on(t.status, t.startsAt)],
);

export const encounterTeachers = sqliteTable(
  'encounter_teachers',
  {
    encounterId: text().notNull().references(() => encounters.id),
    associateId: text().notNull().references(() => associates.id),
  },
  (t) => [primaryKey({ columns: [t.encounterId, t.associateId] }), index('encounter_teachers_assoc').on(t.associateId)],
);

export type EnrollmentStatus =
  | 'preinscripta' | 'confirmada' | 'cursando' | 'finalizada' | 'certificada' | 'vencida' | 'baja' | 'cancelada';

export const enrollments = sqliteTable(
  'enrollments',
  {
    id: id(),
    commissionId: text().notNull().references(() => commissions.id),
    studentId: text().notNull().references(() => students.id),
    status: text().$type<EnrollmentStatus>().notNull(),
    plan: text().$type<'unico' | 'cuotas'>().notNull(),
    listPrice: integer().notNull(),
    deadline: text(),
    createdAt: text().notNull(),
    endedAt: text(),
  },
  (t) => [
    uniqueIndex('enrollments_active').on(t.commissionId, t.studentId).where(sql`status not in ('vencida','baja','cancelada')`),
    index('enrollments_commission').on(t.commissionId, t.status),
    index('enrollments_student').on(t.studentId),
    index('enrollments_status').on(t.status, t.deadline),
  ],
);

export const waitlist = sqliteTable(
  'waitlist',
  {
    id: id(),
    commissionId: text().notNull().references(() => commissions.id),
    studentId: text().notNull().references(() => students.id),
    plan: text().$type<'unico' | 'cuotas'>().notNull(),
    status: text().$type<'esperando' | 'promovida' | 'retirada'>().notNull().default('esperando'),
    createdAt: text().notNull(),
  },
  (t) => [
    uniqueIndex('waitlist_active').on(t.commissionId, t.studentId).where(sql`status = 'esperando'`),
    index('waitlist_commission').on(t.commissionId, t.status, t.createdAt),
    index('waitlist_student').on(t.studentId),
  ],
);

export const installments = sqliteTable(
  'installments',
  {
    id: id(),
    enrollmentId: text().notNull().references(() => enrollments.id),
    number: integer().notNull(),
    dueDate: text().notNull(),
    amount: integer().notNull(),
    annulledAt: text(),
    annulReason: text(),
  },
  (t) => [uniqueIndex('installments_number').on(t.enrollmentId, t.number), index('installments_due').on(t.dueDate)],
);

export const scholarships = sqliteTable(
  'scholarships',
  {
    enrollmentId: text().primaryKey().references(() => enrollments.id),
    commissionId: text().notNull().references(() => commissions.id),
    percent: integer().notNull(),
    reason: text().notNull(),
    grantedBy: text().notNull(),
    grantedAt: text().notNull(),
  },
  (t) => [index('scholarships_commission').on(t.commissionId)],
);

export const payments = sqliteTable(
  'payments',
  {
    id: id(),
    receipt: integer().notNull(),
    enrollmentId: text().notNull().references(() => enrollments.id),
    installmentId: text().notNull().references(() => installments.id),
    studentId: text().notNull().references(() => students.id),
    base: integer().notNull(),
    discount: integer().notNull(),
    surcharge: integer().notNull(),
    amount: integer().notNull(),
    method: text().$type<'efectivo' | 'transferencia' | 'nota_credito'>().notNull(),
    paidOn: text().notNull(),
    createdAt: text().notNull(),
    createdBy: text().notNull(),
  },
  (t) => [
    uniqueIndex('payments_receipt').on(t.receipt),
    index('payments_enrollment').on(t.enrollmentId),
    index('payments_installment').on(t.installmentId),
    index('payments_student').on(t.studentId),
    index('payments_date').on(t.paidOn, t.receipt),
  ],
);

export const paymentVoids = sqliteTable('payment_voids', {
  paymentId: text().primaryKey().references(() => payments.id),
  reason: text().notNull(),
  voidedBy: text().notNull(),
  voidedAt: text().notNull(),
});

export const creditNotes = sqliteTable(
  'credit_notes',
  {
    id: id(),
    studentId: text().notNull().references(() => students.id),
    enrollmentId: text().notNull().references(() => enrollments.id),
    amount: integer().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [uniqueIndex('credit_notes_enrollment').on(t.enrollmentId), index('credit_notes_student').on(t.studentId)],
);

export type Mark = 'presente' | 'ausente' | 'justificado';

export const attendance = sqliteTable(
  'attendance',
  {
    encounterId: text().notNull().references(() => encounters.id),
    enrollmentId: text().notNull().references(() => enrollments.id),
    value: text().$type<Mark>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.encounterId, t.enrollmentId] }), index('attendance_enrollment').on(t.enrollmentId)],
);

export const attendanceAdjustments = sqliteTable(
  'attendance_adjustments',
  {
    id: id(),
    encounterId: text().notNull().references(() => encounters.id),
    enrollmentId: text().notNull().references(() => enrollments.id),
    value: text().$type<Mark>().notNull(),
    proposalId: text().notNull(),
    createdAt: text().notNull(),
  },
  (t) => [index('adjustments_enrollment').on(t.enrollmentId, t.createdAt), index('adjustments_encounter').on(t.encounterId)],
);

export const deliveries = sqliteTable(
  'deliveries',
  {
    id: id(),
    enrollmentId: text().notNull().references(() => enrollments.id),
    attempt: integer().notNull(),
    link: text().notNull(),
    deliveredAt: text().notNull(),
  },
  (t) => [uniqueIndex('deliveries_attempt').on(t.enrollmentId, t.attempt)],
);

export const grades = sqliteTable('grades', {
  deliveryId: text().primaryKey().references(() => deliveries.id),
  result: text().$type<'aprobado' | 'rehacer' | 'desaprobado'>().notNull(),
  comment: text().notNull().default(''),
  redoUntil: text(),
  gradedBy: text().notNull(),
  gradedAt: text().notNull(),
});

export const levelRequests = sqliteTable(
  'level_requests',
  {
    id: id(),
    studentId: text().notNull().references(() => students.id),
    kind: text().$type<'estudios' | 'cortometraje'>().notNull(),
    detail: text().notNull(),
    status: text().$type<'pendiente' | 'aprobada' | 'rechazada'>().notNull().default('pendiente'),
    createdAt: text().notNull(),
    decidedBy: text(),
    decidedAt: text(),
    reason: text(),
  },
  (t) => [index('level_requests_student').on(t.studentId), index('level_requests_status').on(t.status, t.createdAt), index('level_requests_created').on(t.createdAt)],
);

export type CertSnapshot = {
  student: string; doc: string; workshop: string; commission: string; hours: number;
  modules: string[]; attendance: number; from: string; to: string; rule: CertRule;
};

export const certificates = sqliteTable(
  'certificates',
  {
    id: id(),
    code: text().notNull(),
    enrollmentId: text().notNull().references(() => enrollments.id),
    snapshot: text({ mode: 'json' }).$type<CertSnapshot>().notNull(),
    issuedAt: text().notNull(),
    issuedBy: text().notNull(),
  },
  (t) => [uniqueIndex('certificates_code').on(t.code), index('certificates_enrollment').on(t.enrollmentId), index('certificates_issued').on(t.issuedAt)],
);

export const certificateVoids = sqliteTable('certificate_voids', {
  certificateId: text().primaryKey().references(() => certificates.id),
  reason: text().notNull(),
  voidedBy: text().notNull(),
  voidedAt: text().notNull(),
});

export const screenings = sqliteTable(
  'screenings',
  {
    id: id(),
    season: text().notNull(),
    startsAt: text().notNull(),
    title: text().notNull(),
    capacity: integer().notNull(),
  },
  (t) => [index('screenings_start').on(t.startsAt)],
);

export const reservations = sqliteTable(
  'reservations',
  {
    id: id(),
    screeningId: text().notNull().references(() => screenings.id),
    studentId: text().notNull().references(() => students.id),
    createdAt: text().notNull(),
    cancelledAt: text(),
    attended: integer(),
  },
  (t) => [
    uniqueIndex('reservations_one').on(t.screeningId, t.studentId).where(sql`cancelled_at is null`),
    index('reservations_screening').on(t.screeningId),
    index('reservations_student').on(t.studentId),
  ],
);

export const revisions = sqliteTable('revisions', { entityId: text().primaryKey(), revision: integer().notNull() });

export const commands = sqliteTable(
  'commands',
  {
    id: id(),
    type: text().notNull(),
    entity: text().notNull(),
    entityId: text().notNull(),
    actor: text().notNull(),
    at: text().notNull(),
    expectedRevision: integer().notNull(),
    hash: text().notNull(),
    data: text().notNull(),
    status: text().$type<'aplicado' | 'rechazado'>().notNull(),
    result: text().notNull(),
  },
  (t) => [index('commands_at').on(t.at), index('commands_entity').on(t.entityId)],
);

export const events = sqliteTable(
  'events',
  {
    id: id(),
    commandId: text().notNull().references(() => commands.id),
    entityId: text().notNull(),
    revision: integer().notNull(),
    prevState: text().notNull(),
    newState: text().notNull(),
    effect: text().notNull(),
    reason: text().notNull().default(''),
    at: text().notNull(),
  },
  (t) => [uniqueIndex('events_revision').on(t.entityId, t.revision), index('events_command').on(t.commandId)],
);

export const proposals = sqliteTable(
  'proposals',
  {
    id: id(),
    entityId: text().notNull(),
    enrollmentId: text().notNull().references(() => enrollments.id),
    baseRevision: integer().notNull(),
    value: text().$type<Mark>().notNull(),
    reason: text().notNull(),
    createdBy: text().notNull(),
    createdAt: text().notNull(),
    status: text().$type<'pendiente' | 'aprobada' | 'rechazada'>().notNull().default('pendiente'),
    decidedBy: text(),
    decidedAt: text(),
    decisionReason: text(),
  },
  (t) => [index('proposals_created').on(t.createdAt), index('proposals_enrollment').on(t.enrollmentId), index('proposals_status').on(t.status)],
);

/** `reset` = 1 solo dentro de la transacción que reinicia los datos de ejemplo (vista previa). */
export const flags = sqliteTable('flags', { id: id(), value: integer().notNull() });
