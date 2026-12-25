import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { requireBusiness } from '#lib/server/api/context.ts';
import {
	listAppointmentsWindow,
	rescheduleAppointment
} from '#lib/server/services/appointments.ts';

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business, role } = await requireBusiness(locals, platform);

	const rows = await listAppointmentsWindow(db, business.id);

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
	time: z.string().regex(/^\d{2}:\d{2}$/, 'اختر وقتًا صحيحًا'),
	// CAS: the start time this tab saw; a concurrent move makes us stale.
	expectedStartsAt: z.string().datetime().optional()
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
			time: String(formData.get('time') ?? ''),
			expectedStartsAt: String(formData.get('expectedStartsAt') ?? '') || undefined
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
		const { id, date, time, expectedStartsAt } = parsed.data;
		const result = await rescheduleAppointment(
			db,
			business,
			user.id,
			id,
			date,
			time,
			expectedStartsAt ? Date.parse(expectedStartsAt) : undefined
		);
		if (!result.ok) {
			return fail(result.code, {
				success: false,
				error: result.error,
				message: null,
				rescheduleId: id
			});
		}
		return {
			success: true,
			error: null,
			message: 'تمت إعادة جدولة الموعد بنجاح',
			rescheduleId: id
		};
	}
};
