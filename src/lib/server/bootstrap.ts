import { eq, sql } from 'drizzle-orm';
import { getDb } from './db';
import * as s from './db/schema';
import { getEnv } from './env';
import { getAuth } from './auth';
import { seedDemo, DEMO_EMAIL, DEMO_PASSWORD, DEMO_SLUG } from './seed';
import { upgradeConcurrencySchema } from './db/upgrade';
// The generated Drizzle migration, bundled so a fresh database (local SQLite
// file or a brand-new D1) can self-provision on first request. On Cloudflare,
// Alchemy also applies migrations at deploy time; this is the safety net that
// makes the free-tier demo work with zero manual steps.
import migrationSql from '../../../migrations/0000_pale_leech.sql?raw';

let ready: Promise<void> | null = null;
let failures = 0;
let retryNotBefore = 0;
let lastError: unknown = null;

/**
 * Idempotent first-request bootstrap:
 * 1. create tables if the database is empty,
 * 2. seed the demo workspace (unless SEED_DEMO=false).
 * Runs once per isolate/process. On failure a circuit-breaker applies:
 * requests during the cooldown fail fast with the cached error instead of
 * every request re-running the full bootstrap (retry-storm against a sick
 * D1). Cooldown backs off exponentially with jitter, capped at 30s.
 */
export function ensureReady(): Promise<void> {
	if (!ready) {
		if (Date.now() < retryNotBefore) return Promise.reject(lastError);
		ready = bootstrap()
			.then(() => {
				failures = 0;
				retryNotBefore = 0;
				lastError = null;
			})
			.catch((error) => {
				ready = null;
				failures += 1;
				lastError = error;
				const backoff = Math.min(30_000, 1000 * 2 ** Math.min(failures - 1, 5));
				retryNotBefore = Date.now() + backoff + Math.random() * 250;
				console.error('[mawid] bootstrap failed', error);
				throw error;
			});
	}
	return ready;
}

async function bootstrap() {
	const db = getDb();
	const tables = await db.all<{ name: string }>(
		sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'businesses'`
	);
	if (!tables.length) {
		for (const statement of migrationSql.split('--> statement-breakpoint')) {
			const trimmed = statement.trim();
			if (trimmed) await db.run(sql.raw(trimmed));
		}
	}

	await upgradeConcurrencySchema(db);

	if (getEnv().SEED_DEMO === 'false') return;

	const [existing] = await db
		.select({ id: s.businesses.id, ownerId: s.businesses.ownerId })
		.from(s.businesses)
		.where(eq(s.businesses.slug, DEMO_SLUG))
		.limit(1);
	if (existing) {
		// A previous bootstrap may have died mid-seed; reseed if incomplete.
		const appts = await db
			.select({ id: s.appointments.id })
			.from(s.appointments)
			.where(eq(s.appointments.businessId, existing.id))
			.limit(1);
		if (appts.length) return;
		await seedDemo(db, existing.ownerId, true);
		return;
	}

	let [demoUser] = await db.select().from(s.user).where(eq(s.user.email, DEMO_EMAIL)).limit(1);
	if (!demoUser) {
		try {
			await getAuth().api.signUpEmail({
				body: { name: 'زياد — حساب تجريبي', email: DEMO_EMAIL, password: DEMO_PASSWORD }
			});
		} catch {
			// Concurrent isolate may have created it first; re-read below.
		}
		[demoUser] = await db.select().from(s.user).where(eq(s.user.email, DEMO_EMAIL)).limit(1);
	}
	if (!demoUser) throw new Error('Failed to create demo user');
	await seedDemo(db, demoUser.id);
}
