import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { mutationErrorMessage, mutationOpts, requireBusiness } from '#lib/server/api/context.ts';
import {
	inboxData,
	replyToConversation,
	setConversationStatus
} from '#lib/server/services/inbox.ts';
import type { Actions, PageServerLoad } from './$types';

const ok = (message: string) => ({ success: true, error: null as string | null, message });
const bad = (error: string) => fail(400, { success: false, error, message: null as string | null });

export const load: PageServerLoad = async ({ locals, platform, url }) => {
	const { db, business } = await requireBusiness(locals, platform);
	const { convRows, msgRows } = await inboxData(db, business.id);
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
				version: c.version,
				statusKey: crypto.randomUUID(),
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
		replyKey: crypto.randomUUID(),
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
	content: z.string().trim().min(1, 'اكتب رسالة أولًا').max(2000),
	idempotencyKey: z.string().uuid().optional()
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
		const conv = await replyToConversation(
			db,
			business.id,
			user.email,
			parsed.data.conversationId,
			parsed.data.content,
			parsed.data.idempotencyKey
		);
		if (!conv.ok)
			return fail(conv.error === 'not_found' ? 404 : 409, {
				success: false,
				error: mutationErrorMessage(conv.error, 'المحادثة غير موجودة'),
				message: null as string | null
			});
		return ok('تم إرسال الرد');
	},

	setStatus: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const parsed = statusSchema.safeParse(Object.fromEntries(formData.entries()));
		if (!parsed.success) return bad('حالة غير صالحة');
		const updated = await setConversationStatus(
			db,
			business.id,
			user.email,
			parsed.data.conversationId,
			parsed.data.status,
			mutationOpts(formData)
		);
		if (!updated.ok)
			return fail(updated.error === 'not_found' ? 404 : 409, {
				success: false,
				error: mutationErrorMessage(updated.error, 'المحادثة غير موجودة'),
				message: null as string | null
			});
		const labels: Record<string, string> = {
			open: 'أُعيد فتح المحادثة',
			escalated: 'تم تصعيد المحادثة لفريقك',
			closed: 'أُغلقت المحادثة'
		};
		return ok(labels[parsed.data.status]);
	}
};
