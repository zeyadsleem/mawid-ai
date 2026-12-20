import { error, fail, redirect } from '@sveltejs/kit';
import { and, desc, eq, ne } from 'drizzle-orm';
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

function parseTagsInput(raw: string): string[] {
	return [
		...new Set(
			raw
				.split(/[,،\n]/)
				.map((t) => t.trim().slice(0, 30))
				.filter(Boolean)
				.slice(0, 10)
		)
	];
}

async function requireClient(db: ReturnType<typeof getDb>, businessId: string, clientId: string) {
	const [client] = await db
		.select()
		.from(s.clients)
		.where(and(eq(s.clients.id, clientId), eq(s.clients.businessId, businessId)))
		.limit(1);
	return client ?? null;
}

export const load: PageServerLoad = async ({ locals, platform, params }) => {
	const { db, business, role } = await requireBusiness(locals, platform);
	const client = await requireClient(db, business.id, params.id);
	if (!client) error(404, 'العميل غير موجود');

	const rows = await db
		.select({ appointment: s.appointments, service: s.services, staff: s.staff })
		.from(s.appointments)
		.innerJoin(s.services, eq(s.appointments.serviceId, s.services.id))
		.innerJoin(s.staff, eq(s.appointments.staffId, s.staff.id))
		.where(and(eq(s.appointments.businessId, business.id), eq(s.appointments.clientId, client.id)))
		.orderBy(desc(s.appointments.startsAt))
		.limit(100);

	const appts = rows.map((r) => r.appointment);
	const completed = appts.filter((a) => a.status === 'completed');
	const spent = appts
		.filter((a) => a.status !== 'cancelled')
		.reduce((sum, a) => sum + a.priceSnapshot, 0);
	const now = new Date();

	const mode = (values: string[]) => {
		const counts = new Map<string, number>();
		for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
		return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
	};

	return {
		business: {
			id: business.id,
			name: business.name,
			slug: business.slug,
			role,
			currency: business.currency,
			timezone: business.timezone
		},
		client: {
			id: client.id,
			name: client.name,
			phone: client.phone,
			email: client.email,
			tags: safeTags(client.tags),
			notes: client.notes,
			createdAt: client.createdAt.toISOString(),
			lastVisitAt: completed[0]?.startsAt.toISOString() ?? client.lastVisitAt?.toISOString() ?? null
		},
		stats: {
			visits: completed.length,
			totalBookings: appts.length,
			spent,
			avgSpend: completed.length
				? Math.round(spent / Math.max(1, appts.filter((a) => a.status !== 'cancelled').length))
				: 0,
			noShows: appts.filter((a) => a.status === 'no_show').length,
			cancelled: appts.filter((a) => a.status === 'cancelled').length,
			upcoming: appts.filter(
				(a) => ['pending', 'confirmed'].includes(a.status) && a.startsAt >= now
			).length,
			favouriteService: mode(
				rows.filter((r) => r.appointment.status !== 'cancelled').map((r) => r.service.name)
			),
			favouriteStaff: mode(
				rows.filter((r) => r.appointment.status !== 'cancelled').map((r) => r.staff.name)
			)
		},
		history: rows.map((r) => ({
			id: r.appointment.id,
			referenceCode: r.appointment.referenceCode,
			startsAt: r.appointment.startsAt.toISOString(),
			endsAt: r.appointment.endsAt.toISOString(),
			status: r.appointment.status,
			source: r.appointment.source,
			price: r.appointment.priceSnapshot,
			notes: r.appointment.notes,
			serviceName: r.service.name,
			staffName: r.staff.name,
			staffColor: r.staff.color
		}))
	};
};

const notesSchema = z.object({ notes: z.string().trim().max(2000, 'الملاحظات طويلة جدًا') });
const tagsSchema = z.object({ tags: z.string().trim().max(300) });
const contactSchema = z.object({
	name: z.string().trim().min(2, 'الاسم قصير جدًا').max(80),
	phone: z.string().trim().min(7, 'رقم الهاتف غير صحيح').max(20),
	email: z.string().trim().email('البريد الإلكتروني غير صحيح').or(z.literal(''))
});

export const actions: Actions = {
	updateNotes: async ({ request, locals, platform, params }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const client = await requireClient(db, business.id, params.id);
		if (!client) return fail(404, { success: false, error: 'العميل غير موجود', message: null });
		const formData = await request.formData();
		const parsed = notesSchema.safeParse({ notes: String(formData.get('notes') ?? '') });
		if (!parsed.success) {
			return fail(400, {
				success: false,
				error: parsed.error.issues[0]?.message ?? 'بيانات غير صحيحة',
				message: null
			});
		}
		await db.update(s.clients).set({ notes: parsed.data.notes }).where(eq(s.clients.id, client.id));
		await audit(db, business.id, user.id, 'client.notes_updated', 'client', client.id, client.name);
		return { success: true, error: null, message: 'تم حفظ الملاحظات' };
	},

	updateTags: async ({ request, locals, platform, params }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const client = await requireClient(db, business.id, params.id);
		if (!client) return fail(404, { success: false, error: 'العميل غير موجود', message: null });
		const formData = await request.formData();
		const parsed = tagsSchema.safeParse({ tags: String(formData.get('tags') ?? '') });
		if (!parsed.success) {
			return fail(400, { success: false, error: 'الوسوم طويلة جدًا', message: null });
		}
		const tags = parseTagsInput(parsed.data.tags);
		await db
			.update(s.clients)
			.set({ tags: JSON.stringify(tags) })
			.where(eq(s.clients.id, client.id));
		await audit(
			db,
			business.id,
			user.id,
			'client.tags_updated',
			'client',
			client.id,
			tags.join(', ')
		);
		return { success: true, error: null, message: 'تم حفظ الوسوم' };
	},

	updateContact: async ({ request, locals, platform, params }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const client = await requireClient(db, business.id, params.id);
		if (!client) return fail(404, { success: false, error: 'العميل غير موجود', message: null });
		const formData = await request.formData();
		const parsed = contactSchema.safeParse({
			name: String(formData.get('name') ?? ''),
			phone: String(formData.get('phone') ?? ''),
			email: String(formData.get('email') ?? '')
		});
		if (!parsed.success) {
			return fail(400, {
				success: false,
				error: parsed.error.issues[0]?.message ?? 'بيانات غير صحيحة',
				message: null
			});
		}
		const [duplicate] = await db
			.select({ id: s.clients.id })
			.from(s.clients)
			.where(
				and(
					eq(s.clients.businessId, business.id),
					eq(s.clients.phone, parsed.data.phone),
					ne(s.clients.id, client.id)
				)
			)
			.limit(1);
		if (duplicate) {
			return fail(409, {
				success: false,
				error: 'يوجد عميل آخر مسجل بهذا الرقم',
				message: null
			});
		}
		await db
			.update(s.clients)
			.set({ name: parsed.data.name, phone: parsed.data.phone, email: parsed.data.email })
			.where(eq(s.clients.id, client.id));
		await audit(db, business.id, user.id, 'client.updated', 'client', client.id, parsed.data.name);
		return { success: true, error: null, message: 'تم حفظ بيانات التواصل' };
	}
};
