import { fail, redirect } from '@sveltejs/kit';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '#lib/server/db/index.ts';
import * as s from '#lib/server/db/schema.ts';
import { audit, getBusinessForUser } from '#lib/server/domain.ts';
import type { Actions, PageServerLoad } from './$types';

async function requireBusiness(locals: App.Locals, platform: App.Platform | undefined) {
	if (!locals.user) redirect(303, '/login');
	const db = getDb(platform);
	const membership = await getBusinessForUser(db, locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	return { db, business: membership.business, role: membership.role, user: locals.user };
}

const ok = (message: string) => ({ success: true, error: null as string | null, message });
const bad = (error: string) => fail(400, { success: false, error, message: null as string | null });

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business } = await requireBusiness(locals, platform);
	const [ruleRows, webhookRows, outboxRows] = await Promise.all([
		db
			.select()
			.from(s.reminderRules)
			.where(eq(s.reminderRules.businessId, business.id))
			.orderBy(asc(s.reminderRules.createdAt)),
		db
			.select()
			.from(s.webhooks)
			.where(eq(s.webhooks.businessId, business.id))
			.orderBy(asc(s.webhooks.createdAt)),
		db
			.select()
			.from(s.outbox)
			.where(eq(s.outbox.businessId, business.id))
			.orderBy(desc(s.outbox.createdAt))
			.limit(50)
	]);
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
		const [row] = await db
			.insert(s.reminderRules)
			.values({ businessId: business.id, ...parsed.data })
			.returning();
		await audit(db, business.id, user.email, 'rule.created', 'reminder_rule', row.id, row.name);
		return ok('تمت إضافة قاعدة التذكير');
	},

	toggleRule: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const [row] = await db
			.select()
			.from(s.reminderRules)
			.where(and(eq(s.reminderRules.id, id), eq(s.reminderRules.businessId, business.id)))
			.limit(1);
		if (!row) return bad('القاعدة غير موجودة');
		await db.update(s.reminderRules).set({ active: !row.active }).where(eq(s.reminderRules.id, id));
		await audit(
			db,
			business.id,
			user.email,
			row.active ? 'rule.deactivated' : 'rule.activated',
			'reminder_rule',
			id,
			row.name
		);
		return ok(row.active ? 'تم إيقاف القاعدة' : 'تم تفعيل القاعدة');
	},

	deleteRule: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await db
			.delete(s.reminderRules)
			.where(and(eq(s.reminderRules.id, id), eq(s.reminderRules.businessId, business.id)))
			.returning();
		if (!deleted.length) return bad('القاعدة غير موجودة');
		await audit(db, business.id, user.email, 'rule.deleted', 'reminder_rule', id, deleted[0].name);
		return ok('تم حذف القاعدة');
	},

	createWebhook: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = webhookSchema.safeParse(
			Object.fromEntries((await request.formData()).entries())
		);
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const [row] = await db
			.insert(s.webhooks)
			.values({ businessId: business.id, url: parsed.data.url, events: parsed.data.events })
			.returning();
		await audit(db, business.id, user.email, 'webhook.created', 'webhook', row.id, row.url);
		return ok('تمت إضافة الـ Webhook');
	},

	toggleWebhook: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const [row] = await db
			.select()
			.from(s.webhooks)
			.where(and(eq(s.webhooks.id, id), eq(s.webhooks.businessId, business.id)))
			.limit(1);
		if (!row) return bad('الـ Webhook غير موجود');
		await db.update(s.webhooks).set({ active: !row.active }).where(eq(s.webhooks.id, id));
		await audit(
			db,
			business.id,
			user.email,
			row.active ? 'webhook.deactivated' : 'webhook.activated',
			'webhook',
			id,
			row.url
		);
		return ok(row.active ? 'تم إيقاف الـ Webhook' : 'تم تفعيل الـ Webhook');
	},

	deleteWebhook: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await db
			.delete(s.webhooks)
			.where(and(eq(s.webhooks.id, id), eq(s.webhooks.businessId, business.id)))
			.returning();
		if (!deleted.length) return bad('الـ Webhook غير موجود');
		await audit(db, business.id, user.email, 'webhook.deleted', 'webhook', id, deleted[0].url);
		return ok('تم حذف الـ Webhook');
	}
};
