import { and, asc, desc, eq, gte, inArray, lt, ne } from 'drizzle-orm';
import type { Db } from './db';
import * as s from './db/schema';
import { generateSlots, addDays, localDateStr, zonedToUtc, type Slot } from '../shared/slots';
import { referenceCode } from '../utils';

export const ACTIVE_STATUSES = ['pending', 'confirmed'] as const;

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
	// Staff-specific windows override business-wide ones when present.
	const staffWindows = windows.filter((w) => w.staffId === staffId);
	const effective = staffWindows.length ? staffWindows : windows.filter((w) => !w.staffId);

	const dayStart = zonedToUtc(date, 0, business.timezone);
	const dayEnd = zonedToUtc(addDays(date, 1), 0, business.timezone);
	const busy = await db
		.select({ startsAt: s.appointments.startsAt, endsAt: s.appointments.endsAt })
		.from(s.appointments)
		.where(
			and(
				eq(s.appointments.staffId, staffId),
				inArray(s.appointments.status, [...ACTIVE_STATUSES, 'completed']),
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
		const body = (
			rule.template || 'تذكير بموعدك في {business}: {service} — {when}. كود الحجز {code}'
		)
			.replaceAll('{business}', business.name)
			.replaceAll('{service}', service.name)
			.replaceAll('{when}', when)
			.replaceAll('{code}', appointment.referenceCode)
			.replaceAll('{name}', client.name);
		const scheduledFor =
			rule.trigger === 'booking_created'
				? new Date()
				: new Date(appointment.startsAt.getTime() - rule.offsetHours * 3_600_000);
		await db.insert(s.outbox).values({
			businessId: business.id,
			appointmentId: appointment.id,
			channel: rule.channel,
			recipient: rule.channel === 'email' ? client.email || client.phone : client.phone,
			body,
			status: scheduledFor <= new Date() ? 'simulated' : 'queued',
			scheduledFor,
			sentAt: scheduledFor <= new Date() ? new Date() : null
		});
	}
}

export async function dashboardStats(db: Db, business: s.Business) {
	const now = new Date();
	const todayStr = localDateStr(now, business.timezone);
	const todayStart = zonedToUtc(todayStr, 0, business.timezone);
	const weekStart = zonedToUtc(addDays(todayStr, -6), 0, business.timezone);
	const monthStart = zonedToUtc(addDays(todayStr, -29), 0, business.timezone);

	const rows = await db
		.select()
		.from(s.appointments)
		.where(
			and(eq(s.appointments.businessId, business.id), gte(s.appointments.startsAt, monthStart))
		)
		.orderBy(asc(s.appointments.startsAt));

	const inRange = (from: Date, to?: Date) =>
		rows.filter((r) => r.startsAt >= from && (!to || r.startsAt < to));
	const revenue = (list: s.Appointment[]) =>
		list.filter((r) => r.status !== 'cancelled').reduce((sum, r) => sum + r.priceSnapshot, 0);

	const last7 = Array.from({ length: 7 }, (_, i) => {
		const date = addDays(todayStr, i - 6);
		const from = zonedToUtc(date, 0, business.timezone);
		const to = zonedToUtc(addDays(date, 1), 0, business.timezone);
		const dayRows = inRange(from, to).filter((r) => r.status !== 'cancelled');
		return { date, bookings: dayRows.length, revenue: revenue(dayRows) };
	});

	const clientsCount = await db
		.select({ id: s.clients.id })
		.from(s.clients)
		.where(eq(s.clients.businessId, business.id));

	const completed = rows.filter((r) => r.status === 'completed').length;
	const noShows = rows.filter((r) => r.status === 'no_show').length;
	const byClient = new Map<string, number>();
	for (const r of rows) byClient.set(r.clientId, (byClient.get(r.clientId) ?? 0) + 1);
	const repeatClients = [...byClient.values()].filter((n) => n > 1).length;

	return {
		todayCount: inRange(todayStart, zonedToUtc(addDays(todayStr, 1), 0, business.timezone)).filter(
			(r) => r.status !== 'cancelled'
		).length,
		weekBookings: inRange(weekStart).filter((r) => r.status !== 'cancelled').length,
		monthRevenue: revenue(rows),
		clients: clientsCount.length,
		noShowRate: completed + noShows ? Math.round((noShows / (completed + noShows)) * 100) : 0,
		repeatClients,
		pending: rows.filter((r) => r.status === 'pending' && r.startsAt >= todayStart).length,
		last7
	};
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
