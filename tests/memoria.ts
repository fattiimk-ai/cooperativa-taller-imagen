// Base SQLite en memoria con los mismos archivos SQL (tablas y disparadores) que la app. `batch` = transacción.
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/sqlite-proxy';

import * as schema from '@/db/schema';
import type { DB } from '@/domain/types';

export function memoryDb() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync('drizzle').filter((x) => x.endsWith('.sql')).sort()) {
    for (const stmt of readFileSync(`drizzle/${f}`, 'utf8').split('--> statement-breakpoint')) if (stmt.trim()) sqlite.exec(stmt);
  }
  const run = (query: string, params: unknown[], method: string) => {
    const st = sqlite.prepare(query);
    st.setReturnArrays(true);
    if (method === 'run') {
      st.run(...(params as SQLInputValue[]));
      return { rows: [] as unknown[] };
    }
    const rows = st.all(...(params as SQLInputValue[])) as unknown as unknown[][];
    return { rows: (method === 'get' ? rows[0] : rows) as unknown[] };
  };
  const db = drizzle(
    async (q, p, m) => run(q, p, m),
    async (queries) => {
      sqlite.exec('BEGIN');
      try {
        const out = queries.map((x) => run(x.sql, x.params, x.method));
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    },
    { schema, casing: 'snake_case' },
  );
  return { db: db as unknown as DB, sqlite };
}
