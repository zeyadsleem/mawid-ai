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

/** Per-intent idempotency key + CAS version from hidden form fields. */
export function mutationOpts(formData: FormData) {
	const key = String(formData.get('idempotencyKey') ?? '');
	const version = Number(formData.get('version') ?? '');
	return {
		idempotencyKey: key || undefined,
		expectedVersion: Number.isInteger(version) && version >= 1 ? version : undefined
	};
}

/** Arabic user message for a failed mutation result. */
export function mutationErrorMessage(error: string, notFound: string): string {
	if (error === 'not_found') return notFound;
	if (error === 'stale') return 'عدّل شخص آخر البيانات للتو، حدّث الصفحة وحاول مرة أخرى.';
	if (error === 'duplicate') return 'يوجد سجل مسجل بهذه البيانات بالفعل.';
	return 'طلب مكرر ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.';
}
