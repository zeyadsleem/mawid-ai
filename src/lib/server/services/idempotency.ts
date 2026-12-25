/**
 * Idempotency + CAS result plumbing for dashboard mutations
 * (extended concurrency audit 2026-12-25).
 *
 * Contract for every mutation that takes a client key:
 * - The key record is written in the SAME D1 batch as the mutation and its
 *   audit row, guarded so it only lands when the mutation actually claimed.
 * - Retry with same key + same payload fingerprint → replay of the stored
 *   result, zero second effect (lost-response safe).
 * - Same key + different fingerprint → `idempotency_conflict` (409), never
 *   a silent old result and never a second effect.
 * - CAS updates additionally condition on `version = expectedVersion` in
 *   the UPDATE itself; a stale tab gets `stale` (409) and its key is NOT
 *   burned, so it can reload and retry the same intent.
 *
 * Callers that omit a key get a server-generated one (no replay protection
 * across retries — same documented stance as REST bookings before they
 * required a key). All UI callers pass a per-intent key.
 */
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';

export type MutationResult<T> =
	| { ok: true; value: T; replayed: boolean }
	| { ok: false; error: 'idempotency_conflict' | 'stale' | 'not_found' | 'duplicate' };

export interface MutationOpts {
	idempotencyKey?: string;
	/** CAS precondition; excluded from the payload fingerprint. */
	expectedVersion?: number;
}

/** Stable JSON (sorted keys) so fingerprinting is order-independent. */
function canonical(value: unknown): string {
	if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
	if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
	const entries = Object.entries(value as Record<string, unknown>)
		.filter(([, v]) => v !== undefined)
		.sort(([a], [b]) => (a < b ? -1 : 1));
	return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

export async function fingerprintOf(operation: string, payload: unknown): Promise<string> {
	const digest = await crypto.subtle.digest(
		'SHA-256',
		new TextEncoder().encode(`${operation}\n${canonical(payload)}`)
	);
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface IdempotencyClaim {
	key: string;
	operation: string;
	fingerprint: string;
}

/** Resolve opts into a claim (generating a key when the caller omitted one). */
export async function claimFor(
	operation: string,
	payload: unknown,
	opts?: MutationOpts
): Promise<IdempotencyClaim> {
	return {
		key: opts?.idempotencyKey?.trim() || crypto.randomUUID(),
		operation,
		fingerprint: await fingerprintOf(operation, payload)
	};
}

type ReplayCheck<T> =
	| { state: 'none' }
	| { state: 'replay'; result: MutationResult<T> }
	| { state: 'conflict'; result: MutationResult<T> };

/** Fast-path / post-race check: has this key already completed? */
export async function checkReplay<T>(
	db: Db,
	businessId: string,
	claim: IdempotencyClaim
): Promise<ReplayCheck<T>> {
	const [row] = await db
		.select()
		.from(s.idempotencyKeys)
		.where(and(eq(s.idempotencyKeys.businessId, businessId), eq(s.idempotencyKeys.key, claim.key)))
		.limit(1);
	if (!row) return { state: 'none' };
	if (row.fingerprint !== claim.fingerprint)
		return { state: 'conflict', result: { ok: false, error: 'idempotency_conflict' } };
	return {
		state: 'replay',
		result: { ok: true, value: JSON.parse(row.result) as T, replayed: true }
	};
}

/**
 * Batched key-record insert, guarded by `guard` (a SQL boolean that is only
 * true when this request won the mutation claim, e.g. EXISTS of the new row
 * or of the audit row). ON CONFLICT DO NOTHING: a concurrent twin that
 * already recorded the key makes this a no-op, and the caller then replays
 * via checkReplay.
 */
export function keyRecordInsert(
	db: Db,
	businessId: string,
	claim: IdempotencyClaim,
	result: unknown,
	guard: SQL
) {
	return insertSelect(
		db,
		s.idempotencyKeys,
		sql`
			SELECT ${crypto.randomUUID()}, ${businessId}, ${claim.key}, ${claim.operation},
				${claim.fingerprint}, ${JSON.stringify(result)}, ${Date.now()}
			WHERE ${guard}
		`
	).onConflictDoNothing({
		target: [s.idempotencyKeys.businessId, s.idempotencyKeys.key]
	});
}

/**
 * Same, but the stored result JSON is built by SQL inside the batch (e.g.
 * json_object with the row's post-bump version), so a concurrent twin
 * replaying immediately reads ground truth, not a placeholder.
 */
export function keyRecordInsertSql(
	db: Db,
	businessId: string,
	claim: IdempotencyClaim,
	resultSql: SQL,
	guard: SQL
) {
	return insertSelect(
		db,
		s.idempotencyKeys,
		sql`
			SELECT ${crypto.randomUUID()}, ${businessId}, ${claim.key}, ${claim.operation},
				${claim.fingerprint}, ${resultSql}, ${Date.now()}
			WHERE ${guard}
		`
	).onConflictDoNothing({
		target: [s.idempotencyKeys.businessId, s.idempotencyKeys.key]
	});
}

/** Guard fragment: this key has not completed yet (blocks twin mutations). */
export function keyUnused(businessId: string, claim: IdempotencyClaim): SQL {
	return sql`NOT EXISTS (
		SELECT 1 FROM idempotency_keys
		WHERE business_id = ${businessId} AND key = ${claim.key}
	)`;
}

/** Guard fragment: the audit row of this claim landed (mutation won). */
export function auditLanded(auditId: string): SQL {
	return sql`EXISTS (SELECT 1 FROM audit_log WHERE id = ${auditId})`;
}

/**
 * Audit-row insert for a batched mutation, with a predetermined id so the
 * key record can guard on it. `guard` decides whether the audit row lands
 * (typically changes() > 0 of the preceding mutation statement, or EXISTS
 * of the created row). Details/entity are plain values; for state-dependent
 * text (activated vs deactivated) pass a SQL expression via `actionSql`.
 */
export function auditInsert(
	db: Db,
	businessId: string,
	actor: string,
	action: string,
	entity: string,
	entityId: string,
	details: string,
	guard: SQL,
	auditId: string = crypto.randomUUID()
) {
	return {
		auditId,
		statement: insertSelect(
			db,
			s.auditLog,
			sql`
				SELECT ${auditId}, ${businessId}, ${actor}, ${action}, ${entity},
					${entityId}, ${details}, ${Date.now()}
				WHERE ${guard}
			`
		)
	};
}
