import { createClient } from '@libsql/client';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Apply generated SQL migrations to the local SQLite file (idempotent-ish for dev). */
const url = process.env.DATABASE_URL ?? 'file:./local.db';
const client = createClient({ url });
const dir = join(process.cwd(), 'migrations');
const files = readdirSync(dir)
	.filter((f) => f.endsWith('.sql'))
	.sort();

await client.execute(
	`CREATE TABLE IF NOT EXISTS _mawid_migrations (name TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)`
);
for (const file of files) {
	const done = await client.execute({
		sql: 'SELECT name FROM _mawid_migrations WHERE name = ?',
		args: [file]
	});
	if (done.rows.length) {
		console.log(`skip ${file}`);
		continue;
	}
	const sql = readFileSync(join(dir, file), 'utf8');
	await client.executeMultiple(sql);
	await client.execute({
		sql: 'INSERT INTO _mawid_migrations (name, applied_at) VALUES (?, ?)',
		args: [file, Date.now()]
	});
	console.log(`applied ${file}`);
}
console.log('Local database is up to date:', url);
