import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { BatchItem } from 'drizzle-orm/batch';

import type * as schema from '@/db/schema';

/** La base de la app (o la de pruebas en memoria). `batch` es la transacción: todo o nada. */
export type DB = BaseSQLiteDatabase<'async', unknown, typeof schema> & {
  batch(items: [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]): Promise<unknown>;
};
export type Role = 'coordinacion' | 'administracion' | 'docente' | 'alumno';
export type Ctx = { db: DB; now: Date; userId: string; role: Role; associateId?: string | null };
export type Result = { ok: boolean; message: string; code?: string; ref?: string };
