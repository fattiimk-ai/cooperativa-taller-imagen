// Toda escritura de negocio es un comando: id, actor, revisión esperada y datos. Comando, escrituras y evento van en
// una sola transacción; los disparadores de la base rechazan lo que rompa una regla y revierten todo.
import { eq } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';

import * as s from '@/db/schema';
import type { Ctx, Result } from './types';

export class Rule extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? MESSAGES[code] ?? code);
  }
}

export const MESSAGES: Record<string, string> = {
  SIN_CUPO: 'Ese lugar se ocupó recién. Podés anotarte en la lista de espera.',
  CUPO_MENOR: 'El cupo no puede quedar por debajo de las inscripciones que ya ocupan lugar.',
  REQUIERE_NIVEL_1: 'Para el Nivel 2 necesitás el Nivel 1 aprobado o una solicitud de experiencia aprobada por coordinación.',
  TOPE_BECAS: 'Esta comisión ya tiene 2 becas. No se puede asignar otra.',
  CUOTA_PAGADA: 'Esa cuota ya está pagada. Actualizá los datos para ver el recibo.',
  SIN_SALDO_CREDITO: 'El saldo de notas de crédito no alcanza. Elegí otro medio de pago.',
  YA_CERTIFICADO: 'Esta cursada ya tiene un certificado vigente.',
  SALA_LLENA: 'La función se completó recién. Probá con otro viernes.',
  REVISION: 'Alguien modificó estos datos mientras los mirabas. Actualizá los datos y volvé a intentar.',
  INMUTABLE: 'Un registro confirmado no se borra ni se reescribe: corregilo con una anulación o un ajuste.',
  ID_REUTILIZADO: 'Ese envío ya se usó con otros datos. Actualizá la pantalla y volvé a intentar.',
  SIN_PERMISO: 'Tu cuenta no tiene permiso para hacer esto.',
  ERROR: 'No pudimos guardar. No se cambió nada; volvé a intentar en un momento.',
};

export type Plan = {
  writes: BatchItem<'sqlite'>[];
  prev: string;
  next: string;
  effect: string;
  reason?: string;
  message: string;
  ref?: string;
};
export type Command = { id: string; type: string; entity: string; entityId: string; expected?: number; data: unknown };

export async function sha(value: unknown) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function revisionOf(ctx: Pick<Ctx, 'db'>, entityId: string) {
  const [row] = await ctx.db.select().from(s.revisions).where(eq(s.revisions.entityId, entityId));
  return row?.revision ?? 0;
}

/** El código de la regla que rechazó la transacción, sacado del error de la base. */
function codeOf(err: unknown): string {
  if (err instanceof Rule) return err.code;
  let text = '';
  for (let e: unknown = err; e; e = (e as { cause?: unknown }).cause) text += ` ${String(e)}`;
  const hit = Object.keys(MESSAGES).find((k) => k !== 'ERROR' && text.includes(k));
  if (hit) return hit;
  if (text.includes('UNIQUE constraint failed: events')) return 'REVISION';
  if (text.includes('UNIQUE constraint failed')) return 'DUPLICADO';
  console.error('comando fallido', text.slice(0, 600));
  return 'ERROR';
}

/** Mismo id y mismos datos: el resultado guardado. Mismo id con otros datos: conflicto, sin escrituras. */
export async function runCommand(ctx: Ctx, cmd: Command, plan: (revision: number) => Promise<Plan | Result>): Promise<Result> {
  const hash = await sha([cmd.type, cmd.entityId, cmd.data, ctx.userId]);
  const stored = async (): Promise<Result | null> => {
    const [prev] = await ctx.db.select().from(s.commands).where(eq(s.commands.id, cmd.id));
    if (!prev) return null;
    if (prev.hash !== hash) return { ok: false, code: 'ID_REUTILIZADO', message: MESSAGES.ID_REUTILIZADO! };
    return JSON.parse(prev.result) as Result;
  };
  const before = await stored();
  if (before) return before;
  const revision = await revisionOf(ctx, cmd.entityId);
  const base = {
    id: cmd.id, type: cmd.type, entity: cmd.entity, entityId: cmd.entityId, actor: ctx.userId,
    at: ctx.now.toISOString(), hash, data: JSON.stringify(cmd.data),
  };
  try {
    if (cmd.expected !== undefined && cmd.expected !== revision) throw new Rule('REVISION');
    const p = await plan(revision);
    if (!('writes' in p)) return p; // nada que hacer (ya estaba hecho): no se duplica
    const result: Result = { ok: true, message: p.message, ref: p.ref };
    await ctx.db.batch([
      ctx.db.insert(s.commands).values({ ...base, expectedRevision: revision, status: 'aplicado', result: JSON.stringify(result) }),
      ...p.writes,
      ctx.db.insert(s.events).values({
        id: `ev-${cmd.id}`, commandId: cmd.id, entityId: cmd.entityId, revision: revision + 1,
        prevState: p.prev, newState: p.next, effect: p.effect, reason: p.reason ?? '', at: ctx.now.toISOString(),
      }),
    ]);
    return result;
  } catch (err) {
    const again = await stored(); // el mismo envío llegó dos veces o se perdió la respuesta
    if (again) return again;
    const code = codeOf(err);
    const message = err instanceof Rule ? err.message : code === 'DUPLICADO' ? 'Ese registro ya existe.' : (MESSAGES[code] ?? MESSAGES.ERROR!);
    const result: Result = { ok: false, code, message };
    // un fallo técnico no se guarda, para que se pueda reintentar el mismo envío
    if (code !== 'ERROR') {
      await ctx.db.insert(s.commands).values({ ...base, expectedRevision: cmd.expected ?? revision, status: 'rechazado', result: JSON.stringify(result) }).onConflictDoNothing();
    }
    return result;
  }
}
