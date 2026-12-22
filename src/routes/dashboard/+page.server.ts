import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getDb } from '#lib/server/db/index.ts';
import {
	dashboardStats,
	getBusinessForUser,
	upcomingAppointments
} from '#lib/server/services/booking.ts';

export const load: PageServerLoad = async ({ locals, platform }) => {
	if (!locals.user) redirect(303, '/login');
	const db = getDb(platform);
	const membership = await getBusinessForUser(db, locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	const { business, role } = membership;

	const [stats, upcoming] = await Promise.all([
		dashboardStats(db, business),
		upcomingAppointments(db, business.id, 8)
	]);

	return {
		business: {
			id: business.id,
			name: business.name,
			slug: business.slug,
			role,
			currency: business.currency,
			timezone: business.timezone
		},
		userName: locals.user.name,
		stats,
		upcoming: upcoming.map((r) => ({
			id: r.appointment.id,
			referenceCode: r.appointment.referenceCode,
			startsAt: r.appointment.startsAt.toISOString(),
			endsAt: r.appointment.endsAt.toISOString(),
			status: r.appointment.status,
			source: r.appointment.source,
			price: r.appointment.priceSnapshot,
			clientId: r.client.id,
			clientName: r.client.name,
			clientPhone: r.client.phone,
			serviceName: r.service.name,
			staffName: r.staff.name,
			staffColor: r.staff.color
		}))
	};
};
