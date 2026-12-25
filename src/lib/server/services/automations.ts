/** Automations service: reminder rules, webhooks (SSRF-guarded), outbox. */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import { audit } from './booking';
import { deleteEntity, setEntityActive, type CreatedRef } from './catalog';
import {
	auditInsert,
	auditLanded,
	checkReplay,
	claimFor,
	fingerprintOf,
	keyRecordInsert,
	keyUnused,
	type MutationOpts,
	type MutationResult
} from './idempotency';

/** Fail-closed webhook URL guard: https only, no local/private hosts. */
export function isSafeWebhookUrl(raw: string): boolean {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return false;
	}
	if (url.protocol !== 'https:') return false;
	const host = url.hostname.toLowerCase();
	if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false;
	if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
		const [a, b] = host.split('.').map(Number);
		if (
			a === 10 ||
			a === 127 ||
			a === 0 ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			(a === 169 && b === 254)
		)
			return false;
	}
	if (host.includes(':')) return false; // IPv6 literal
	return true;
}

export async function automationsData(db: Db, businessId: string) {
	const [ruleRows, webhookRows, outboxRows] = await Promise.all([
		db
			.select()
			.from(s.reminderRules)
			.where(eq(s.reminderRules.businessId, businessId))
			.orderBy(asc(s.reminderRules.createdAt)),
		db
			.select()
			.from(s.webhooks)
			.where(eq(s.webhooks.businessId, businessId))
			.orderBy(asc(s.webhooks.createdAt)),
		listOutbox(db, businessId)
	]);
	return { ruleRows, webhookRows, outboxRows };
}

export async function listOutbox(db: Db, businessId: string, limit = 50) {
	return db
		.select()
		.from(s.outbox)
		.where(eq(s.outbox.businessId, businessId))
		.orderBy(desc(s.outbox.createdAt))
		.limit(limit);
}

type RuleInput = {
	name: string;
	trigger: string;
	offsetHours: number;
	channel: string;
	template: string;
};
export async function createRule(
	db: Db,
	businessId: string,
	actor: string,
	data: RuleInput,
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef>> {
	const claim = await claimFor('rule.create', data, opts);
	const prior = await checkReplay<CreatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const id = crypto.randomUUID();
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'rule.created',
		'reminder_rule',
		id,
		data.name,
		sql`EXISTS (SELECT 1 FROM reminder_rules WHERE id = ${id})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.reminderRules,
			sql`
				SELECT ${id}, ${businessId}, ${data.name}, ${data.trigger}, ${data.offsetHours},
					${data.channel}, ${data.template}, 1, ${Date.now()}, 1
				WHERE ${keyUnused(businessId, claim)}
			`
		).returning({ id: s.reminderRules.id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, value: { id }, replayed: false };
	const twin = await checkReplay<CreatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'idempotency_conflict' };
}

export function setRuleActive(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	desired: boolean,
	opts?: MutationOpts
) {
	return setEntityActive(
		db,
		businessId,
		actor,
		'rule',
		s.reminderRules,
		'reminder_rules',
		'reminder_rule',
		'name',
		id,
		desired,
		opts
	);
}

export function deleteRule(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	opts?: MutationOpts
) {
	return deleteEntity(
		db,
		businessId,
		actor,
		'rule',
		s.reminderRules,
		'reminder_rule',
		'name',
		id,
		opts
	);
}

export async function createWebhook(
	db: Db,
	businessId: string,
	actor: string,
	url: string,
	events: string,
	opts?: MutationOpts
): Promise<MutationResult<CreatedRef>> {
	const claim = await claimFor('webhook.create', { url, events }, opts);
	const prior = await checkReplay<CreatedRef>(db, businessId, claim);
	if (prior.state !== 'none') return prior.result;
	const id = crypto.randomUUID();
	const audit = auditInsert(
		db,
		businessId,
		actor,
		'webhook.created',
		'webhook',
		id,
		url,
		sql`EXISTS (SELECT 1 FROM webhooks WHERE id = ${id})`
	);
	const results = (await db.batch([
		insertSelect(
			db,
			s.webhooks,
			sql`
				SELECT ${id}, ${businessId}, ${url}, ${events}, '', 1, ${Date.now()}, 1
				WHERE ${keyUnused(businessId, claim)}
			`
		).returning({ id: s.webhooks.id }),
		audit.statement,
		keyRecordInsert(db, businessId, claim, { id }, auditLanded(audit.auditId))
	] as never)) as unknown[];
	if ((results[0] as { id: string }[]).length) return { ok: true, value: { id }, replayed: false };
	const twin = await checkReplay<CreatedRef>(db, businessId, claim);
	if (twin.state !== 'none') return twin.result;
	return { ok: false, error: 'idempotency_conflict' };
}

export function setWebhookActive(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	desired: boolean,
	opts?: MutationOpts
) {
	return setEntityActive(
		db,
		businessId,
		actor,
		'webhook',
		s.webhooks,
		'webhooks',
		'webhook',
		'url',
		id,
		desired,
		opts
	);
}

export function deleteWebhook(
	db: Db,
	businessId: string,
	actor: string,
	id: string,
	opts?: MutationOpts
) {
	return deleteEntity(db, businessId, actor, 'webhook', s.webhooks, 'webhook', 'url', id, opts);
}

export async function fireWebhooks(db: Db, businessId: string, event: string, payload: unknown) {
	const hooks = await db
		.select()
		.from(s.webhooks)
		.where(and(eq(s.webhooks.businessId, businessId), eq(s.webhooks.active, true)));
	for (const hook of hooks) {
		if (
			!hook.events
				.split(',')
				.map((e) => e.trim())
				.includes(event)
		)
			continue;
		if (!isSafeWebhookUrl(hook.url)) continue;
		// Stable event id (same event+payload+hook → same id) so receivers
		// can dedupe our bounded retries: 3 attempts, exponential backoff
		// with jitter, 5s timeout each. Fire-and-forget; never blocks booking.
		const eventId = await fingerprintOf('webhook.event', {
			hookId: hook.id,
			event,
			payload
		});
		void (async () => {
			for (let attempt = 0; attempt < 3; attempt++) {
				try {
					const res = await fetch(hook.url, {
						method: 'POST',
						headers: {
							'content-type': 'application/json',
							'x-mawid-event': event,
							'x-mawid-event-id': eventId
						},
						body: JSON.stringify({ event, eventId, data: payload }),
						signal: AbortSignal.timeout(5000)
					});
					if (res.ok) return;
					if (res.status < 500) break; // 4xx will not heal by retrying
				} catch {
					// network/timeout: retry below
				}
				if (attempt < 2)
					await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 250));
			}
			await audit(db, businessId, 'system', 'webhook.failed', 'webhook', hook.id, hook.url);
		})();
	}
}

export async function testWebhook(url: string) {
	if (!isSafeWebhookUrl(url)) return { ok: false, error: 'unsafe_url' as const };
	try {
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-mawid-event': 'test' },
			body: JSON.stringify({ event: 'test', at: new Date().toISOString() }),
			signal: AbortSignal.timeout(5000)
		});
		return { ok: res.ok, status: res.status };
	} catch (e) {
		return { ok: false, error: e instanceof Error ? e.message : 'fetch failed' };
	}
}
