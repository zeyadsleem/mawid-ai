import type { SQL } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import type { Db } from './index';

/**
 * Guarded INSERT … SELECT for use inside db.batch().
 *
 * Why not db.run(sql`INSERT … SELECT …`)? Drizzle's D1 batch
 * implementation calls preparedQuery.stmt.bind(...) for parameterized
 * statements, and raw SQLiteRaw queries have no stmt — they crash on
 * Cloudflare D1 with "Cannot read properties of undefined (reading
 * 'bind')" even though libSQL accepts them locally (found live
 * 2026-12-24). Insert/update query builders prepare properly on both
 * drivers, so every batched write in the services goes through builders.
 *
 * The SELECT must return every table column, in schema order (the insert
 * builder emits the full column list).
 */
export function insertSelect(db: Db, table: SQLiteTable, select: SQL) {
	return db.insert(table).select(select);
}
