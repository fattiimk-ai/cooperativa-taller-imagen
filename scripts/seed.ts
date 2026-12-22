import { hashPassword } from 'better-auth/crypto';

import { db } from '@/db';
import { workshops } from '@/db/schema';
import { DEMO_PASSWORD, seedStatements } from '@/domain/seed';
import type { DB } from '@/domain/types';

async function main() {
  if (process.env.TOTALUM_ENV !== 'dev') throw new Error('seed: solo en la base de desarrollo');
  // `--reiniciar` vuelve a cargar los datos de ejemplo (solo desarrollo)
  if (!process.argv.includes("--reiniciar") && (await db.select().from(workshops).limit(1)).length) return console.log("ya hay datos");
  const d = db as unknown as DB;
  await d.batch(seedStatements(d, new Date(), await hashPassword(DEMO_PASSWORD)) as Parameters<DB['batch']>[0]);
  console.log('datos de ejemplo cargados');
}
void main();
