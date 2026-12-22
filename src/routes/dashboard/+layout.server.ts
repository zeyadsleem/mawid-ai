import { redirect } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getDb } from '#lib/server/db/index.ts';
import { getBusinessForUser } from '#lib/server/services/booking.ts';

export const load: LayoutServerLoad = async ({ locals, platform }) => {
	if (!locals.user) redirect(303, '/login');
	const membership = await getBusinessForUser(getDb(platform), locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	return { businessFull: membership.business, role: membership.role };
};
