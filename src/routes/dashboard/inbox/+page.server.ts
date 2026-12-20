import { fail, redirect } from '@sveltejs/kit';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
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

export const load: PageServerLoad = async ({ locals, platform, url }) => {
	const { db, business } = await requireBusiness(locals, platform);
	const convRows = await db
		.select()
		.from(s.conversations)
		.where(eq(s.conversations.businessId, business.id))
		.orderBy(desc(s.conversations.createdAt))
		.limit(100);

	const ids = convRows.map((c) => c.id);
	const msgRows = ids.length
		? await db
				.select()
				.from(s.messages)
				.where(inArray(s.messages.conversationId, ids))
				.orderBy(asc(s.messages.createdAt))
		: [];
	const byConv = new Map<string, typeof msgRows>();
	for (const m of msgRows) {
		const list = byConv.get(m.conversationId) ?? [];
		list.push(m);
		byConv.set(m.conversationId, list);
	}

	const conversations = convRows
		.map((c) => {
			const msgs = byConv.get(c.id) ?? [];
			const last = msgs[msgs.length - 1];
			return {
				id: c.id,
				clientName: c.clientName,
				channel: c.channel,
				status: c.status,
				createdAt: c.createdAt.toISOString(),
				messageCount: msgs.length,
				lastMessage: last ? last.content : '',
				lastRole: last ? last.role : '',
				lastAt: last ? last.createdAt.toISOString() : c.createdAt.toISOString()
			};
		})
		.sort((a, b) => b.lastAt.localeCompare(a.lastAt));

	const requested = url.searchParams.get('c');
	const selected =
		conversations.find((c) => c.id === requested) ??
		conversations.find((c) => c.status === 'escalated') ??
		conversations[0] ??
		null;

	const thread = selected
		? (byConv.get(selected.id) ?? []).map((m) => ({
				id: m.id,
				role: m.role,
				content: m.content,
				createdAt: m.createdAt.toISOString()
			}))
		: [];

	return {
		conversations,
		selectedId: selected?.id ?? null,
		thread,
		stats: {
			total: conversations.length,
			open: conversations.filter((c) => c.status === 'open').length,
			escalated: conversations.filter((c) => c.status === 'escalated').length,
			closed: conversations.filter((c) => c.status === 'closed').length
		},
		slug: business.slug
	};
};

const replySchema = z.object({
	conversationId: z.string().min(1),
	content: z.string().trim().min(1, 'اكتب رسالة أولًا').max(2000)
});

const statusSchema = z.object({
	conversationId: z.string().min(1),
	status: z.enum(['open', 'escalated', 'closed'])
});

export const actions: Actions = {
	reply: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = replySchema.safeParse(Object.fromEntries((await request.formData()).entries()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'رسالة غير صالحة');
		const [conv] = await db
			.select()
			.from(s.conversations)
			.where(
				and(
					eq(s.conversations.id, parsed.data.conversationId),
					eq(s.conversations.businessId, business.id)
				)
			)
			.limit(1);
		if (!conv) return bad('المحادثة غير موجودة');
		await db.insert(s.messages).values({
			conversationId: conv.id,
			role: 'staff',
			content: parsed.data.content
		});
		// A human reply takes the conversation over from the AI.
		if (conv.status !== 'open') {
			await db
				.update(s.conversations)
				.set({ status: 'open' })
				.where(eq(s.conversations.id, conv.id));
		}
		await audit(
			db,
			business.id,
			user.email,
			'inbox.reply',
			'conversation',
			conv.id,
			conv.clientName
		);
		return ok('تم إرسال الرد');
	},

	setStatus: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = statusSchema.safeParse(Object.fromEntries((await request.formData()).entries()));
		if (!parsed.success) return bad('حالة غير صالحة');
		const updated = await db
			.update(s.conversations)
			.set({ status: parsed.data.status })
			.where(
				and(
					eq(s.conversations.id, parsed.data.conversationId),
					eq(s.conversations.businessId, business.id)
				)
			)
			.returning();
		if (!updated.length) return bad('المحادثة غير موجودة');
		await audit(
			db,
			business.id,
			user.email,
			`inbox.${parsed.data.status}`,
			'conversation',
			parsed.data.conversationId,
			updated[0].clientName
		);
		const labels: Record<string, string> = {
			open: 'أُعيد فتح المحادثة',
			escalated: 'تم تصعيد المحادثة لفريقك',
			closed: 'أُغلقت المحادثة'
		};
		return ok(labels[parsed.data.status]);
	}
};
