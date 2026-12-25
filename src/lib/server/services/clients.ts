/** Clients service. */
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import { normalizePhone } from '../../domain/booking';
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

export async function clientsWithAppointments(db: Db, businessId: string) {
	const [clientRows, appts] = await Promise.all([
		db
			.select()
			.from(s.clients)
			.where(eq(s.clients.businessId, businessId))
			.orderBy(desc(s.clients.createdAt)),
		db.select().from(s.appointments).where(eq(s.appointments.businessId, businessId))
	]);
	return { clientRows, appts };
}

export function parseTagsInput(raw: string, maxLen?: number): string[] {
	return [
		...new Set(
			raw
				.split(/[,،\n]/)
				.map((t) => (maxLen ? t.trim().slice(0, maxLen) : t.trim()))
				.filter(Boolean)
				.slice(0, 10)
		)
	];
}

export async function createClient(
	db: Db,
	businessId: string,
	actor: string,
	data: { name: string; phone: string; email: string; tags: string; notes: string },
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef & { name: string }>> {
	// Two guards in one batch: unique (business_id, phone_normalized) stops
	// duplicate clients, and the idempotency key makes a retry after a
	// lost response replay the original create instead of 409-ing.
	// Same phone under a DIFFERENT key is a genuine duplicate.
	const phoneNormalized = normalizePhone(data.phone) || data.phone.trim();
	const tags = parseTagsInput(data.tags);
	const claim = await claimFor(
		'client.create',
		{ name: data.name, phoneNormalized, email: data.email, tags, notes: data.notes },
		opts
	);
	const prior = await checkReplay<CreatedRef & { name: string }>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const clientId = crypto.randomUUID();
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'client.created',
		'client',
		clientId,
		data.name,
		sql`EXISTS (SELECT 1 FROM clients WHERE id = ${clientId})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.clients,
			sql`
				SELECT ${clientId}, ${businessId}, ${data.name}, ${phoneNormalized},
					${phoneNormalized}, ${data.email},
					${JSON.stringify(tags.length ? tags : ['جديد'])}, ${data.notes}, NULL,
					${Date.now()}, 1
				WHERE ${keyUnused(businessId, claim)}
			`
		)
			.onConflictDoNothing({ target: [s.clients.businessId, s.clients.phoneNormalized] })
			.returning({ id: s.clients.id }),
		audit.statement,
		keyRecordInsert(
			db,
			businessId,
			claim,
			{ id: clientId, name: data.name },
			auditLanded(audit.auditId)
		)
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length)
		return { ok: true, value: { id: clientId, name: data.name }, replayed: false };
	const twin = await checkReplay<CreatedRef & { name: string }>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'duplicate' };
}

export async function getClient(db: Db, businessId: string, clientId: string) {
	const [client] = await db
		.select()
		.from(s.clients)
		.where(and(eq(s.clients.id, clientId), eq(s.clients.businessId, businessId)))
		.limit(1);
	return client ?? null;
}

export async function clientHistory(db: Db, businessId: string, clientId: string) {
	return db
		.select({ appointment: s.appointments, service: s.services, staff: s.staff })
		.from(s.appointments)
		.innerJoin(s.services, eq(s.appointments.serviceId, s.services.id))
		.innerJoin(s.staff, eq(s.appointments.staffId, s.staff.id))
		.where(and(eq(s.appointments.businessId, businessId), eq(s.appointments.clientId, clientId)))
		.orderBy(desc(s.appointments.startsAt))
		.limit(100);
}

/**
 * CAS client updates: notes/tags/contact are separate forms on one
 * aggregate, so each conditions on the version the tab loaded and bumps
 * it in the same statement. A stale tab gets `stale`, never a silent
 * overwrite; the winning save's retry replays via its idempotency key.
 */
async function updateClientField(
	db: Db,
	businessId: string,
	actor: string,
	clientId: string,
	operation: string,
	payload: Record<string, unknown>,
	set: Record<string, unknown>,
	auditAction: string,
	auditDetails: string,
	opts?: MutationOpts
): Promise<MutationResult<UpdatedRef>> {
	const claim = await claimFor(operation, { id: clientId, ...payload }, opts);
	const prior = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const expected = opts?.expectedVersion;
	const audit = auditInsert(
		db,
		businessId,
		actor,
		auditAction,
		'client',
		clientId,
		auditDetails,
		sql`changes() > 0`
	);
	let results: unknown[];
	try {
		results = (await db.batch([
			db
				.update(s.clients)
				.set({ ...set, version: sql`version + 1` } as never)
				.where(
					sql`id = ${clientId} AND business_id = ${businessId}
						${expected !== undefined ? sql`AND version = ${expected}` : sql``}
						AND ${keyUnused(businessId, claim)}`
				)
				.returning({ version: s.clients.version }),
			audit.statement,
			keyRecordInsertSql(
				db,
				businessId,
				claim,
				sql`json_object('id', ${clientId}, 'version',
					(SELECT version FROM clients WHERE id = ${clientId}))`,
				auditLanded(audit.auditId)
			)
		] as never)) as unknown[];
	} catch (error) {
		// Unique (business_id, phone_normalized): editing onto another
		// client's number fails atomically — the constraint decides.
		const message = error instanceof Error ? error.message : String(error);
		if (/unique|constraint/i.test(message)) return { ok: false, error: 'duplicate' };
		throw error;
	}
	const updated = results[0] as { version: number }[];
	if (updated.length)
		return { ok: true, value: { id: clientId, version: updated[0].version }, replayed: false };
	const twin = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	const [row] = await db
		.select({ id: s.clients.id })
		.from(s.clients)
		.where(and(eq(s.clients.id, clientId), eq(s.clients.businessId, businessId)))
		.limit(1);
	return { ok: false, error: row ? 'stale' : 'not_found' };
}

export function updateClientNotes(
	db: Db,
	businessId: string,
	actor: string,
	client: s.Client,
	notes: string,
	opts?: MutationOpts
) {
	return updateClientField(
		db,
		businessId,
		actor,
		client.id,
		'client.update_notes',
		{ notes },
		{ notes },
		'client.notes_updated',
		client.name,
		opts
	);
}

export function updateClientTags(
	db: Db,
	businessId: string,
	actor: string,
	clientId: string,
	tags: string[],
	opts?: MutationOpts
) {
	return updateClientField(
		db,
		businessId,
		actor,
		clientId,
		'client.update_tags',
		{ tags },
		{ tags: JSON.stringify(tags) },
		'client.tags_updated',
		tags.join(', '),
		opts
	);
}

export function updateClientContact(
	db: Db,
	businessId: string,
	actor: string,
	clientId: string,
	data: { name: string; phone: string; email: string },
	opts?: MutationOpts
) {
	const phoneNormalized = normalizePhone(data.phone) || data.phone.trim();
	return updateClientField(
		db,
		businessId,
		actor,
		clientId,
		'client.update_contact',
		{ name: data.name, phoneNormalized, email: data.email },
		{ name: data.name, phone: phoneNormalized, phoneNormalized, email: data.email },
		'client.updated',
		data.name,
		opts
	);
}
