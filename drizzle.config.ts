import { defineConfig } from 'drizzle-kit';

/**
 * One SQLite schema → two targets:
 * - local: libSQL file (DATABASE_URL=file:./local.db)
 * - production: Cloudflare D1 (apply the same generated SQL with
 *   `wrangler d1 migrations apply` or via Alchemy — see README).
 */
export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './migrations',
	dialect: 'sqlite',
	dbCredentials: {
		url: process.env.DATABASE_URL ?? 'file:./local.db'
	}
});
