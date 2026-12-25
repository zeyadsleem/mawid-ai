/**
 * Booking service — depends on pure domain (../../domain/booking) + db.
 * Api layer (routes/Hono) calls this; it never touches schema directly.
 */
import { and, asc, desc, eq, gte, inArray, lt, ne, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import { generateSlots, addDays, localDateStr, zonedToUtc, type Slot } from '../../shared/slots';
import { referenceCode } from '../../utils';

import {
	BUSY_STATUSES,
	effectiveWindows,
	normalizePhone,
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
	/**
	 * Client-generated idempotency key (UUID from the booking page). A retry
	 * with the same key + same payload replays the original booking; the
	 * same key with a different payload is a conflict. Callers that omit it
	 * get a server-generated key (no replay protection across retries).
	 */
	idempotencyKey?: string;
}

export type BookingResult =
	| { ok: true; appointment: s.Appointment; client: s.Client; replayed: boolean }
	| { ok: false; error: 'slot_taken' | 'invalid' | 'idempotency_conflict' };

async function bookingFingerprint(input: BookingInput, phoneNormalized: string): Promise<string> {
	const canonical = JSON.stringify({
		businessId: input.business.id,
		serviceId: input.serviceId,
		staffId: input.staffId,
		date: input.date,
		startMin: input.startMin,
		clientName: input.clientName.trim(),
		phoneNormalized,
		clientEmail: (input.clientEmail ?? '').trim().toLowerCase(),
		notes: (input.notes ?? '').trim(),
		source: input.source ?? 'public',
		status: input.status ?? 'pending'
	});
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Existing booking for an idempotency key, if any (used for replay + AI). */
export async function findBookingByIdempotencyKey(
	db: Db,
	businessId: string,
	idempotencyKey: string
) {
	const [appointment] = await db
		.select()
		.from(s.appointments)
		.where(
			and(
				eq(s.appointments.businessId, businessId),
				eq(s.appointments.idempotencyKey, idempotencyKey)
			)
		)
		.limit(1);
	return appointment ?? null;
}

async function replayResult(
	db: Db,
	appointment: s.Appointment,
	fingerprint: string
): Promise<BookingResult> {
	if (appointment.idempotencyFingerprint !== fingerprint)
		return { ok: false, error: 'idempotency_conflict' };
	const [client] = await db
		.select()
		.from(s.clients)
		.where(eq(s.clients.id, appointment.clientId))
		.limit(1);
	if (!client) return { ok: false, error: 'invalid' };
	return { ok: true, appointment, client, replayed: true };
}

/**
 * Creates a booking. Concurrency contract (AGENTS.md 2026-12-24): the
 * availability read is UX only — the guard lives inside one atomic batch:
 *   1. client insert-or-ignore on unique (business_id, phone_normalized),
 *      only when the slot is actually free and the key is unused;
 *   2. appointment INSERT … SELECT … WHERE NOT EXISTS (overlapping busy
 *      appointment for the same staff — interval overlap, not startsAt)
 *      AND NOT EXISTS (same business + idempotency key);
 *   3. reminder outbox + audit rows inserted only if that appointment row
 *      was created, in the same batch — side effects happen exactly once,
 *      for the request that won the claim.
 * Two simultaneous requests for the same staff/interval: exactly one wins,
 * the other gets slot_taken (or the replay, for a shared idempotency key).
 */
export async function createBooking(db: Db, input: BookingInput): Promise<BookingResult> {
	const { business } = input;
	const phoneNormalized = normalizePhone(input.clientPhone) || input.clientPhone.trim();
	const idempotencyKey = input.idempotencyKey?.trim() || crypto.randomUUID();
	const fingerprint = await bookingFingerprint(input, phoneNormalized);

	// Replay fast-path: a retry after a lost response returns the original
	// booking even though its slot now reads as taken (by itself).
	const existing = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
	if (existing) return replayResult(db, existing, fingerprint);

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
	if (!slot || !slot.available) {
		// The slot may be taken by our own concurrent twin request.
		const twin = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
		if (twin) return replayResult(db, twin, fingerprint);
		return { ok: false, error: 'slot_taken' };
	}

	const rules = await db
		.select()
		.from(s.reminderRules)
		.where(and(eq(s.reminderRules.businessId, business.id), eq(s.reminderRules.active, true)));

	const startsMs = slot.startsAt.getTime();
	const endsMs = slot.endsAt.getTime();
	const overlapGuard = sql`NOT EXISTS (
		SELECT 1 FROM appointments
		WHERE staff_id = ${member.id}
			AND status IN ('pending', 'confirmed', 'completed')
			AND starts_at < ${endsMs} AND ends_at > ${startsMs}
	)`;
	const keyGuard = sql`NOT EXISTS (
		SELECT 1 FROM appointments
		WHERE business_id = ${business.id} AND idempotency_key = ${idempotencyKey}
	)`;

	// Bounded retry only for a reference-code unique collision.
	for (let attempt = 0; attempt < 5; attempt++) {
		const appointmentId = crypto.randomUUID();
		const clientId = crypto.randomUUID();
		const code = referenceCode();
		const nowMs = Date.now();
		const when = new Intl.DateTimeFormat('ar-EG', {
			timeZone: business.timezone,
			weekday: 'long',
			day: 'numeric',
			month: 'long',
			hour: 'numeric',
			minute: '2-digit'
		}).format(slot.startsAt);

		const statements: unknown[] = [
			insertSelect(
				db,
				s.clients,
				sql`
					SELECT ${clientId}, ${business.id}, ${input.clientName}, ${phoneNormalized},
						${phoneNormalized}, ${input.clientEmail ?? ''}, ${JSON.stringify(['جديد'])}, '', NULL, ${nowMs}, 1
					WHERE ${overlapGuard} AND ${keyGuard}
				`
			).onConflictDoNothing({ target: [s.clients.businessId, s.clients.phoneNormalized] }),
			insertSelect(
				db,
				s.appointments,
				sql`
					SELECT ${appointmentId}, ${business.id}, clients.id, ${service.id}, ${member.id},
						${startsMs}, ${endsMs}, ${input.status ?? 'pending'}, ${input.source ?? 'public'},
						${code}, ${idempotencyKey}, ${fingerprint}, ${input.notes ?? ''}, ${service.price}, ${nowMs}
					FROM clients
					WHERE clients.business_id = ${business.id}
						AND clients.phone_normalized = ${phoneNormalized}
						AND ${overlapGuard} AND ${keyGuard}
				`
			).returning({ id: s.appointments.id })
		];
		for (const rule of rules) {
			const body = renderReminder(rule.template, {
				business: business.name,
				service: service.name,
				when,
				code,
				name: input.clientName
			});
			const { scheduledFor, status, sentAt } = reminderSchedule(
				rule.trigger,
				rule.offsetHours,
				slot.startsAt,
				new Date(nowMs)
			);
			statements.push(
				insertSelect(
					db,
					s.outbox,
					sql`
						SELECT ${crypto.randomUUID()}, ${business.id}, appointments.id, ${rule.channel},
							CASE WHEN ${rule.channel} = 'email'
								THEN COALESCE(NULLIF(clients.email, ''), clients.phone)
								ELSE clients.phone END,
							${body}, ${status}, ${scheduledFor.getTime()},
							${sentAt ? sentAt.getTime() : null}, ${nowMs}
						FROM appointments
						JOIN clients ON clients.id = appointments.client_id
						WHERE appointments.id = ${appointmentId}
					`
				)
			);
		}
		statements.push(
			insertSelect(
				db,
				s.auditLog,
				sql`
					SELECT ${crypto.randomUUID()}, ${business.id}, ${input.source ?? 'public'},
						'booking.created', 'appointment', appointments.id, appointments.reference_code, ${nowMs}
					FROM appointments WHERE appointments.id = ${appointmentId}
				`
			)
		);
		let results: unknown[];
		try {
			results = (await db.batch(statements as never)) as unknown[];
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			if (/reference_code/.test(message) && attempt < 4) {
				// Bounded retry with exponential backoff + jitter (never a
				// hot loop against D1).
				await new Promise((r) => setTimeout(r, 25 * 2 ** attempt + Math.random() * 25));
				continue;
			}
			if (/idempotency/.test(message)) {
				const twin = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
				if (twin) return replayResult(db, twin, fingerprint);
			}
			throw error;
		}

		const inserted = results[1] as { id: string }[];
		if (!inserted.length) {
			const twin = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
			if (twin) return replayResult(db, twin, fingerprint);
			return { ok: false, error: 'slot_taken' };
		}

		const [appointment] = await db
			.select()
			.from(s.appointments)
			.where(eq(s.appointments.id, appointmentId))
			.limit(1);
		const [client] = await db
			.select()
			.from(s.clients)
			.where(eq(s.clients.id, appointment.clientId))
			.limit(1);
		return { ok: true, appointment, client, replayed: false };
	}
	return { ok: false, error: 'slot_taken' };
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
