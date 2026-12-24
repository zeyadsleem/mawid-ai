/** Clients service. */
import { and, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import { audit } from './booking';
import { normalizePhone } from '../../domain/booking';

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
	// Unique (business_id, phone_normalized) is the guard — no
	// select-then-insert. Concurrent creates with equivalent phone formats
	// produce exactly one client; the loser gets null (409 in the route).
	const phoneNormalized = normalizePhone(data.phone) || data.phone.trim();
	const tags = parseTagsInput(data.tags);
	const clientId = crypto.randomUUID();
	const results = (await db.batch([
		db
			.insert(s.clients)
			.values({
				id: clientId,
				businessId,
				name: data.name,
				phone: phoneNormalized,
				phoneNormalized,
				email: data.email,
				tags: JSON.stringify(tags.length ? tags : ['جديد']),
				notes: data.notes
			})
			.onConflictDoNothing({ target: [s.clients.businessId, s.clients.phoneNormalized] })
			.returning({ id: s.clients.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
				SELECT ${crypto.randomUUID()}, ${businessId}, ${actor}, 'client.created', 'client',
					clients.id, clients.name, ${Date.now()}
				FROM clients WHERE clients.id = ${clientId}
			`
		)
	] as never)) as unknown[];
	if (!(results[0] as { id: string }[]).length) return null;
	const [client] = await db.select().from(s.clients).where(eq(s.clients.id, clientId)).limit(1);
	return client ?? null;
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
	await db
		.update(s.clients)
		.set({ notes })
		.where(and(eq(s.clients.id, client.id), eq(s.clients.businessId, businessId)));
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
		.where(and(eq(s.clients.id, clientId), eq(s.clients.businessId, businessId)));
	await audit(db, businessId, actor, 'client.tags_updated', 'client', clientId, tags.join(', '));
}
export async function updateClientContact(
	db: Db,
	businessId: string,
	actor: string,
	clientId: string,
	data: { name: string; phone: string; email: string }
) {
	// The unique (business_id, phone_normalized) constraint decides: a
	// concurrent edit onto another client's number fails atomically and
	// maps to null (409), instead of the old check-then-update race.
	const phoneNormalized = normalizePhone(data.phone) || data.phone.trim();
	try {
		const results = (await db.batch([
			db
				.update(s.clients)
				.set({
					name: data.name,
					phone: phoneNormalized,
					phoneNormalized,
					email: data.email
				})
				.where(and(eq(s.clients.id, clientId), eq(s.clients.businessId, businessId)))
				.returning({ id: s.clients.id }),
			insertSelect(
				db,
				s.auditLog,
				sql`
					SELECT ${crypto.randomUUID()}, ${businessId}, ${actor}, 'client.updated', 'client',
						${clientId}, ${data.name}, ${Date.now()}
					WHERE changes() > 0
				`
			)
		] as never)) as unknown[];
		if (!(results[0] as { id: string }[]).length) return null;
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		if (/unique|constraint/i.test(message)) return null;
		throw error;
	}
	return true;
}
