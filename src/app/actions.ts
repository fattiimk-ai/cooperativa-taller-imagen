'use server';

import { hashPassword } from 'better-auth/crypto';
import { revalidatePath } from 'next/cache';

import { execute, expireStale } from '@/domain/ops';
import { DEMO_PASSWORD, seedStatements } from '@/domain/seed';
import type { DB, Result } from '@/domain/types';
import { getViewer, toCtx } from '@/lib/viewer';

export async function runAction(type: string, commandId: string, revision: number | null, data: Record<string, unknown>): Promise<Result> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, code: 'SIN_SESION', message: 'Ingresá a tu cuenta para continuar.' };
  try {
    const result = await execute(toCtx(viewer), String(type), String(commandId), revision ?? undefined, data);
    console.log('comando', type, result.ok ? 'aplicado' : (result.code ?? 'rechazado'));
    if (result.ok) revalidatePath('/', 'layout');
    return result;
  } catch (err) {
    console.error('comando sin respuesta', type, err);
    return { ok: false, code: 'ERROR', message: 'No pudimos guardar. No se cambió nada; volvé a intentar en un momento.' };
  }
}

/** Al abrir un panel: vence las preinscripciones sin pago y ofrece el lugar a la lista de espera. */
export async function expireOnOpen(): Promise<number> {
  const viewer = await getViewer();
  if (!viewer) return 0;
  const expired = await expireStale(toCtx(viewer));
  if (expired) revalidatePath('/', 'layout');
  return expired;
}

/** Solo coordinación y solo en la vista previa: nunca sobre la web publicada. */
export async function resetDemo(): Promise<Result> {
  const viewer = await getViewer();
  if (viewer?.role !== 'coordinacion' || process.env.TOTALUM_ENV !== 'dev') return { ok: false, message: 'No disponible.' };
  const d = toCtx(viewer).db;
  await d.batch(seedStatements(d, new Date(), await hashPassword(DEMO_PASSWORD)) as Parameters<DB['batch']>[0]);
  console.log('datos de ejemplo reiniciados');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Datos de ejemplo reiniciados.' };
}
