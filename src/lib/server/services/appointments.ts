/** Appointments service: domain rules + db. Api layer maps results to HTTP. */
import { and, asc, eq, gt, gte, inArray, lt, ne } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';
import { ACTIVE_STATUSES, isActiveStatus } from '../../domain/booking';
import { zonedToUtc } from '../../shared/slots';
import { audit } from './booking';

/** Wider window than upcoming-only so filter tabs have data. */
export async function listAppointmentsWindow(db: Db, businessId: string, days = 30) {
	const since = new Date(Date.now() - days * 24 * 3_600_000);
	return db
		.select({ appointment: s.appointments, client: s.clients, service: s.services, staff: s.staff })
		.from(s.appointments)
		.innerJoin(s.clients, eq(s.appointments.clientId, s.clients.id))
		.innerJoin(s.services, eq(s.appointments.serviceId, s.services.id))
		.innerJoin(s.staff, eq(s.appointments.staffId, s.staff.id))
		.where(and(eq(s.appointments.businessId, businessId), gte(s.appointments.startsAt, since)))
		.orderBy(asc(s.appointments.startsAt))
		.limit(300);
}

export type RescheduleResult = { ok: true } | { ok: false; code: 404 | 400 | 409; error: string };

/** Move keeping duration; 409 on overlap with another active appointment. */
export async function rescheduleAppointment(
	db: Db,
	business: s.Business,
	userId: string,
	id: string,
	date: string,
	time: string
): Promise<RescheduleResult> {
	const [appointment] = await db
		.select()
		.from(s.appointments)
		.where(and(eq(s.appointments.id, id), eq(s.appointments.businessId, business.id)))
		.limit(1);
	if (!appointment) return { ok: false, code: 404, error: 'الموعد غير موجود' };
	if (!isActiveStatus(appointment.status))
		return { ok: false, code: 400, error: 'لا يمكن إعادة جدولة موعد مكتمل أو ملغي' };
	const [hh, mm] = time.split(':').map(Number);
	if (hh > 23 || mm > 59) return { ok: false, code: 400, error: 'اختر وقتًا صحيحًا' };
	const durationMs = appointment.endsAt.getTime() - appointment.startsAt.getTime();
	const newStart = zonedToUtc(date, hh * 60 + mm, business.timezone);
	const newEnd = new Date(newStart.getTime() + durationMs);
	if (newStart.getTime() < Date.now() - 5 * 60_000)
		return { ok: false, code: 400, error: 'لا يمكن نقل الموعد إلى وقت مضى' };
	const clashes = await db
		.select({ id: s.appointments.id })
		.from(s.appointments)
		.where(
			and(
				eq(s.appointments.businessId, business.id),
				eq(s.appointments.staffId, appointment.staffId),
				ne(s.appointments.id, appointment.id),
				inArray(s.appointments.status, [...ACTIVE_STATUSES]),
				lt(s.appointments.startsAt, newEnd),
				gt(s.appointments.endsAt, newStart)
			)
		)
		.limit(1);
	if (clashes.length)
		return {
			ok: false,
			code: 409,
			error: 'هذا الوقت متعارض مع موعد آخر لنفس الموظف، اختر وقتًا مختلفًا'
		};
	await db
		.update(s.appointments)
		.set({ startsAt: newStart, endsAt: newEnd })
		.where(eq(s.appointments.id, appointment.id));
	await audit(
		db,
		business.id,
		userId,
		'appointment.rescheduled',
		'appointment',
		appointment.id,
		`${appointment.referenceCode} → ${date} ${time}`
	);
	return { ok: true };
}

export async function setAppointmentStatus(
	db: Db,
	businessId: string,
	userId: string,
	id: string,
	status: string
) {
	const [updated] = await db
		.update(s.appointments)
		.set({ status })
		.where(and(eq(s.appointments.id, id), eq(s.appointments.businessId, businessId)))
		.returning();
	if (!updated) return null;
	await audit(
		db,
		businessId,
		userId,
		`appointment.${status}`,
		'appointment',
		updated.id,
		updated.referenceCode
	);
	return updated;
}
