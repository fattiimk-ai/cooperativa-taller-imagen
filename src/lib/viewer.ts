// Quién está mirando: la sesión más su rol en la tabla de perfiles. El rol nunca llega desde el navegador.
import { eq } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { cache } from 'react';

import { db } from '@/db';
import { associates, profiles } from '@/db/schema';
import type { Ctx, DB, Role } from '@/domain/types';
import { isAdmin } from '@/lib/admin';
import { currentSession } from '@/lib/auth';

export const getViewer = cache(async () => {
  const session = await currentSession();
  if (!session) return null;
  const [[profile], [associate]] = await Promise.all([
    db.select().from(profiles).where(eq(profiles.userId, session.user.id)),
    db.select().from(associates).where(eq(associates.userId, session.user.id)),
  ]);
  // la persona dueña de la app siempre entra como coordinación
  const role: Role = isAdmin(session.user) ? 'coordinacion' : (profile?.role ?? 'alumno');
  return { userId: session.user.id, name: session.user.name ?? session.user.email, role, associateId: associate?.id ?? null };
});

export const toCtx = (v: { userId: string; role: Role; associateId: string | null }): Ctx => ({
  db: db as unknown as DB, now: new Date(), userId: v.userId, role: v.role, associateId: v.associateId,
});

/** Para páginas privadas: sin sesión → ingreso; con otro rol → inicio. */
export async function requireRole(...roles: Role[]) {
  const viewer = await getViewer();
  if (!viewer) redirect('/login');
  if (!roles.includes(viewer.role)) redirect('/');
  return viewer;
}
