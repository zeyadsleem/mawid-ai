import { error, fail } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import { mutationErrorMessage, mutationOpts, requireBusiness } from '#lib/server/api/context.ts';
import {
	clientHistory,
	getClient,
	parseTagsInput,
	updateClientContact,
	updateClientNotes,
	updateClientTags
} from '#lib/server/services/clients.ts';
import { safeTags } from '#lib/shared/tags.ts';

export const load: PageServerLoad = async ({ locals, platform, params }) => {
	const { db, business, role } = await requireBusiness(locals, platform);
	const client = await getClient(db, business.id, params.id);
	if (!client) error(404, 'العميل غير موجود');

	const rows = await clientHistory(db, business.id, client.id);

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
		notesKey: crypto.randomUUID(),
		tagsKey: crypto.randomUUID(),
		contactKey: crypto.randomUUID(),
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
			version: client.version,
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
		const client = await getClient(db, business.id, params.id);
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
		const updated = await updateClientNotes(
			db,
			business.id,
			user.id,
			client,
			parsed.data.notes,
			mutationOpts(formData)
		);
		if (!updated.ok)
			return fail(409, {
				success: false,
				error: mutationErrorMessage(updated.error, 'العميل غير موجود'),
				message: null
			});
		return { success: true, error: null, message: 'تم حفظ الملاحظات' };
	},

	updateTags: async ({ request, locals, platform, params }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const client = await getClient(db, business.id, params.id);
		if (!client) return fail(404, { success: false, error: 'العميل غير موجود', message: null });
		const formData = await request.formData();
		const parsed = tagsSchema.safeParse({ tags: String(formData.get('tags') ?? '') });
		if (!parsed.success) {
			return fail(400, { success: false, error: 'الوسوم طويلة جدًا', message: null });
		}
		const tags = parseTagsInput(parsed.data.tags, 30);
		const updated = await updateClientTags(
			db,
			business.id,
			user.id,
			client.id,
			tags,
			mutationOpts(formData)
		);
		if (!updated.ok)
			return fail(409, {
				success: false,
				error: mutationErrorMessage(updated.error, 'العميل غير موجود'),
				message: null
			});
		return { success: true, error: null, message: 'تم حفظ الوسوم' };
	},

	updateContact: async ({ request, locals, platform, params }) => {
		const { db, user, business } = await requireBusiness(locals, platform);
		const client = await getClient(db, business.id, params.id);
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
		const updated = await updateClientContact(
			db,
			business.id,
			user.id,
			client.id,
			parsed.data,
			mutationOpts(formData)
		);
		if (!updated.ok) {
			return fail(409, {
				success: false,
				error:
					updated.error === 'duplicate'
						? 'يوجد عميل آخر مسجل بهذا الرقم'
						: mutationErrorMessage(updated.error, 'العميل غير موجود'),
				message: null
			});
		}
		return { success: true, error: null, message: 'تم حفظ بيانات التواصل' };
	}
};
