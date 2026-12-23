/**
 * Booking service — depends on pure domain (../../domain/booking) + db.
 * Api layer (routes/Hono) calls this; it never touches schema directly.
 */
import { and, asc, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';
import { generateSlots, addDays, localDateStr, zonedToUtc, type Slot } from '../../shared/slots';
import { referenceCode } from '../../utils';

import {
	BUSY_STATUSES,
	effectiveWindows,
	reminderSchedule,
	renderReminder,
	summarizeDashboard
} from '../../domain/booking';

export { ACTIVE_STATUSES } from '../../domain/booking';
/** Row types re-exported so the api layer never imports schema directly. */
export type Business = s.Business;

export async function getBusinessForUser(db: Db, userId: string) {
	const rows = await db
		.select({ business: s.businesses, role: s.members.role })
		.from(s.members)
		.innerJoin(s.businesses, eq(s.members.businessId, s.businesses.id))
		.where(eq(s.members.userId, userId))
		.limit(1);
	return rows[0] ?? null;
}

export async function getBusinessBySlug(db: Db, slug: string) {
	const rows = await db.select().from(s.businesses).where(eq(s.businesses.slug, slug)).limit(1);
	return rows[0] ?? null;
}

/** Public booking pages for sitemap.xml (slug + lastmod only, capped). */
export async function listPublicBusinesses(db: Db, limit = 1000) {
	return db
		.select({ slug: s.businesses.slug, createdAt: s.businesses.createdAt })
		.from(s.businesses)
		.limit(limit);
}

export async function audit(
	db: Db,
	businessId: string,
	actor: string,
	action: string,
	entity = '',
	entityId = '',
	details = ''
) {
	await db.insert(s.auditLog).values({ businessId, actor, action, entity, entityId, details });
}

export async function availability(
	db: Db,
	business: s.Business,
	serviceId: string,
	staffId: string,
	date: string
): Promise<Slot[]> {
	const [service] = await db.select().from(s.services).where(eq(s.services.id, serviceId)).limit(1);
	if (!service) return [];
	const windows = await db
		.select()
		.from(s.workingHours)
		.where(eq(s.workingHours.businessId, business.id));
	const effective = effectiveWindows(windows, staffId);

	const dayStart = zonedToUtc(date, 0, business.timezone);
	const dayEnd = zonedToUtc(addDays(date, 1), 0, business.timezone);
	const busy = await db
		.select({ startsAt: s.appointments.startsAt, endsAt: s.appointments.endsAt })
		.from(s.appointments)
		.where(
			and(
				eq(s.appointments.staffId, staffId),
				inArray(s.appointments.status, [...BUSY_STATUSES]),
				gte(s.appointments.startsAt, dayStart),
				lt(s.appointments.startsAt, dayEnd)
			)
		);
	return generateSlots({
		date,
		windows: effective,
		durationMin: service.durationMin,
		stepMin: business.slotStepMin,
		busy,
		timeZone: business.timezone
	});
}

export interface BookingInput {
	business: s.Business;
	serviceId: string;
	staffId: string;
	date: string; // YYYY-MM-DD local
	startMin: number;
	clientName: string;
	clientPhone: string;
	clientEmail?: string;
	notes?: string;
	source?: string;
	status?: string;
}

export type BookingResult =
	| { ok: true; appointment: s.Appointment; client: s.Client }
	| { ok: false; error: 'slot_taken' | 'invalid' };

/**
 * Creates a booking with a hard double-booking guard: the slot is
 * re-checked against active appointments inside the same request, and
 * overlapping active appointments for the same staff member are rejected.
 */
export async function createBooking(db: Db, input: BookingInput): Promise<BookingResult> {
	const { business } = input;
	const [service] = await db
		.select()
		.from(s.services)
		.where(and(eq(s.services.id, input.serviceId), eq(s.services.businessId, business.id)))
		.limit(1);
	const [member] = await db
		.select()
		.from(s.staff)
		.where(and(eq(s.staff.id, input.staffId), eq(s.staff.businessId, business.id)))
		.limit(1);
	if (!service || !member || !service.active || !member.active)
		return { ok: false, error: 'invalid' };

	const slots = await availability(db, business, service.id, member.id, input.date);
	const slot = slots.find((sl) => sl.startMin === input.startMin);
	if (!slot || !slot.available) return { ok: false, error: 'slot_taken' };

	// Upsert client by phone within the business.
	let [client] = await db
		.select()
		.from(s.clients)
		.where(and(eq(s.clients.businessId, business.id), eq(s.clients.phone, input.clientPhone)))
		.limit(1);
	if (!client) {
		[client] = await db
			.insert(s.clients)
			.values({
				businessId: business.id,
				name: input.clientName,
				phone: input.clientPhone,
				email: input.clientEmail ?? '',
				tags: JSON.stringify(['جديد'])
			})
			.returning();
	}

	const [appointment] = await db
		.insert(s.appointments)
		.values({
			businessId: business.id,
			clientId: client.id,
			serviceId: service.id,
			staffId: member.id,
			startsAt: slot.startsAt,
			endsAt: slot.endsAt,
			status: input.status ?? 'pending',
			source: input.source ?? 'public',
			referenceCode: referenceCode(),
			notes: input.notes ?? '',
			priceSnapshot: service.price
		})
		.returning();

	await queueReminders(db, business, appointment, client, service);
	await audit(
		db,
		business.id,
		input.source ?? 'public',
		'booking.created',
		'appointment',
		appointment.id,
		appointment.referenceCode
	);
	return { ok: true, appointment, client };
}

export async function queueReminders(
	db: Db,
	business: s.Business,
	appointment: s.Appointment,
	client: s.Client,
	service: s.Service
) {
	const rules = await db
		.select()
		.from(s.reminderRules)
		.where(and(eq(s.reminderRules.businessId, business.id), eq(s.reminderRules.active, true)));
	const when = new Intl.DateTimeFormat('ar-EG', {
		timeZone: business.timezone,
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		hour: 'numeric',
		minute: '2-digit'
	}).format(appointment.startsAt);
	for (const rule of rules) {
		const body = renderReminder(rule.template, {
			business: business.name,
			service: service.name,
			when,
			code: appointment.referenceCode,
			name: client.name
		});
		const { scheduledFor, status, sentAt } = reminderSchedule(
			rule.trigger,
			rule.offsetHours,
			appointment.startsAt,
			new Date()
		);
		await db.insert(s.outbox).values({
			businessId: business.id,
			appointmentId: appointment.id,
			channel: rule.channel,
			recipient: rule.channel === 'email' ? client.email || client.phone : client.phone,
			body,
			status,
			scheduledFor,
			sentAt
		});
	}
}

export async function dashboardStats(db: Db, business: s.Business) {
	const now = new Date();
	const todayStr = localDateStr(now, business.timezone);
	const monthStart = zonedToUtc(addDays(todayStr, -29), 0, business.timezone);
	const rows = await db
		.select()
		.from(s.appointments)
		.where(
			and(eq(s.appointments.businessId, business.id), gte(s.appointments.startsAt, monthStart))
		)
		.orderBy(asc(s.appointments.startsAt));
	const clientsCount = await db
		.select({ id: s.clients.id })
		.from(s.clients)
		.where(eq(s.clients.businessId, business.id));
	return summarizeDashboard(rows, clientsCount.length, business.timezone, now);
}

export async function upcomingAppointments(db: Db, businessId: string, limit = 8) {
	return db
		.select({
			appointment: s.appointments,
			client: s.clients,
			service: s.services,
			staff: s.staff
		})
		.from(s.appointments)
		.innerJoin(s.clients, eq(s.appointments.clientId, s.clients.id))
		.innerJoin(s.services, eq(s.appointments.serviceId, s.services.id))
		.innerJoin(s.staff, eq(s.appointments.staffId, s.staff.id))
		.where(
			and(
				eq(s.appointments.businessId, businessId),
				ne(s.appointments.status, 'cancelled'),
				gte(s.appointments.startsAt, new Date(Date.now() - 12 * 3_600_000))
			)
		)
		.orderBy(asc(s.appointments.startsAt))
		.limit(limit);
}

export async function recentAudit(db: Db, businessId: string, limit = 10) {
	return db
		.select()
		.from(s.auditLog)
		.where(eq(s.auditLog.businessId, businessId))
		.orderBy(desc(s.auditLog.createdAt))
		.limit(limit);
}
