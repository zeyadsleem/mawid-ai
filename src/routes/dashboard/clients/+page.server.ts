import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { mutationOpts, requireBusiness } from '#lib/server/api/context.ts';
import { clientsWithAppointments, createClient } from '#lib/server/services/clients.ts';
import { safeTags } from '#lib/shared/tags.ts';

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business, role } = await requireBusiness(locals, platform);

	const { clientRows, appts } = await clientsWithAppointments(db, business.id);

	return {
		addClientKey: crypto.randomUUID(),
		business: {
			id: business.id,
			name: business.name,
			slug: business.slug,
			role,
			currency: business.currency,
			timezone: business.timezone
		},
		// Same shape as GET /api/dashboard/clients so TanStack Query can swap
		// SSR initial data for a refetch without remapping.
		clients: clientRows.map((cl) => {
			const mine = appts.filter((a) => a.clientId === cl.id);
			return {
				id: cl.id,
				name: cl.name,
				phone: cl.phone,
				email: cl.email,
				tags: safeTags(cl.tags),
				notes: cl.notes,
				visits: mine.filter((a) => a.status === 'completed').length,
				totalBookings: mine.length,
				spent: mine
					.filter((a) => a.status !== 'cancelled')
					.reduce((sum, a) => sum + a.priceSnapshot, 0),
				createdAt: cl.createdAt.toISOString(),
				lastVisitAt: cl.lastVisitAt?.toISOString() ?? null
			};
		})
	};
};

const addClientSchema = z.object({
	name: z.string().trim().min(2, 'اسم العميل قصير جدًا').max(80),
	phone: z.string().trim().min(7, 'رقم الهاتف غير صحيح').max(20),
	email: z.string().trim().email('البريد الإلكتروني غير صحيح').or(z.literal('')),
	tags: z.string().trim().max(200),
	notes: z.string().trim().max(1000)
});

export const actions: Actions = {
	addClient: async ({ request, locals, platform }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const values = {
			name: String(formData.get('name') ?? ''),
			phone: String(formData.get('phone') ?? ''),
			email: String(formData.get('email') ?? ''),
			tags: String(formData.get('tags') ?? ''),
			notes: String(formData.get('notes') ?? '')
		};
		const parsed = addClientSchema.safeParse(values);
		if (!parsed.success) {
			return fail(400, {
				success: false,
				error: parsed.error.issues[0]?.message ?? 'بيانات غير صحيحة',
				message: null,
				values
			});
		}

		const created = await createClient(
			db,
			business.id,
			user.id,
			parsed.data,
			mutationOpts(formData)
		);
		if (!created.ok) {
			return fail(409, {
				success: false,
				error:
					created.error === 'duplicate'
						? 'يوجد عميل مسجل بهذا الرقم بالفعل'
						: 'طلب مكرر ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.',
				message: null,
				values
			});
		}
		return {
			success: true,
			error: null,
			message: `تمت إضافة العميل ${created.value.name}`,
			values: null
		};
	}
};
