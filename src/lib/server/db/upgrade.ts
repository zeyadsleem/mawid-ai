/**
 * Idempotent schema upgrade for the concurrency invariants (2026-12-24),
 * applied by bootstrap on every boot to databases created before them.
 * Kept in its own module (domain + db only) so the test-suite can prove
 * the old-schema upgrade without pulling in auth/env.
 */
import { eq, sql } from 'drizzle-orm';
import * as s from './schema';
import { normalizePhone } from '../../domain/booking';
import type { Db } from './index';

async function tableColumns(db: Db, table: string): Promise<Set<string>> {
	const rows = await db.all<{ name: string }>(sql.raw(`PRAGMA table_info(${table})`));
	return new Set(rows.map((r) => r.name));
}

/**
 * Idempotent upgrade for the concurrency invariants (2026-12-24), applied
 * to databases created before them: clients.phone_normalized backfilled,
 * duplicate clients merged into the oldest row (appointments repointed),
 * appointments idempotency columns, and the unique indexes that make the
 * atomic claims enforceable. Guarded ALTERs + IF NOT EXISTS indexes make
 * every later boot a no-op.
 */
export async function upgradeConcurrencySchema(db: Db): Promise<void> {
	const clientCols = await tableColumns(db, 'clients');
	if (!clientCols.has('phone_normalized')) {
		await db.run(sql`ALTER TABLE clients ADD COLUMN phone_normalized text NOT NULL DEFAULT ''`);
	}
	const appointmentCols = await tableColumns(db, 'appointments');
	if (!appointmentCols.has('idempotency_key')) {
		await db.run(sql`ALTER TABLE appointments ADD COLUMN idempotency_key text`);
	}
	if (!appointmentCols.has('idempotency_fingerprint')) {
		await db.run(sql`ALTER TABLE appointments ADD COLUMN idempotency_fingerprint text`);
	}

	const unnormalized = await db.all<{ id: string; phone: string }>(
		sql`SELECT id, phone FROM clients WHERE phone_normalized = ''`
	);
	for (const row of unnormalized) {
		await db.run(
			sql`UPDATE clients SET phone_normalized = ${normalizePhone(row.phone) || row.phone} WHERE id = ${row.id}`
		);
	}

	const dupGroups = await db.all<{ business_id: string; phone_normalized: string }>(
		sql`SELECT business_id, phone_normalized FROM clients
			GROUP BY business_id, phone_normalized HAVING COUNT(*) > 1`
	);
	for (const group of dupGroups) {
		const rows = await db.all<{ id: string }>(
			sql`SELECT id FROM clients
				WHERE business_id = ${group.business_id} AND phone_normalized = ${group.phone_normalized}
				ORDER BY created_at ASC, id ASC`
		);
		const [canonical, ...duplicates] = rows;
		if (!canonical || duplicates.length === 0) continue;
		// Builders, not raw sql: D1 batch cannot prepare raw queries (db/batch).
		await db.batch(
			duplicates.flatMap((dup) => [
				db
					.update(s.appointments)
					.set({ clientId: canonical.id })
					.where(eq(s.appointments.clientId, dup.id)),
				db.delete(s.clients).where(eq(s.clients.id, dup.id))
			]) as never
		);
	}

	await db.run(
		sql`DELETE FROM working_hours WHERE staff_id IS NULL AND rowid NOT IN (
			SELECT MAX(rowid) FROM working_hours WHERE staff_id IS NULL
			GROUP BY business_id, day_of_week
		)`
	);
	await db.run(
		sql`DELETE FROM working_hours WHERE staff_id IS NOT NULL AND rowid NOT IN (
			SELECT MAX(rowid) FROM working_hours WHERE staff_id IS NOT NULL
			GROUP BY business_id, staff_id, day_of_week
		)`
	);

	await db.run(
		sql`CREATE UNIQUE INDEX IF NOT EXISTS clients_business_phone_normalized_idx
			ON clients (business_id, phone_normalized)`
	);
	await db.run(
		sql`CREATE UNIQUE INDEX IF NOT EXISTS appointments_business_idempotency_idx
			ON appointments (business_id, idempotency_key)`
	);
	await db.run(
		sql`CREATE UNIQUE INDEX IF NOT EXISTS working_hours_business_day_idx
			ON working_hours (business_id, day_of_week) WHERE staff_id IS NULL`
	);
	await db.run(
		sql`CREATE UNIQUE INDEX IF NOT EXISTS working_hours_staff_day_idx
			ON working_hours (business_id, staff_id, day_of_week) WHERE staff_id IS NOT NULL`
	);
	await db.run(sql`DROP INDEX IF EXISTS clients_business_phone_idx`);

	// --- Extended concurrency (2026-12-25): version/CAS columns,
	// idempotency records, rate-limit buckets, chat message dedupe. ---
	const versioned: [string, string][] = [
		['businesses', 'version'],
		['businesses', 'hours_version'],
		['services', 'version'],
		['staff', 'version'],
		['clients', 'version'],
		['conversations', 'version'],
		['reminder_rules', 'version'],
		['webhooks', 'version']
	];
	const colsByTable = new Map<string, Set<string>>();
	for (const [table, column] of versioned) {
		if (!colsByTable.has(table)) colsByTable.set(table, await tableColumns(db, table));
		if (!colsByTable.get(table)!.has(column)) {
			await db.run(sql.raw(`ALTER TABLE ${table} ADD COLUMN ${column} integer NOT NULL DEFAULT 1`));
			colsByTable.get(table)!.add(column);
		}
	}
	const messageCols = await tableColumns(db, 'messages');
	if (!messageCols.has('client_message_id')) {
		await db.run(sql`ALTER TABLE messages ADD COLUMN client_message_id text`);
	}
	await db.run(
		sql`CREATE UNIQUE INDEX IF NOT EXISTS messages_conversation_client_msg_idx
			ON messages (conversation_id, client_message_id)`
	);
	await db.run(
		sql`CREATE TABLE IF NOT EXISTS idempotency_keys (
			id text PRIMARY KEY NOT NULL,
			business_id text NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
			key text NOT NULL,
			operation text NOT NULL,
			fingerprint text NOT NULL,
			result text NOT NULL DEFAULT '{}',
			created_at integer NOT NULL
		)`
	);
	await db.run(
		sql`CREATE UNIQUE INDEX IF NOT EXISTS idempotency_keys_business_key_idx
			ON idempotency_keys (business_id, key)`
	);
	await db.run(
		sql`CREATE INDEX IF NOT EXISTS idempotency_keys_created_idx ON idempotency_keys (created_at)`
	);
	await db.run(
		sql`CREATE TABLE IF NOT EXISTS rate_limits (
			bucket text PRIMARY KEY NOT NULL,
			count integer NOT NULL DEFAULT 0,
			expires_at integer NOT NULL
		)`
	);
	await db.run(sql`CREATE INDEX IF NOT EXISTS rate_limits_expires_idx ON rate_limits (expires_at)`);
	// Bounded TTL cleanup on boot (once per isolate): idempotency records
	// live 7 days — far beyond any legitimate retry window — and expired
	// rate-limit buckets are dead weight.
	await db.run(
		sql`DELETE FROM idempotency_keys WHERE created_at < ${Date.now() - 7 * 24 * 3_600_000}`
	);
	await db.run(sql`DELETE FROM rate_limits WHERE expires_at < ${Date.now()}`);
}
