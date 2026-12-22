import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { requireBusiness } from '#lib/server/api/context.ts';
import {
	automationsData,
	createRule,
	createWebhook,
	deleteRule,
	deleteWebhook,
	isSafeWebhookUrl,
	toggleRule,
	toggleWebhook
} from '#lib/server/services/automations.ts';
import type { Actions, PageServerLoad } from './$types';

const ok = (message: string) => ({ success: true, error: null as string | null, message });
const bad = (error: string) => fail(400, { success: false, error, message: null as string | null });

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business } = await requireBusiness(locals, platform);
	const { ruleRows, webhookRows, outboxRows } = await automationsData(db, business.id);
	return {
		rules: ruleRows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
		webhooks: webhookRows.map((r) => ({
			id: r.id,
			url: r.url,
			events: r.events,
			active: r.active,
			createdAt: r.createdAt.toISOString()
		})),
		// Same shape as GET /api/dashboard/outbox so it can seed TanStack Query.
		outbox: outboxRows.map((r) => ({
			...r,
			scheduledFor: r.scheduledFor.toISOString(),
			sentAt: r.sentAt?.toISOString() ?? null,
			createdAt: r.createdAt.toISOString()
		}))
	};
};

const ruleSchema = z.object({
	name: z.string().trim().min(2, 'اسم القاعدة قصير جدًا').max(80),
	trigger: z.enum(['before_appointment', 'booking_created', 'after_visit']),
	offsetHours: z.coerce
		.number()
		.int()
		.min(0)
		.max(24 * 30),
	channel: z.enum(['whatsapp', 'email', 'sms']),
	template: z.string().trim().min(5, 'نص الرسالة قصير جدًا').max(1000)
});

const webhookSchema = z.object({
	url: z.url('أدخل رابطًا صحيحًا يبدأ بـ https://'),
	events: z.string().trim().min(1).max(200).default('booking.created')
});

export const actions: Actions = {
	createRule: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = ruleSchema.safeParse(Object.fromEntries((await request.formData()).entries()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		await createRule(db, business.id, user.email, parsed.data);
		return ok('تمت إضافة قاعدة التذكير');
	},

	toggleRule: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const row = await toggleRule(db, business.id, user.email, id);
		if (!row) return bad('القاعدة غير موجودة');
		return ok(row.active ? 'تم إيقاف القاعدة' : 'تم تفعيل القاعدة');
	},

	deleteRule: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await deleteRule(db, business.id, user.email, id);
		if (!deleted) return bad('القاعدة غير موجودة');
		return ok('تم حذف القاعدة');
	},

	createWebhook: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = webhookSchema.safeParse(
			Object.fromEntries((await request.formData()).entries())
		);
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		if (!isSafeWebhookUrl(parsed.data.url))
			return bad('رابط الـ Webhook يجب أن يكون https عامًا وآمنًا');
		await createWebhook(db, business.id, user.email, parsed.data.url, parsed.data.events);
		return ok('تمت إضافة الـ Webhook');
	},

	toggleWebhook: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const row = await toggleWebhook(db, business.id, user.email, id);
		if (!row) return bad('الـ Webhook غير موجود');
		return ok(row.active ? 'تم إيقاف الـ Webhook' : 'تم تفعيل الـ Webhook');
	},

	deleteWebhook: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await deleteWebhook(db, business.id, user.email, id);
		if (!deleted) return bad('الـ Webhook غير موجود');
		return ok('تم حذف الـ Webhook');
	}
};
