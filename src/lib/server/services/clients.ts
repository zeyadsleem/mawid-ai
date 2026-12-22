/** Clients service. */
import { and, desc, eq, ne } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';
import { audit } from './booking';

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
	data: { name: string; phone: string; email: string; tags: string; notes: string }
) {
	const [existing] = await db
		.select({ id: s.clients.id })
		.from(s.clients)
		.where(and(eq(s.clients.businessId, businessId), eq(s.clients.phone, data.phone)))
		.limit(1);
	if (existing) return null;
	const tags = parseTagsInput(data.tags);
	const [client] = await db
		.insert(s.clients)
		.values({
			businessId,
			name: data.name,
			phone: data.phone,
			email: data.email,
			tags: JSON.stringify(tags.length ? tags : ['جديد']),
			notes: data.notes
		})
		.returning();
	await audit(db, businessId, actor, 'client.created', 'client', client.id, client.name);
	return client;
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

export async function updateClientNotes(
	db: Db,
	businessId: string,
	actor: string,
	client: s.Client,
	notes: string
) {
	await db.update(s.clients).set({ notes }).where(eq(s.clients.id, client.id));
	await audit(db, businessId, actor, 'client.notes_updated', 'client', client.id, client.name);
}
export async function updateClientTags(
	db: Db,
	businessId: string,
	actor: string,
	clientId: string,
	tags: string[]
) {
	await db
		.update(s.clients)
		.set({ tags: JSON.stringify(tags) })
		.where(eq(s.clients.id, clientId));
	await audit(db, businessId, actor, 'client.tags_updated', 'client', clientId, tags.join(', '));
}
export async function updateClientContact(
	db: Db,
	businessId: string,
	actor: string,
	clientId: string,
	data: { name: string; phone: string; email: string }
) {
	const [duplicate] = await db
		.select({ id: s.clients.id })
		.from(s.clients)
		.where(
			and(
				eq(s.clients.businessId, businessId),
				eq(s.clients.phone, data.phone),
				ne(s.clients.id, clientId)
			)
		)
		.limit(1);
	if (duplicate) return null;
	await db.update(s.clients).set(data).where(eq(s.clients.id, clientId));
	await audit(db, businessId, actor, 'client.updated', 'client', clientId, data.name);
	return true;
}
