/** Inbox + public chat persistence service. */
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';
import { audit } from './booking';

export async function inboxData(db: Db, businessId: string) {
	const convRows = await db
		.select()
		.from(s.conversations)
		.where(eq(s.conversations.businessId, businessId))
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
	return { convRows, msgRows };
}

export async function replyToConversation(
	db: Db,
	businessId: string,
	actor: string,
	conversationId: string,
	content: string
) {
	const [conv] = await db
		.select()
		.from(s.conversations)
		.where(and(eq(s.conversations.id, conversationId), eq(s.conversations.businessId, businessId)))
		.limit(1);
	if (!conv) return null;
	await db.insert(s.messages).values({ conversationId: conv.id, role: 'staff', content });
	// A human reply takes the conversation over from the AI.
	if (conv.status !== 'open')
		await db.update(s.conversations).set({ status: 'open' }).where(eq(s.conversations.id, conv.id));
	await audit(db, businessId, actor, 'inbox.reply', 'conversation', conv.id, conv.clientName);
	return conv;
}

export async function setConversationStatus(
	db: Db,
	businessId: string,
	actor: string,
	conversationId: string,
	status: string
) {
	const updated = await db
		.update(s.conversations)
		.set({ status })
		.where(and(eq(s.conversations.id, conversationId), eq(s.conversations.businessId, businessId)))
		.returning();
	if (!updated.length) return null;
	await audit(
		db,
		businessId,
		actor,
		`inbox.${status}`,
		'conversation',
		conversationId,
		updated[0].clientName
	);
	return updated[0];
}

/** Public chat: persist user msg, run reply fn, persist assistant msg. */
export async function publicChat(
	db: Db,
	business: s.Business,
	input: { message: string; conversationId?: string; clientName?: string },
	replyFn: (
		message: string,
		conversationId: string
	) => Promise<{ reply: string; escalated?: boolean }>
) {
	let convId = input.conversationId;
	if (!convId) {
		const [conv] = await db
			.insert(s.conversations)
			.values({ businessId: business.id, clientName: input.clientName || 'زائر', channel: 'web' })
			.returning();
		convId = conv.id;
	}
	await db
		.insert(s.messages)
		.values({ conversationId: convId, role: 'user', content: input.message });
	const reply = await replyFn(input.message, convId);
	await db
		.insert(s.messages)
		.values({ conversationId: convId, role: 'assistant', content: reply.reply });
	if (reply.escalated)
		await db
			.update(s.conversations)
			.set({ status: 'escalated' })
			.where(eq(s.conversations.id, convId));
	return { conversationId: convId, ...reply };
}
