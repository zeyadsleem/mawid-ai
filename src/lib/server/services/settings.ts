/** Settings service: profile, members, API keys (hash-only storage), audit. */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import type { CreatedRef, UpdatedRef } from './catalog';
import {
	auditInsert,
	auditLanded,
	checkReplay,
	claimFor,
	keyRecordInsert,
	keyRecordInsertSql,
	keyUnused,
	type MutationOpts,
	type MutationResult
} from './idempotency';

export async function settingsData(db: Db, businessId: string) {
	const [memberRows, keyRows, auditRows] = await Promise.all([
		db
			.select({ member: s.members, user: s.user })
			.from(s.members)
			.innerJoin(s.user, eq(s.members.userId, s.user.id))
			.where(eq(s.members.businessId, businessId))
			.orderBy(asc(s.members.createdAt)),
		db
			.select()
			.from(s.apiKeys)
			.where(eq(s.apiKeys.businessId, businessId))
			.orderBy(desc(s.apiKeys.createdAt)),
		db
			.select()
			.from(s.auditLog)
			.where(eq(s.auditLog.businessId, businessId))
			.orderBy(desc(s.auditLog.createdAt))
			.limit(15)
	]);
	return { memberRows, keyRows, auditRows };
}

/**
 * CAS profile update: a stale settings tab gets `stale` instead of
 * overwriting a newer save; the winning save's retry replays via its key.
 */
export async function updateProfile(
	db: Db,
	businessId: string,
	actor: string,
	data: Record<string, unknown> & { name: string },
	opts?: MutationOpts
): Promise<MutationResult<UpdatedRef>> {
	const claim = await claimFor('profile.update', data, opts);
	const prior = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const expected = opts?.expectedVersion;
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'business.updated',
		'business',
		businessId,
		data.name,
		sql`changes() > 0`
	);
	const results = (await db.batch([
		db
			.update(s.businesses)
			.set({ ...data, version: sql`version + 1` } as never)
			.where(
				sql`id = ${businessId}
					${expected !== undefined ? sql`AND version = ${expected}` : sql``}
					AND ${keyUnused(businessId, claim)}`
			)
			.returning({ version: s.businesses.version }),
		audit.statement,
		keyRecordInsertSql(
			db,
			businessId,
			claim,
			sql`json_object('id', ${businessId}, 'version',
				(SELECT version FROM businesses WHERE id = ${businessId}))`,
			auditLanded(audit.auditId)
		)
	] as never)) as unknown[];
	const updated = results[0] as { version: number }[];
	if (updated.length)
		return {
			ok: true,
			value: { id: businessId, version: updated[0].version },
			replayed: false
		};
	const twin = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'stale' };
}

async function sha256Hex(input: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomKey(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	const b64 = btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
	return `mwd_live_${b64}`;
}

export interface ApiKeyCreated {
	id: string;
	prefix: string;
	name: string;
}

/**
 * Returns plaintext exactly once; only its SHA-256 hash is stored. With a
 * client idempotency key a double-tap/retry creates ONE key: the replay
 * returns the original id/prefix with `plaintext: null` (it cannot be
 * shown again — delete and recreate if it was lost).
 */
export async function createApiKey(
	db: Db,
	businessId: string,
	actor: string,
	name: string,
	opts?: MutationOpts
): Promise<MutationResult<ApiKeyCreated & { plaintext: string | null }>> {
	const claim = await claimFor('api_key.create', { name }, opts);
	const prior = await checkReplay<ApiKeyCreated>(db, businessId, claim);
	if (prior.state === 'conflict')
		return prior.result as MutationResult<ApiKeyCreated & { plaintext: string | null }>;
	if (prior.state === 'replay' && prior.result.ok)
		return {
			ok: true,
			value: { ...prior.result.value, plaintext: null },
			replayed: true
		};
	const plaintext = randomKey();
	const id = crypto.randomUUID();
	const prefix = plaintext.slice(0, 16);
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'api_key.created',
		'api_key',
		id,
		name,
		sql`EXISTS (SELECT 1 FROM api_keys WHERE id = ${id})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.apiKeys,
			sql`
				SELECT ${id}, ${businessId}, ${name}, ${await sha256Hex(plaintext)}, ${prefix},
					NULL, ${Date.now()}
				WHERE ${keyUnused(businessId, claim)}
			`
		).returning({ id: s.apiKeys.id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id, prefix, name }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length)
		return { ok: true, value: { id, prefix, name, plaintext }, replayed: false };
	const twin = await checkReplay<ApiKeyCreated>(db, businessId, claim);
	if (twin.state === 'conflict')
		return twin.result as MutationResult<ApiKeyCreated & { plaintext: string | null }>;
	if (twin.state === 'replay' && twin.result.ok)
		return { ok: true, value: { ...twin.result.value, plaintext: null }, replayed: true };
	return { ok: false, error: 'idempotency_conflict' };
}

export async function deleteApiKey(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef>> {
	const claim = await claimFor('api_key.delete', { id }, opts);
	const prior = await checkReplay<CreatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const [row] = await db
		.select({ name: s.apiKeys.name })
		.from(s.apiKeys)
		.where(and(eq(s.apiKeys.id, id), eq(s.apiKeys.businessId, businessId)))
		.limit(1);
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'api_key.deleted',
		'api_key',
		id,
		row?.name ?? '',
		sql`changes() > 0`
	);
	const results = (await db.batch([
		db
			.delete(s.apiKeys)
			.where(sql`id = ${id} AND business_id = ${businessId} AND ${keyUnused(businessId, claim)}`)
			.returning({ id: s.apiKeys.id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, value: { id }, replayed: false };
	const twin = await checkReplay<CreatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'not_found' };
}
