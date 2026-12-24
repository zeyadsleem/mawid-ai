/** Catalog service: services, staff, working hours, public catalog. */
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import { audit } from './booking';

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
	const [serviceRows, staffRows, hourRows] = await Promise.all([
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
			.where(and(eq(s.workingHours.businessId, businessId), isNull(s.workingHours.staffId)))
	]);
	return { serviceRows, staffRows, hourRows };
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

export async function createService(db: Db, businessId: string, actor: string, data: ServiceInput) {
	const [row] = await db
		.insert(s.services)
		.values({ businessId, ...data })
		.returning();
	await audit(db, businessId, actor, 'service.created', 'service', row.id, row.name);
	return row;
}
export async function updateService(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	data: ServiceInput
) {
	const updated = await db
		.update(s.services)
		.set(data)
		.where(and(eq(s.services.id, id), eq(s.services.businessId, businessId)))
		.returning();
	if (!updated.length) return null;
	await audit(db, businessId, actor, 'service.updated', 'service', id, data.name);
	return updated[0];
}
export async function toggleService(db: Db, businessId: string, actor: string, id: string) {
	// Single-statement flip: two simultaneous toggles each flip once
	// (net: back to original) instead of both writing the same stale value.
	const results = (await db.batch([
		db
			.update(s.services)
			.set({ active: sql`1 - active` })
			.where(and(eq(s.services.id, id), eq(s.services.businessId, businessId)))
			.returning({ id: s.services.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
			SELECT ${crypto.randomUUID()}, ${businessId}, ${actor},
				CASE WHEN services.active = 1 THEN 'service.activated' ELSE 'service.deactivated' END,
				'service', services.id, services.name, ${Date.now()}
			FROM services WHERE services.id = ${id} AND changes() > 0
			`
		)
	] as never)) as unknown[];
	if (!(results[0] as { id: string }[]).length) return null;
	const [row] = await db.select().from(s.services).where(eq(s.services.id, id)).limit(1);
	return row ?? null;
}
export async function deleteService(db: Db, businessId: string, actor: string, id: string) {
	const deleted = await db
		.delete(s.services)
		.where(and(eq(s.services.id, id), eq(s.services.businessId, businessId)))
		.returning();
	if (!deleted.length) return null;
	await audit(db, businessId, actor, 'service.deleted', 'service', id, deleted[0].name);
	return deleted[0];
}
export async function createStaff(db: Db, businessId: string, actor: string, data: StaffInput) {
	const [row] = await db
		.insert(s.staff)
		.values({ businessId, ...data })
		.returning();
	await audit(db, businessId, actor, 'staff.created', 'staff', row.id, row.name);
	return row;
}
export async function toggleStaff(db: Db, businessId: string, actor: string, id: string) {
	const results = (await db.batch([
		db
			.update(s.staff)
			.set({ active: sql`1 - active` })
			.where(and(eq(s.staff.id, id), eq(s.staff.businessId, businessId)))
			.returning({ id: s.staff.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
			SELECT ${crypto.randomUUID()}, ${businessId}, ${actor},
				CASE WHEN staff.active = 1 THEN 'staff.activated' ELSE 'staff.deactivated' END,
				'staff', staff.id, staff.name, ${Date.now()}
			FROM staff WHERE staff.id = ${id} AND changes() > 0
			`
		)
	] as never)) as unknown[];
	if (!(results[0] as { id: string }[]).length) return null;
	const [row] = await db.select().from(s.staff).where(eq(s.staff.id, id)).limit(1);
	return row ?? null;
}
export async function deleteStaff(db: Db, businessId: string, actor: string, id: string) {
	const deleted = await db
		.delete(s.staff)
		.where(and(eq(s.staff.id, id), eq(s.staff.businessId, businessId)))
		.returning();
	if (!deleted.length) return null;
	await audit(db, businessId, actor, 'staff.deleted', 'staff', id, deleted[0].name);
	return deleted[0];
}
export async function saveHours(
	db: Db,
	businessId: string,
	actor: string,
	rows: { dayOfWeek: number; startMin: number; endMin: number; isOpen: boolean }[]
) {
	// One batch: delete + replacement set + audit commit together, so a
	// concurrent save serializes as a complete set (last complete save
	// wins) and the partial unique index forbids duplicate days.
	const byDay = new Map(rows.map((r) => [r.dayOfWeek, r]));
	const uniqueRows = [...byDay.values()];
	await db.batch([
		db
			.delete(s.workingHours)
			.where(and(eq(s.workingHours.businessId, businessId), isNull(s.workingHours.staffId))),
		...uniqueRows.map((r) => db.insert(s.workingHours).values({ businessId, staffId: null, ...r })),
		db.insert(s.auditLog).values({
			businessId,
			actor,
			action: 'hours.updated',
			entity: 'working_hours',
			entityId: businessId,
			details: `${uniqueRows.filter((r) => r.isOpen).length} أيام مفتوحة`
		})
	] as never);
}
