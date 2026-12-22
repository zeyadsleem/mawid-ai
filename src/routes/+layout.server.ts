import type { LayoutServerLoad } from './$types';
import { getDb } from '#lib/server/db/index.ts';
import { getBusinessForUser } from '#lib/server/services/booking.ts';

export const load: LayoutServerLoad = async ({ locals, platform }) => {
	let business = null;
	if (locals.user) {
		const membership = await getBusinessForUser(getDb(platform), locals.user.id);
		business = membership
			? {
					id: membership.business.id,
					name: membership.business.name,
					slug: membership.business.slug,
					role: membership.role,
					currency: membership.business.currency,
					timezone: membership.business.timezone
				}
			: null;
	}
	return {
		user: locals.user
			? { id: locals.user.id, name: locals.user.name, email: locals.user.email }
			: null,
		business
	};
};
