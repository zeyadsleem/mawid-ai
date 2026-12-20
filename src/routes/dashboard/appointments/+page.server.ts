import { fail, redirect } from '@sveltejs/kit';
import { and, asc, eq, gt, gte, inArray, lt, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db/index.ts';
import * as s from '#lib/server/db/schema.ts';
import { audit, getBusinessForUser } from '#lib/server/domain.ts';
import { zonedToUtc } from '#lib/shared/slots.ts';

async function requireBusiness(locals: App.Locals, platform: App.Platform | undefined) {
	if (!locals.user) redirect(303, '/login');
	const db = getDb(platform);
	const membership = await getBusinessForUser(db, locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	return { db, user: locals.user, business: membership.business, role: membership.role };
}

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business, role } = await requireBusiness(locals, platform);

	// Wider window than GET /api/dashboard/appointments (upcoming-only) so the
	// completed / cancelled / no-show filter tabs have data to show.
	const since = new Date(Date.now() - 30 * 24 * 3_600_000);
	const rows = await db
		.select({ appointment: s.appointments, client: s.clients, service: s.services, staff: s.staff })
		.from(s.appointments)
		.innerJoin(s.clients, eq(s.appointments.clientId, s.clients.id))
		.innerJoin(s.services, eq(s.appointments.serviceId, s.services.id))
		.innerJoin(s.staff, eq(s.appointments.staffId, s.staff.id))
		.where(and(eq(s.appointments.businessId, business.id), gte(s.appointments.startsAt, since)))
		.orderBy(asc(s.appointments.startsAt))
		.limit(300);

	return {
		business: {
			id: business.id,
			name: business.name,
			slug: business.slug,
			role,
			currency: business.currency,
			timezone: business.timezone
		},
		appointments: rows.map((r) => ({
			id: r.appointment.id,
			referenceCode: r.appointment.referenceCode,
			startsAt: r.appointment.startsAt.toISOString(),
			endsAt: r.appointment.endsAt.toISOString(),
			status: r.appointment.status,
			source: r.appointment.source,
			price: r.appointment.priceSnapshot,
			notes: r.appointment.notes,
			clientId: r.client.id,
			clientName: r.client.name,
			clientPhone: r.client.phone,
			serviceName: r.service.name,
			staffName: r.staff.name,
			staffColor: r.staff.color
		}))
	};
};

const rescheduleSchema = z.object({
	id: z.string().min(1),
	date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'اختر تاريخًا صحيحًا'),
	time: z.string().regex(/^\d{2}:\d{2}$/, 'اختر وقتًا صحيحًا')
});

export const actions: Actions = {
	/**
	 * Move an appointment to a new local date/time, keeping its duration.
	 * Rejects (409) when the new interval overlaps another active
	 * (pending/confirmed) appointment for the same staff member.
	 */
	reschedule: async ({ request, locals, platform }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const raw = {
			id: String(formData.get('id') ?? ''),
			date: String(formData.get('date') ?? ''),
			time: String(formData.get('time') ?? '')
		};
		const parsed = rescheduleSchema.safeParse(raw);
		if (!parsed.success) {
			return fail(400, {
				success: false,
				error: parsed.error.issues[0]?.message ?? 'بيانات غير صحيحة',
				message: null,
				rescheduleId: raw.id
			});
		}
		const { id, date, time } = parsed.data;

		const [appointment] = await db
			.select()
			.from(s.appointments)
			.where(and(eq(s.appointments.id, id), eq(s.appointments.businessId, business.id)))
			.limit(1);
		if (!appointment) {
			return fail(404, {
				success: false,
				error: 'الموعد غير موجود',
				message: null,
				rescheduleId: id
			});
		}
		if (!['pending', 'confirmed'].includes(appointment.status)) {
			return fail(400, {
				success: false,
				error: 'لا يمكن إعادة جدولة موعد مكتمل أو ملغي',
				message: null,
				rescheduleId: id
			});
		}

		const [hh, mm] = time.split(':').map(Number);
		if (hh > 23 || mm > 59) {
			return fail(400, {
				success: false,
				error: 'اختر وقتًا صحيحًا',
				message: null,
				rescheduleId: id
			});
		}
		const durationMs = appointment.endsAt.getTime() - appointment.startsAt.getTime();
		const newStart = zonedToUtc(date, hh * 60 + mm, business.timezone);
		const newEnd = new Date(newStart.getTime() + durationMs);
		if (newStart.getTime() < Date.now() - 5 * 60_000) {
			return fail(400, {
				success: false,
				error: 'لا يمكن نقل الموعد إلى وقت مضى',
				message: null,
				rescheduleId: id
			});
		}

		const clashes = await db
			.select({ id: s.appointments.id })
			.from(s.appointments)
			.where(
				and(
					eq(s.appointments.businessId, business.id),
					eq(s.appointments.staffId, appointment.staffId),
					ne(s.appointments.id, appointment.id),
					inArray(s.appointments.status, ['pending', 'confirmed']),
					lt(s.appointments.startsAt, newEnd),
					gt(s.appointments.endsAt, newStart)
				)
			)
			.limit(1);
		if (clashes.length) {
			return fail(409, {
				success: false,
				error: 'هذا الوقت متعارض مع موعد آخر لنفس الموظف، اختر وقتًا مختلفًا',
				message: null,
				rescheduleId: id
			});
		}

		await db
			.update(s.appointments)
			.set({ startsAt: newStart, endsAt: newEnd })
			.where(eq(s.appointments.id, appointment.id));
		await audit(
			db,
			business.id,
			user.id,
			'appointment.rescheduled',
			'appointment',
			appointment.id,
			`${appointment.referenceCode} → ${date} ${time}`
		);
		return {
			success: true,
			error: null,
			message: 'تمت إعادة جدولة الموعد بنجاح',
			rescheduleId: id
		};
	}
};
