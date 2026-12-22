/**
 * Api-layer request context (single copy — was duplicated in 7 route files).
 * Wiring only: resolves session business via the booking service.
 */
import { redirect } from '@sveltejs/kit';
import { getDb } from '../db/index.ts';
import { getBusinessForUser } from '../services/booking.ts';

export async function requireBusiness(locals: App.Locals, platform: App.Platform | undefined) {
	if (!locals.user) redirect(303, '/login');
	const db = getDb(platform);
	const membership = await getBusinessForUser(db, locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	return { db, user: locals.user, business: membership.business, role: membership.role };
}
