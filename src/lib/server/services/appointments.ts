/** Appointments service: domain rules + db. Api layer maps results to HTTP. */
import { and, asc, eq, gte, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import {
	APPOINTMENT_STATUSES,
	allowedPreviousStatuses,
	isActiveStatus,
	type AppointmentStatus
} from '../../domain/booking';
import { zonedToUtc } from '../../shared/slots';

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

/**
 * Move keeping duration. The preliminary read only derives duration and
 * error mapping; the claim itself is one guarded UPDATE (active status +
 * interval-overlap NOT EXISTS inside the statement) batched with its audit
 * row, so a reschedule racing a new booking into the same interval has
 * exactly one winner and a cancelled appointment can never be moved.
 */
export async function rescheduleAppointment(
	db: Db,
	business: s.Business,
	userId: string,
	id: string,
	date: string,
	time: string,
	expectedStartsAtMs?: number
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

	const results = (await db.batch([
		db
			.update(s.appointments)
			.set({ startsAt: newStart, endsAt: newEnd })
			.where(
				sql`id = ${appointment.id} AND business_id = ${business.id}
					AND status IN ('pending', 'confirmed')
					AND NOT EXISTS (
						SELECT 1 FROM appointments AS other
						WHERE other.business_id = ${business.id}
							AND other.staff_id = ${appointment.staffId}
							AND other.id <> ${appointment.id}
							AND other.status IN ('pending', 'confirmed', 'completed')
							AND other.starts_at < ${newEnd.getTime()}
							AND other.ends_at > ${newStart.getTime()}
					)`
			)
			.returning({ id: s.appointments.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
				SELECT ${crypto.randomUUID()}, ${business.id}, ${userId}, 'appointment.rescheduled',
					'appointment', ${appointment.id},
					${`${appointment.referenceCode} → ${date} ${time}`}, ${Date.now()}
				WHERE changes() > 0
			`
		)
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true };

	// Lost the claim: distinguish why from current state.
	const [current] = await db
		.select()
		.from(s.appointments)
		.where(and(eq(s.appointments.id, id), eq(s.appointments.businessId, business.id)))
		.limit(1);
	if (!current) return { ok: false, code: 404, error: 'الموعد غير موجود' };
	// Lost-response replay: already at the requested target = success,
	// no second move and no second audit row.
	if (
		current.startsAt.getTime() === newStart.getTime() &&
		current.endsAt.getTime() === newEnd.getTime() &&
		isActiveStatus(current.status)
	)
		return { ok: true };
	if (!isActiveStatus(current.status))
		return { ok: false, code: 400, error: 'لا يمكن إعادة جدولة موعد مكتمل أو ملغي' };
	if (expectedStartsAtMs !== undefined && current.startsAt.getTime() !== expectedStartsAtMs)
		return {
			ok: false,
			code: 409,
			error: 'تغيّر وقت الموعد للتو، حدّث الصفحة وحاول مرة أخرى'
		};
	return {
		ok: false,
		code: 409,
		error: 'هذا الوقت متعارض مع موعد آخر لنفس الموظف، اختر وقتًا مختلفًا'
	};
}

export type StatusResult =
	| { ok: true; appointment: s.Appointment; changed: boolean }
	| { ok: false; code: 404 | 409; error: string };

/**
 * Conditional state-machine claim: the UPDATE only fires from a status the
 * domain allows into the target, batched with its audit row (changes()>0).
 * Concurrent conflicting transitions have exactly one winner; the loser
 * gets 409. Re-applying the current status is an idempotent success with
 * no second audit row. Terminal states can never be revived.
 */
export async function setAppointmentStatus(
	db: Db,
	businessId: string,
	userId: string,
	id: string,
	status: string
): Promise<StatusResult> {
	if (!(APPOINTMENT_STATUSES as readonly string[]).includes(status))
		return { ok: false, code: 409, error: 'حالة غير صالحة' };
	const target = status as AppointmentStatus;
	const allowed = allowedPreviousStatuses(target);

	// No transition leads into this status (e.g. back to pending): only the
	// idempotent same-status case can succeed.
	if (!allowed.length) {
		const [current] = await db
			.select()
			.from(s.appointments)
			.where(and(eq(s.appointments.id, id), eq(s.appointments.businessId, businessId)))
			.limit(1);
		if (!current) return { ok: false, code: 404, error: 'الموعد غير موجود' };
		if (current.status === target) return { ok: true, appointment: current, changed: false };
		return { ok: false, code: 409, error: 'لا يمكن إعادة الموعد إلى حالة الانتظار' };
	}

	const results = (await db.batch([
		db
			.update(s.appointments)
			.set({ status: target })
			.where(
				sql`id = ${id} AND business_id = ${businessId}
					AND status IN (${sql.join(
						allowed.map((a) => sql`${a}`),
						sql`, `
					)})`
			)
			.returning({ id: s.appointments.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
				SELECT ${crypto.randomUUID()}, ${businessId}, ${userId}, ${`appointment.${target}`},
					'appointment', appointments.id, appointments.reference_code, ${Date.now()}
				FROM appointments WHERE appointments.id = ${id} AND changes() > 0
			`
		)
	] as never)) as unknown[];
	const [current] = await db
		.select()
		.from(s.appointments)
		.where(and(eq(s.appointments.id, id), eq(s.appointments.businessId, businessId)))
		.limit(1);
	if (!current) return { ok: false, code: 404, error: 'الموعد غير موجود' };
	if ((results[0] as { id: string }[]).length)
		return { ok: true, appointment: current, changed: true };
	if (current.status === target) return { ok: true, appointment: current, changed: false };
	return {
		ok: false,
		code: 409,
		error: 'تغيّرت حالة الموعد للتو، حدّث الصفحة وحاول مرة أخرى'
	};
}
