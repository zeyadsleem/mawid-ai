/** Inbox + public chat persistence service. */
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import type { UpdatedRef } from './catalog';
import {
	auditInsert,
	auditLanded,
	checkReplay,
	claimFor,
	keyRecordInsertSql,
	keyUnused,
	type MutationOpts,
	type MutationResult
} from './idempotency';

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

export type ReplyResult =
	| { ok: true; replayed: boolean }
	| { ok: false; error: 'not_found' | 'idempotency_conflict' };

/**
 * Staff reply, tenant-guarded inside the INSERT itself and deduplicated
 * by the client's per-message key: a double-tap or lost-response retry
 * inserts one message, one takeover transition, one audit row.
 */
export async function replyToConversation(
	db: Db,
	businessId: string,
	actor: string,
	conversationId: string,
	content: string,
	clientMessageId?: string
): Promise<ReplyResult> {
	const msgId = crypto.randomUUID();
	const key = clientMessageId?.trim() || crypto.randomUUID();
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'inbox.reply',
		'conversation',
		conversationId,
		'',
		sql`EXISTS (SELECT 1 FROM messages WHERE id = ${msgId})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.messages,
			sql`
				SELECT ${msgId}, conversations.id, 'staff', ${content}, ${Date.now()}, ${key}
				FROM conversations
				WHERE conversations.id = ${conversationId}
					AND conversations.business_id = ${businessId}
			`
		)
			.onConflictDoNothing({
				target: [s.messages.conversationId, s.messages.clientMessageId]
			})
			.returning({ id: s.messages.id }),
		// A human reply takes the conversation over from the AI — only when
		// this request actually inserted the message.
		db
			.update(s.conversations)
			.set({ status: 'open', version: sql`version + 1` })
			.where(
				sql`id = ${conversationId} AND business_id = ${businessId} AND status != 'open'
					AND EXISTS (SELECT 1 FROM messages WHERE id = ${msgId})`
			),
		audit.statement
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, replayed: false };
	// Nothing inserted: replay of the same key, a key reused with different
	// content, or a conversation that is not this business's.
	const [existing] = await db
		.select()
		.from(s.messages)
		.where(and(eq(s.messages.conversationId, conversationId), eq(s.messages.clientMessageId, key)))
		.limit(1);
	if (existing) {
		// The existing row must belong to this tenant before we call it a
		// replay — otherwise this is a cross-tenant probe, answered 404.
		const [conv] = await db
			.select({ id: s.conversations.id })
			.from(s.conversations)
			.where(
				and(eq(s.conversations.id, conversationId), eq(s.conversations.businessId, businessId))
			)
			.limit(1);
		if (!conv) return { ok: false, error: 'not_found' };
		if (existing.content !== content || existing.role !== 'staff')
			return { ok: false, error: 'idempotency_conflict' };
		return { ok: true, replayed: true };
	}
	return { ok: false, error: 'not_found' };
}

/**
 * Desired-state conversation status with CAS: same status is an
 * idempotent no-op (no bump, no audit); a change from a stale tab is
 * `stale` instead of silently overriding the newer decision.
 */
export async function setConversationStatus(
	db: Db,
	businessId: string,
	actor: string,
	conversationId: string,
	status: string,
	opts?: MutationOpts
): Promise<MutationResult<UpdatedRef>> {
	const claim = await claimFor('conversation.set_status', { id: conversationId, status }, opts);
	const prior = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const expected = opts?.expectedVersion;
	const audit = auditInsert(
		db,
		businessId,
		actor,
		`inbox.${status}`,
		'conversation',
		conversationId,
		'',
		sql`changes() > 0`
	);
	const results = (await db.batch([
		db
			.update(s.conversations)
			.set({ status, version: sql`version + 1` })
			.where(
				sql`id = ${conversationId} AND business_id = ${businessId} AND status != ${status}
					${expected !== undefined ? sql`AND version = ${expected}` : sql``}
					AND ${keyUnused(businessId, claim)}`
			)
			.returning({ version: s.conversations.version }),
		audit.statement,
		keyRecordInsertSql(
			db,
			businessId,
			claim,
			sql`json_object('id', ${conversationId}, 'version',
				(SELECT version FROM conversations WHERE id = ${conversationId}))`,
			sql`EXISTS (SELECT 1 FROM conversations WHERE id = ${conversationId}
				AND business_id = ${businessId} AND status = ${status}
				${expected !== undefined ? sql`AND version IN (${expected}, ${expected + 1})` : sql``})`
		)
	] as never)) as unknown[];
	const changed = results[0] as { version: number }[];
	const [row] = await db
		.select()
		.from(s.conversations)
		.where(and(eq(s.conversations.id, conversationId), eq(s.conversations.businessId, businessId)))
		.limit(1);
	if (!row) return { ok: false, error: 'not_found' };
	if (changed.length)
		return {
			ok: true,
			value: { id: conversationId, version: changed[0].version },
			replayed: false
		};
	const twin = await checkReplay<UpdatedRef>(db, businessId, claim);
	if (twin.state === 'conflict') return twin.result;
	if (row.status === status) {
		if (expected !== undefined && row.version !== expected && twin.state === 'none')
			return { ok: false, error: 'stale' };
		if (twin.state === 'replay') return twin.result;
		return {
			ok: true,
			value: { id: conversationId, version: row.version },
			replayed: true
		};
	}
	return { ok: false, error: 'stale' };
}

export type PublicChatResult =
	| {
			ok: true;
			conversationId: string;
			reply: string;
			escalated?: boolean;
			replayed: boolean;
	  }
	| { ok: false; error: 'not_found' | 'idempotency_conflict' };

/**
 * Public chat: persist user msg, run reply fn, persist assistant msg.
 *
 * Tenant isolation (2026-12-25 audit — was broken): a supplied
 * conversationId is only honoured when the conversation belongs to THIS
 * business; another tenant's id is answered as not_found and nothing is
 * written. A fresh client-generated conversationId is created owned by
 * this business (insert-or-ignore + ownership re-check, so two racing
 * first messages converge on one conversation).
 *
 * Dedupe: the client's per-message key is unique per conversation for
 * both the user row and the derived assistant row (`<key>:reply`), so a
 * retry storm stores exactly one exchange and replays the same reply;
 * the same key with a different message is a 409.
 */
export async function publicChat(
	db: Db,
	business: s.Business,
	input: {
		message: string;
		conversationId?: string;
		clientName?: string;
		clientMessageId?: string;
	},
	replyFn: (
		message: string,
		conversationId: string
	) => Promise<{ reply: string; escalated?: boolean }>
): Promise<PublicChatResult> {
	const convId = input.conversationId?.trim() || crypto.randomUUID();
	const clientMessageId = input.clientMessageId?.trim() || crypto.randomUUID();

	// Claim-or-verify the conversation for this tenant, atomically.
	await db
		.insert(s.conversations)
		.values({
			id: convId,
			businessId: business.id,
			clientName: input.clientName || 'زائر',
			channel: 'web'
		})
		.onConflictDoNothing({ target: s.conversations.id });
	const [conv] = await db
		.select()
		.from(s.conversations)
		.where(and(eq(s.conversations.id, convId), eq(s.conversations.businessId, business.id)))
		.limit(1);
	if (!conv) return { ok: false, error: 'not_found' };

	const userMsgId = crypto.randomUUID();
	const inserted = await db
		.insert(s.messages)
		.values({
			id: userMsgId,
			conversationId: convId,
			role: 'user',
			content: input.message,
			clientMessageId
		})
		.onConflictDoNothing({
			target: [s.messages.conversationId, s.messages.clientMessageId]
		})
		.returning({ id: s.messages.id });

	if (!inserted.length) {
		// Replay (or key reuse): the original exchange decides.
		const [existing] = await db
			.select()
			.from(s.messages)
			.where(
				and(eq(s.messages.conversationId, convId), eq(s.messages.clientMessageId, clientMessageId))
			)
			.limit(1);
		if (!existing || existing.content !== input.message || existing.role !== 'user')
			return { ok: false, error: 'idempotency_conflict' };
		// The twin request may still be computing its reply: bounded wait
		// with backoff, then replay whatever it stored.
		for (let attempt = 0; attempt < 20; attempt++) {
			const [replyRow] = await db
				.select()
				.from(s.messages)
				.where(
					and(
						eq(s.messages.conversationId, convId),
						eq(s.messages.clientMessageId, `${clientMessageId}:reply`)
					)
				)
				.limit(1);
			if (replyRow)
				return {
					ok: true,
					conversationId: convId,
					reply: replyRow.content,
					escalated: conv.status === 'escalated' || undefined,
					replayed: true
				};
			await new Promise((r) => setTimeout(r, 50 + attempt * 25));
		}
		// Twin died before storing a reply: fall through and compute one
		// (the assistant insert below is still deduped by its key).
	} else {
		// We won the user-message claim; compute and store the reply.
	}

	const reply = await replyFn(input.message, convId);
	const assistantInserted = await db
		.insert(s.messages)
		.values({
			conversationId: convId,
			role: 'assistant',
			content: reply.reply,
			clientMessageId: `${clientMessageId}:reply`
		})
		.onConflictDoNothing({
			target: [s.messages.conversationId, s.messages.clientMessageId]
		})
		.returning({ id: s.messages.id });
	if (!assistantInserted.length) {
		// A twin stored its reply first: replay that exact text.
		const [replyRow] = await db
			.select()
			.from(s.messages)
			.where(
				and(
					eq(s.messages.conversationId, convId),
					eq(s.messages.clientMessageId, `${clientMessageId}:reply`)
				)
			)
			.limit(1);
		if (replyRow)
			return {
				ok: true,
				conversationId: convId,
				reply: replyRow.content,
				escalated: reply.escalated,
				replayed: true
			};
	}
	if (reply.escalated && assistantInserted.length)
		await db
			.update(s.conversations)
			.set({ status: 'escalated', version: sql`version + 1` })
			.where(
				and(
					eq(s.conversations.id, convId),
					eq(s.conversations.businessId, business.id),
					sql`status != 'escalated'`
				)
			);
	return {
		ok: true,
		conversationId: convId,
		reply: reply.reply,
		escalated: reply.escalated,
		replayed: !inserted.length
	};
}
