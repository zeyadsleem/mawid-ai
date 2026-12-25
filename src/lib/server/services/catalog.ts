/** Catalog service: services, staff, working hours, public catalog. */
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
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

export async function publicCatalog(db: Db, businessId: string) {
	const [services, staff] = await Promise.all([
		db
			.select()
			.from(s.services)
			.where(and(eq(s.services.businessId, businessId), eq(s.services.active, true)))
			.orderBy(asc(s.services.createdAt)),
		db
			.select()
			.from(s.staff)
			.where(and(eq(s.staff.businessId, businessId), eq(s.staff.active, true)))
			.orderBy(asc(s.staff.createdAt))
	]);
	return { services, staff };
}

export async function catalogData(db: Db, businessId: string) {
	const [serviceRows, staffRows, hourRows, businessRows] = await Promise.all([
		db
			.select()
			.from(s.services)
			.where(eq(s.services.businessId, businessId))
			.orderBy(asc(s.services.createdAt)),
		db
			.select()
			.from(s.staff)
			.where(eq(s.staff.businessId, businessId))
			.orderBy(asc(s.staff.createdAt)),
		db
			.select()
			.from(s.workingHours)
			.where(and(eq(s.workingHours.businessId, businessId), isNull(s.workingHours.staffId))),
		db
			.select({ hoursVersion: s.businesses.hoursVersion })
			.from(s.businesses)
			.where(eq(s.businesses.id, businessId))
			.limit(1)
	]);
	return { serviceRows, staffRows, hourRows, hoursVersion: businessRows[0]?.hoursVersion ?? 1 };
}

type ServiceInput = {
	name: string;
	nameEn: string;
	description: string;
	durationMin: number;
	price: number;
	color: string;
};
type StaffInput = { name: string; title: string; bio: string; color: string };

export interface CreatedRef {
	id: string;
}
export interface ActiveRef {
	id: string;
	active: boolean;
	version: number;
}
export interface UpdatedRef {
	id: string;
	version: number;
}

/**
 * Create with a client idempotency key: the row, its audit entry and the
 * key record commit in one batch, guarded by the key being unused — a
 * double-tap or a retry after a lost response replays the original create
 * instead of inserting a duplicate (2026-12-25 audit).
 */
export async function createService(
	db: Db,
	businessId: string,
	actor: string,
	data: ServiceInput,
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef>> {
	const claim = await claimFor('service.create', data, opts);
	const prior = await checkReplay<CreatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const id = crypto.randomUUID();
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'service.created',
		'service',
		id,
		data.name,
		sql`EXISTS (SELECT 1 FROM services WHERE id = ${id})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.services,
			sql`
				SELECT ${id}, ${businessId}, ${data.name}, ${data.nameEn}, ${data.description},
					${data.durationMin}, ${data.price}, ${data.color}, 1, ${Date.now()}, 1
				WHERE ${keyUnused(businessId, claim)}
			`
		).returning({ id: s.services.id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, value: { id }, replayed: false };
	const twin = await checkReplay<CreatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'idempotency_conflict' };
}

/**
 * CAS update: the UPDATE only fires at the expected version and bumps it
 * in the same statement. A stale tab (someone saved first) gets `stale`
 * instead of silently overwriting; a retry of the winning save replays.
 */
export async function updateService(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	data: ServiceInput,
	opts?: MutationOpts
): Promise<MutationResult<UpdatedRef>> {
	const claim = await claimFor('service.update', { id, ...data }, opts);
	const prior = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const expected = opts?.expectedVersion;
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'service.updated',
		'service',
		id,
		data.name,
		sql`changes() > 0`
	);
	const results = (await db.batch([
		db
			.update(s.services)
			.set({ ...data, version: sql`version + 1` })
			.where(
				sql`id = ${id} AND business_id = ${businessId}
					${expected !== undefined ? sql`AND version = ${expected}` : sql``}
					AND ${keyUnused(businessId, claim)}`
			)
			.returning({ version: s.services.version }),
		audit.statement,
		keyRecordInsertSql(
			db,
			businessId,
			claim,
			sql`json_object('id', ${id}, 'version',
				(SELECT version FROM services WHERE id = ${id}))`,
			auditLanded(audit.auditId)
		)
	] as never)) as unknown[];
	const updated = results[0] as { version: number }[];
	if (updated.length)
		return { ok: true, value: { id, version: updated[0].version }, replayed: false };
	const twin = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	const [row] = await db
		.select({ id: s.services.id })
		.from(s.services)
		.where(and(eq(s.services.id, id), eq(s.services.businessId, businessId)))
		.limit(1);
	return { ok: false, error: row ? 'stale' : 'not_found' };
}

/**
 * Desired-state toggle (never a flip): the client sends the state it wants,
 * so a retry after a lost response or a double-tap converges instead of
 * reversing. Already-in-desired-state is an idempotent success with no
 * version bump and no second audit row. With an expected version, an ABA
 * sequence (deactivated + reactivated since the tab loaded) is `stale`.
 */
async function setActive(
	db: Db,
	businessId: string,
	actor: string,
	kind: 'service' | 'staff' | 'rule' | 'webhook',
	table: typeof s.services | typeof s.staff | typeof s.reminderRules | typeof s.webhooks,
	tableName: string,
	entity: string,
	labelColumn: string,
	id: string,
	desired: boolean,
	opts?: MutationOpts
): Promise<MutationResult<ActiveRef>> {
	const claim = await claimFor(`${kind}.set_active`, { id, active: desired }, opts);
	const prior = await checkReplay<ActiveRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const expected = opts?.expectedVersion;
	const auditId = crypto.randomUUID();
	const results = (await db.batch([
		db
			.update(table as never)
			.set({ active: desired, version: sql`version + 1` } as never)
			.where(
				sql`id = ${id} AND business_id = ${businessId} AND active != ${desired ? 1 : 0}
					${expected !== undefined ? sql`AND version = ${expected}` : sql``}
					AND ${keyUnused(businessId, claim)}`
			)
			.returning({ version: (table as typeof s.services).version }),
		insertSelect(
			db,
			s.auditLog,
			sql`
				SELECT ${auditId}, ${businessId}, ${actor},
					${desired ? `${entity}.activated` : `${entity}.deactivated`},
					${entity}, ${id}, ${sql.raw(labelColumn)}, ${Date.now()}
				FROM ${sql.raw(tableName)} WHERE id = ${id} AND changes() > 0
			`
		),
		// Record the key whenever the row sits in the desired state after
		// this batch (we changed it, or it already was) — but never when a
		// stale version blocked a needed change.
		keyRecordInsertSql(
			db,
			businessId,
			claim,
			sql`json_object('id', ${id}, 'active', json(${desired ? 'true' : 'false'}), 'version',
				(SELECT version FROM ${sql.raw(tableName)} WHERE id = ${id}))`,
			sql`EXISTS (SELECT 1 FROM ${sql.raw(tableName)} WHERE id = ${id}
				AND business_id = ${businessId} AND active = ${desired ? 1 : 0}
				${expected !== undefined ? sql`AND version IN (${expected}, ${expected + 1})` : sql``})`
		)
	] as never)) as unknown[];
	const changed = results[0] as { version: number }[];
	const [row] = await db
		.select()
		.from(table as never)
		.where(
			and(
				eq((table as typeof s.services).id, id),
				eq((table as typeof s.services).businessId, businessId)
			)
		)
		.limit(1);
	if (!row) return { ok: false, error: 'not_found' };
	const current = row as unknown as Record<string, unknown> & {
		active: boolean;
		version: number;
	};
	if (changed.length) {
		return {
			ok: true,
			value: { id, active: desired, version: current.version },
			replayed: false
		};
	}
	// No change by us: replay of a twin, already-desired no-op, or stale.
	const twin = await checkReplay<ActiveRef>(db, businessId, claim);
	if (twin.state === 'conflict') return twin.result;
	if (current.active === desired) {
		if (expected !== undefined && current.version !== expected && twin.state === 'none')
			return { ok: false, error: 'stale' };
		if (twin.state === 'replay') return twin.result;
		return {
			ok: true,
			value: { id, active: desired, version: current.version },
			replayed: true
		};
	}
	return { ok: false, error: 'stale' };
}

export function setServiceActive(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	desired: boolean,
	opts?: MutationOpts
) {
	return setActive(
		db,
		businessId,
		actor,
		'service',
		s.services,
		'services',
		'service',
		'name',
		id,
		desired,
		opts
	);
}

export function setStaffActive(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	desired: boolean,
	opts?: MutationOpts
) {
	return setActive(
		db,
		businessId,
		actor,
		'staff',
		s.staff,
		'staff',
		'staff',
		'name',
		id,
		desired,
		opts
	);
}

/** Shared desired-state toggle for automations (rules/webhooks). */
export { setActive as setEntityActive };

/**
 * Idempotent delete: row + audit + key record in one batch. A retry with
 * the same key replays success; deleting a row that never existed (or was
 * deleted under a different key) is `not_found`, and the key is not burned.
 */
export async function deleteEntity(
	db: Db,
	businessId: string,
	actor: string,
	kind: string,
	table: typeof s.services | typeof s.staff | typeof s.reminderRules | typeof s.webhooks,
	entity: string,
	labelColumn: string,
	id: string,
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef>> {
	const claim = await claimFor(`${kind}.delete`, { id }, opts);
	const prior = await checkReplay<CreatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	// Label is audit decoration only (read before the delete claims).
	const [labelRow] = await db
		.select()
		.from(table as never)
		.where(
			and(
				eq((table as typeof s.services).id, id),
				eq((table as typeof s.services).businessId, businessId)
			)
		)
		.limit(1);
	const label = labelRow
		? String((labelRow as unknown as Record<string, unknown>)[labelColumn] ?? '')
		: '';
	const audit = auditInsert(
		db,
		businessId,
		actor,
		`${entity}.deleted`,
		entity,
		id,
		label,
		sql`changes() > 0`
	);
	const results = (await db.batch([
		db
			.delete(table as never)
			.where(sql`id = ${id} AND business_id = ${businessId} AND ${keyUnused(businessId, claim)}`)
			.returning({ id: (table as typeof s.services).id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, value: { id }, replayed: false };
	const twin = await checkReplay<CreatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'not_found' };
}

export function deleteService(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	opts?: MutationOpts
) {
	return deleteEntity(db, businessId, actor, 'service', s.services, 'service', 'name', id, opts);
}

export async function createStaff(
	db: Db,
	businessId: string,
	actor: string,
	data: StaffInput,
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef>> {
	const claim = await claimFor('staff.create', data, opts);
	const prior = await checkReplay<CreatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const id = crypto.randomUUID();
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'staff.created',
		'staff',
		id,
		data.name,
		sql`EXISTS (SELECT 1 FROM staff WHERE id = ${id})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.staff,
			sql`
				SELECT ${id}, ${businessId}, ${data.name}, ${data.title}, ${data.bio},
					${data.color}, 1, ${Date.now()}, 1
				WHERE ${keyUnused(businessId, claim)}
			`
		).returning({ id: s.staff.id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, value: { id }, replayed: false };
	const twin = await checkReplay<CreatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'idempotency_conflict' };
}

export function deleteStaff(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	opts?: MutationOpts
) {
	return deleteEntity(db, businessId, actor, 'staff', s.staff, 'staff', 'name', id, opts);
}

/**
 * Replace-set working hours with CAS on businesses.hours_version: the
 * claim (version bump) + key record land first in the batch; delete,
 * inserts and audit are all guarded on that key record existing, so a
 * stale tab's batch is a complete no-op instead of overwriting the newer
 * schedule. Without an expected version the save is unconditional
 * (internal callers), still one atomic complete set.
 */
export async function saveHours(
	db: Db,
	businessId: string,
	actor: string,
	rows: { dayOfWeek: number; startMin: number; endMin: number; isOpen: boolean }[],
	opts?: MutationOpts
): Promise<MutationResult<UpdatedRef>> {
	const byDay = new Map(rows.map((r) => [r.dayOfWeek, r]));
	const uniqueRows = [...byDay.values()].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
	const claim = await claimFor('hours.save', { rows: uniqueRows }, opts);
	const prior = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const expected = opts?.expectedVersion;
	const keyGuard = sql`EXISTS (
		SELECT 1 FROM idempotency_keys
		WHERE business_id = ${businessId} AND key = ${claim.key}
	)`;
	const results = (await db.batch([
		db
			.update(s.businesses)
			.set({ hoursVersion: sql`hours_version + 1` })
			.where(
				sql`id = ${businessId}
					${expected !== undefined ? sql`AND hours_version = ${expected}` : sql``}
					AND ${keyUnused(businessId, claim)}`
			)
			.returning({ hoursVersion: s.businesses.hoursVersion }),
		keyRecordInsertSql(
			db,
			businessId,
			claim,
			sql`json_object('id', ${businessId}, 'version',
				(SELECT hours_version FROM businesses WHERE id = ${businessId}))`,
			sql`changes() > 0`
		),
		db
			.delete(s.workingHours)
			.where(sql`business_id = ${businessId} AND staff_id IS NULL AND ${keyGuard}`),
		...uniqueRows.map((r) =>
			insertSelect(
				db,
				s.workingHours,
				sql`
					SELECT ${crypto.randomUUID()}, ${businessId}, NULL, ${r.dayOfWeek},
						${r.startMin}, ${r.endMin}, ${r.isOpen ? 1 : 0}
					WHERE ${keyGuard}
				`
			)
		),
		insertSelect(
			db,
			s.auditLog,
			sql`
				SELECT ${crypto.randomUUID()}, ${businessId}, ${actor}, 'hours.updated',
					'working_hours', ${businessId},
					${`${uniqueRows.filter((r) => r.isOpen).length} أيام مفتوحة`}, ${Date.now()}
				WHERE ${keyGuard}
			`
		)
	] as never)) as unknown[];
	const claimed = results[0] as { hoursVersion: number }[];
	if (claimed.length) {
		return {
			ok: true,
			value: { id: businessId, version: claimed[0].hoursVersion },
			replayed: false
		};
	}
	const twin = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'stale' };
}
