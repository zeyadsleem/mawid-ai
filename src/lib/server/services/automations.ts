/** Automations service: reminder rules, webhooks (SSRF-guarded), outbox. */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
import * as s from '../db/schema';
import { audit } from './booking';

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
export async function createRule(db: Db, businessId: string, actor: string, data: RuleInput) {
	const [row] = await db
		.insert(s.reminderRules)
		.values({ businessId, ...data })
		.returning();
	await audit(db, businessId, actor, 'rule.created', 'reminder_rule', row.id, row.name);
	return row;
}
export async function toggleRule(db: Db, businessId: string, actor: string, id: string) {
	// Single-statement flip (see catalog toggles): no stale read-then-write.
	const results = (await db.batch([
		db
			.update(s.reminderRules)
			.set({ active: sql`1 - active` })
			.where(and(eq(s.reminderRules.id, id), eq(s.reminderRules.businessId, businessId)))
			.returning({ id: s.reminderRules.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
			SELECT ${crypto.randomUUID()}, ${businessId}, ${actor},
				CASE WHEN reminder_rules.active = 1 THEN 'rule.activated' ELSE 'rule.deactivated' END,
				'reminder_rule', reminder_rules.id, reminder_rules.name, ${Date.now()}
			FROM reminder_rules WHERE reminder_rules.id = ${id} AND changes() > 0
			`
		)
	] as never)) as unknown[];
	if (!(results[0] as { id: string }[]).length) return null;
	const [row] = await db.select().from(s.reminderRules).where(eq(s.reminderRules.id, id)).limit(1);
	return row ?? null;
}
export async function deleteRule(db: Db, businessId: string, actor: string, id: string) {
	const deleted = await db
		.delete(s.reminderRules)
		.where(and(eq(s.reminderRules.id, id), eq(s.reminderRules.businessId, businessId)))
		.returning();
	if (!deleted.length) return null;
	await audit(db, businessId, actor, 'rule.deleted', 'reminder_rule', id, deleted[0].name);
	return deleted[0];
}
export async function createWebhook(
	db: Db,
	businessId: string,
	actor: string,
	url: string,
	events: string
) {
	const [row] = await db.insert(s.webhooks).values({ businessId, url, events }).returning();
	await audit(db, businessId, actor, 'webhook.created', 'webhook', row.id, row.url);
	return row;
}
export async function toggleWebhook(db: Db, businessId: string, actor: string, id: string) {
	// Single-statement flip (see catalog toggles): no stale read-then-write.
	const results = (await db.batch([
		db
			.update(s.webhooks)
			.set({ active: sql`1 - active` })
			.where(and(eq(s.webhooks.id, id), eq(s.webhooks.businessId, businessId)))
			.returning({ id: s.webhooks.id }),
		insertSelect(
			db,
			s.auditLog,
			sql`
			SELECT ${crypto.randomUUID()}, ${businessId}, ${actor},
				CASE WHEN webhooks.active = 1 THEN 'webhook.activated' ELSE 'webhook.deactivated' END,
				'webhook', webhooks.id, webhooks.url, ${Date.now()}
			FROM webhooks WHERE webhooks.id = ${id} AND changes() > 0
			`
		)
	] as never)) as unknown[];
	if (!(results[0] as { id: string }[]).length) return null;
	const [row] = await db.select().from(s.webhooks).where(eq(s.webhooks.id, id)).limit(1);
	return row ?? null;
}
export async function deleteWebhook(db: Db, businessId: string, actor: string, id: string) {
	const deleted = await db
		.delete(s.webhooks)
		.where(and(eq(s.webhooks.id, id), eq(s.webhooks.businessId, businessId)))
		.returning();
	if (!deleted.length) return null;
	await audit(db, businessId, actor, 'webhook.deleted', 'webhook', id, deleted[0].url);
	return deleted[0];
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
		// Fire-and-forget; failures are logged in the audit trail, never block booking.
		fetch(hook.url, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-mawid-event': event },
			body: JSON.stringify({ event, data: payload }),
			signal: AbortSignal.timeout(5000)
		}).catch(() => audit(db, businessId, 'system', 'webhook.failed', 'webhook', hook.id, hook.url));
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
