import { createClient } from '@libsql/client';
import { drizzle as drizzleLibsql, type LibSQLDatabase } from 'drizzle-orm/libsql';
import { drizzle as drizzleD1 } from 'drizzle-orm/d1';
import * as schema from './schema';
import { getEnv } from '../env';

export type Db = LibSQLDatabase<typeof schema>;

let localDb: Db | null = null;

/**
 * One Drizzle instance, two runtimes:
 * - Cloudflare Workers: the D1 binding (`env.DB` from `cloudflare:workers`,
 *   registered by hooks.server.ts) provisioned by Alchemy.
 * - Local dev / demo / tests: a libSQL/SQLite file, so the app runs anywhere
 *   with zero Cloudflare credentials.
 * Both speak the same SQLite dialect and share one schema + migration set.
 */
export function getDb(platform?: App.Platform | null): Db {
	const d1 = platform?.env?.DB ?? getEnv().DB;
	if (d1) {
		// D1 and libSQL drivers expose the same query surface for our schema.
		return drizzleD1(d1, { schema }) as unknown as Db;
	}
	if (!localDb) {
		const url = getEnv().DATABASE_URL ?? 'file:./local.db';
		localDb = drizzleLibsql(createClient({ url }), { schema });
	}
	return localDb;
}

export { schema };
