import { fail, redirect } from '@sveltejs/kit';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { getDb } from '#lib/server/db/index.ts';
import * as s from '#lib/server/db/schema.ts';
import { audit, getBusinessForUser } from '#lib/server/domain.ts';

async function requireBusiness(locals: App.Locals, platform: App.Platform | undefined) {
	if (!locals.user) redirect(303, '/login');
	const db = getDb(platform);
	const membership = await getBusinessForUser(db, locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	return { db, user: locals.user, business: membership.business, role: membership.role };
}

function safeTags(raw: string): string[] {
	try {
		const parsed = JSON.parse(raw) as unknown;
		return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
	} catch {
		return [];
	}
}

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business, role } = await requireBusiness(locals, platform);

	const [clientRows, appts] = await Promise.all([
		db
			.select()
			.from(s.clients)
			.where(eq(s.clients.businessId, business.id))
			.orderBy(desc(s.clients.createdAt)),
		db.select().from(s.appointments).where(eq(s.appointments.businessId, business.id))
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

		const [existing] = await db
			.select({ id: s.clients.id })
			.from(s.clients)
			.where(and(eq(s.clients.businessId, business.id), eq(s.clients.phone, parsed.data.phone)))
			.limit(1);
		if (existing) {
			return fail(409, {
				success: false,
				error: 'يوجد عميل مسجل بهذا الرقم بالفعل',
				message: null,
				values
			});
		}

		const tags = [
			...new Set(
				parsed.data.tags
					.split(/[,،\n]/)
					.map((t) => t.trim())
					.filter(Boolean)
					.slice(0, 10)
			)
		];
		const [client] = await db
			.insert(s.clients)
			.values({
				businessId: business.id,
				name: parsed.data.name,
				phone: parsed.data.phone,
				email: parsed.data.email,
				tags: JSON.stringify(tags.length ? tags : ['جديد']),
				notes: parsed.data.notes
			})
			.returning();
		await audit(db, business.id, user.id, 'client.created', 'client', client.id, client.name);
		return { success: true, error: null, message: `تمت إضافة العميل ${client.name}`, values: null };
	}
};
