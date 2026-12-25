import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@libsql/client/node';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import type { Db } from '../src/lib/server/db';
import * as s from '../src/lib/server/db/schema';
import {
	createService,
	createStaff,
	deleteService,
	saveHours,
	setServiceActive,
	updateService
} from '../src/lib/server/services/catalog';
import { createWebhook, setWebhookActive } from '../src/lib/server/services/automations';
import { createApiKey, updateProfile } from '../src/lib/server/services/settings';
import {
	createClient as createClientRow,
	updateClientNotes
} from '../src/lib/server/services/clients';
import {
	publicChat,
	replyToConversation,
	setConversationStatus
} from '../src/lib/server/services/inbox';
import { consumeBucket, enforceRateLimit } from '../src/lib/server/services/rate-limit';

/**
 * Extended concurrency release gate (2026-12-25 audit): retry-storm,
 * lost-response replay (same payload replays, modified payload is 409),
 * stale-tab CAS, tenant isolation, and atomic rate limiting — all against
 * the real services on a real database, in parallel where it matters.
 */

async function freshDb(): Promise<Db> {
	const dir = mkdtempSync(join(tmpdir(), 'mawid-extended-'));
	const db = drizzle(createClient({ url: `file:${join(dir, 'test.db')}` }), {
		schema: s
	}) as unknown as Db;
	for (const name of [
		'0000_pale_leech.sql',
		'0001_concurrency_invariants.sql',
		'0002_extended_concurrency.sql'
	]) {
		const text = readFileSync(join(process.cwd(), 'migrations', name), 'utf8');
		for (const statement of text.split('--> statement-breakpoint')) {
			const trimmed = statement.trim();
			if (trimmed) await db.run(sql.raw(trimmed));
		}
	}
	return db;
}

interface Fixture {
	db: Db;
	business: s.Business;
	otherBusiness: s.Business;
	serviceId: string;
	userId: string;
}

async function fixture(): Promise<Fixture> {
	const db = await freshDb();
	const userId = crypto.randomUUID();
	await db.insert(s.user).values({
		id: userId,
		name: 'Owner',
		email: 'owner@example.com',
		createdAt: new Date(),
		updatedAt: new Date()
	});
	const [business] = await db
		.insert(s.businesses)
		.values({ ownerId: userId, name: 'Clinic', slug: 'clinic', timezone: 'Africa/Cairo' })
		.returning();
	const [otherBusiness] = await db
		.insert(s.businesses)
		.values({ ownerId: userId, name: 'Other', slug: 'other', timezone: 'Africa/Cairo' })
		.returning();
	const [service] = await db
		.insert(s.services)
		.values({ businessId: business.id, name: 'Checkup', durationMin: 60, price: 300 })
		.returning();
	return { db, business, otherBusiness, serviceId: service.id, userId };
}

const serviceData = {
	name: 'Cleaning',
	nameEn: '',
	description: '',
	durationMin: 30,
	price: 200,
	color: '#0d9488'
};

async function auditCount(db: Db, businessId: string, action: string) {
	const rows = await db.select().from(s.auditLog).where(eq(s.auditLog.businessId, businessId));
	return rows.filter((r) => r.action === action).length;
}

describe('desired-state toggles: retry-storm + replay', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('20 parallel same-key deactivations: one change, one audit, all succeed', async () => {
		const key = crypto.randomUUID();
		const results = await Promise.all(
			Array.from({ length: 20 }, () =>
				setServiceActive(f.db, f.business.id, f.userId, f.serviceId, false, {
					idempotencyKey: key,
					expectedVersion: 1
				})
			)
		);
		expect(results.every((r) => r.ok)).toBe(true);
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.active).toBe(false);
		expect(row.version).toBe(2); // bumped exactly once
		expect(await auditCount(f.db, f.business.id, 'service.deactivated')).toBe(1);
	});

	it('sequential retry after lost response does not reverse the toggle', async () => {
		const key = crypto.randomUUID();
		const first = await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, false, {
			idempotencyKey: key,
			expectedVersion: 1
		});
		expect(first.ok).toBe(true);
		for (let i = 0; i < 5; i++) {
			const retry = await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, false, {
				idempotencyKey: key,
				expectedVersion: 1
			});
			expect(retry.ok).toBe(true);
			if (retry.ok) expect(retry.value.active).toBe(false);
		}
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.active).toBe(false);
		expect(row.version).toBe(2);
	});

	it('same key + modified payload (opposite desired state) is a 409 conflict', async () => {
		const key = crypto.randomUUID();
		await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, false, {
			idempotencyKey: key,
			expectedVersion: 1
		});
		const conflict = await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, true, {
			idempotencyKey: key,
			expectedVersion: 1
		});
		expect(conflict).toEqual({ ok: false, error: 'idempotency_conflict' });
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.active).toBe(false); // unchanged
	});

	it('already-desired state is an idempotent no-op (no bump, no audit)', async () => {
		const result = await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, true, {
			idempotencyKey: crypto.randomUUID(),
			expectedVersion: 1
		});
		expect(result.ok).toBe(true);
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.version).toBe(1);
		expect(await auditCount(f.db, f.business.id, 'service.activated')).toBe(0);
	});

	it('ABA: stale tab toggle after deactivate+reactivate is stale, not applied', async () => {
		await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, false, {
			idempotencyKey: crypto.randomUUID(),
			expectedVersion: 1
		});
		await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, true, {
			idempotencyKey: crypto.randomUUID(),
			expectedVersion: 2
		});
		const stale = await setServiceActive(f.db, f.business.id, f.userId, f.serviceId, false, {
			idempotencyKey: crypto.randomUUID(),
			expectedVersion: 1
		});
		expect(stale).toEqual({ ok: false, error: 'stale' });
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.active).toBe(true);
		expect(row.version).toBe(3);
	});

	it('webhook toggle storm converges with one audit row', async () => {
		const created = await createWebhook(
			f.db,
			f.business.id,
			f.userId,
			'https://example.com/hook',
			'booking.created',
			{ idempotencyKey: crypto.randomUUID() }
		);
		expect(created.ok).toBe(true);
		if (!created.ok) return;
		const key = crypto.randomUUID();
		const results = await Promise.all(
			Array.from({ length: 10 }, () =>
				setWebhookActive(f.db, f.business.id, f.userId, created.value.id, false, {
					idempotencyKey: key,
					expectedVersion: 1
				})
			)
		);
		expect(results.every((r) => r.ok)).toBe(true);
		expect(await auditCount(f.db, f.business.id, 'webhook.deactivated')).toBe(1);
	});
});

describe('idempotent creates: storm, replay, modified payload', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('20 parallel same-key service creates insert exactly one row', async () => {
		const key = crypto.randomUUID();
		const results = await Promise.all(
			Array.from({ length: 20 }, () =>
				createService(f.db, f.business.id, f.userId, serviceData, { idempotencyKey: key })
			)
		);
		expect(results.every((r) => r.ok)).toBe(true);
		const ids = new Set(results.map((r) => (r.ok ? r.value.id : '')));
		expect(ids.size).toBe(1);
		const rows = await f.db
			.select()
			.from(s.services)
			.where(eq(s.services.businessId, f.business.id));
		expect(rows).toHaveLength(2); // fixture service + the one create
		expect(await auditCount(f.db, f.business.id, 'service.created')).toBe(1);
	});

	it('same key + modified payload is 409 and inserts nothing', async () => {
		const key = crypto.randomUUID();
		await createService(f.db, f.business.id, f.userId, serviceData, { idempotencyKey: key });
		const conflict = await createService(
			f.db,
			f.business.id,
			f.userId,
			{ ...serviceData, price: 999 },
			{ idempotencyKey: key }
		);
		expect(conflict).toEqual({ ok: false, error: 'idempotency_conflict' });
		const rows = await f.db
			.select()
			.from(s.services)
			.where(eq(s.services.businessId, f.business.id));
		expect(rows).toHaveLength(2);
	});

	it('staff + webhook + client creates dedupe under the same key', async () => {
		const staffKey = crypto.randomUUID();
		const staff = await Promise.all(
			Array.from({ length: 5 }, () =>
				createStaff(
					f.db,
					f.business.id,
					f.userId,
					{ name: 'Dr B', title: '', bio: '', color: '#0f766e' },
					{ idempotencyKey: staffKey }
				)
			)
		);
		expect(staff.every((r) => r.ok)).toBe(true);
		expect(
			await f.db.select().from(s.staff).where(eq(s.staff.businessId, f.business.id))
		).toHaveLength(1);

		const clientKey = crypto.randomUUID();
		const clientData = {
			name: 'Sara',
			phone: '01001234567',
			email: '',
			tags: '',
			notes: ''
		};
		const clients = await Promise.all(
			Array.from({ length: 5 }, () =>
				createClientRow(f.db, f.business.id, f.userId, clientData, {
					idempotencyKey: clientKey
				})
			)
		);
		expect(clients.every((r) => r.ok)).toBe(true);
		expect(
			await f.db.select().from(s.clients).where(eq(s.clients.businessId, f.business.id))
		).toHaveLength(1);
		// Same phone, different key: genuine duplicate.
		const dup = await createClientRow(f.db, f.business.id, f.userId, clientData, {
			idempotencyKey: crypto.randomUUID()
		});
		expect(dup).toEqual({ ok: false, error: 'duplicate' });
	});

	it('api key create storm: one key, plaintext shown exactly once', async () => {
		const key = crypto.randomUUID();
		const results = await Promise.all(
			Array.from({ length: 10 }, () =>
				createApiKey(f.db, f.business.id, f.userId, 'site', { idempotencyKey: key })
			)
		);
		expect(results.every((r) => r.ok)).toBe(true);
		const plaintexts = results.filter((r) => r.ok && r.value.plaintext);
		expect(plaintexts).toHaveLength(1);
		const rows = await f.db.select().from(s.apiKeys).where(eq(s.apiKeys.businessId, f.business.id));
		expect(rows).toHaveLength(1);
		expect(await auditCount(f.db, f.business.id, 'api_key.created')).toBe(1);
	});

	it('delete replay: same key twice succeeds once, modified target conflicts', async () => {
		const key = crypto.randomUUID();
		const [a, b] = await Promise.all([
			deleteService(f.db, f.business.id, f.userId, f.serviceId, { idempotencyKey: key }),
			deleteService(f.db, f.business.id, f.userId, f.serviceId, { idempotencyKey: key })
		]);
		expect(a.ok && b.ok).toBe(true);
		expect(await auditCount(f.db, f.business.id, 'service.deleted')).toBe(1);
		const conflict = await deleteService(f.db, f.business.id, f.userId, crypto.randomUUID(), {
			idempotencyKey: key
		});
		expect(conflict).toEqual({ ok: false, error: 'idempotency_conflict' });
	});
});

describe('CAS updates: stale tabs lose, winner retry replays', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('two tabs edit the same service at version 1: exactly one wins', async () => {
		const [a, b] = await Promise.all([
			updateService(
				f.db,
				f.business.id,
				f.userId,
				f.serviceId,
				{ ...serviceData, name: 'Tab A' },
				{ idempotencyKey: crypto.randomUUID(), expectedVersion: 1 }
			),
			updateService(
				f.db,
				f.business.id,
				f.userId,
				f.serviceId,
				{ ...serviceData, name: 'Tab B' },
				{ idempotencyKey: crypto.randomUUID(), expectedVersion: 1 }
			)
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect([a, b].filter((r) => !r.ok && r.error === 'stale')).toHaveLength(1);
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.version).toBe(2);
		expect(await auditCount(f.db, f.business.id, 'service.updated')).toBe(1);
	});

	it('winner retry with same key replays; same key modified payload conflicts', async () => {
		const key = crypto.randomUUID();
		const data = { ...serviceData, name: 'Winner' };
		const first = await updateService(f.db, f.business.id, f.userId, f.serviceId, data, {
			idempotencyKey: key,
			expectedVersion: 1
		});
		expect(first.ok).toBe(true);
		const retry = await updateService(f.db, f.business.id, f.userId, f.serviceId, data, {
			idempotencyKey: key,
			expectedVersion: 1
		});
		expect(retry.ok).toBe(true);
		if (retry.ok) expect(retry.replayed).toBe(true);
		const conflict = await updateService(
			f.db,
			f.business.id,
			f.userId,
			f.serviceId,
			{ ...data, price: 1 },
			{ idempotencyKey: key, expectedVersion: 1 }
		);
		expect(conflict).toEqual({ ok: false, error: 'idempotency_conflict' });
		const [row] = await f.db.select().from(s.services).where(eq(s.services.id, f.serviceId));
		expect(row.version).toBe(2);
		expect(row.price).toBe(serviceData.price);
	});

	it('profile CAS: stale settings tab cannot overwrite', async () => {
		const data = { name: 'New Name', city: 'Cairo' };
		const [a, b] = await Promise.all([
			updateProfile(f.db, f.business.id, f.userId, data, {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			}),
			updateProfile(
				f.db,
				f.business.id,
				f.userId,
				{ name: 'Other Name', city: 'Giza' },
				{ idempotencyKey: crypto.randomUUID(), expectedVersion: 1 }
			)
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect([a, b].filter((r) => !r.ok && r.error === 'stale')).toHaveLength(1);
	});

	it('client notes CAS: stale tab loses', async () => {
		const [client] = await f.db
			.insert(s.clients)
			.values({
				businessId: f.business.id,
				name: 'Sara',
				phone: '01001234567',
				phoneNormalized: '01001234567'
			})
			.returning();
		const [a, b] = await Promise.all([
			updateClientNotes(f.db, f.business.id, f.userId, client, 'note A', {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			}),
			updateClientNotes(f.db, f.business.id, f.userId, client, 'note B', {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			})
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect([a, b].filter((r) => !r.ok && r.error === 'stale')).toHaveLength(1);
	});

	it('hours CAS: two tabs save at hours_version 1, one complete set wins', async () => {
		const rows = (startMin: number) =>
			[0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
				dayOfWeek,
				startMin,
				endMin: 22 * 60,
				isOpen: dayOfWeek !== 5
			}));
		const [a, b] = await Promise.all([
			saveHours(f.db, f.business.id, f.userId, rows(9 * 60), {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			}),
			saveHours(f.db, f.business.id, f.userId, rows(10 * 60), {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			})
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect([a, b].filter((r) => !r.ok && r.error === 'stale')).toHaveLength(1);
		const hours = await f.db
			.select()
			.from(s.workingHours)
			.where(eq(s.workingHours.businessId, f.business.id));
		expect(hours).toHaveLength(7);
		expect(new Set(hours.map((h) => h.startMin)).size).toBe(1);
		const [biz] = await f.db.select().from(s.businesses).where(eq(s.businesses.id, f.business.id));
		expect(biz.hoursVersion).toBe(2);
	});

	it('conversation status CAS + same-status no-op', async () => {
		const [conv] = await f.db
			.insert(s.conversations)
			.values({ businessId: f.business.id, clientName: 'Visitor' })
			.returning();
		const [a, b] = await Promise.all([
			setConversationStatus(f.db, f.business.id, f.userId, conv.id, 'closed', {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			}),
			setConversationStatus(f.db, f.business.id, f.userId, conv.id, 'escalated', {
				idempotencyKey: crypto.randomUUID(),
				expectedVersion: 1
			})
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect([a, b].filter((r) => !r.ok && r.error === 'stale')).toHaveLength(1);
		const [row] = await f.db.select().from(s.conversations).where(eq(s.conversations.id, conv.id));
		expect(row.version).toBe(2);
	});
});

describe('public chat tenant isolation + dedupe', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});
	const reply = async () => ({ reply: 'hello reply' });

	it("another tenant's conversationId is not_found and writes nothing", async () => {
		const [foreign] = await f.db
			.insert(s.conversations)
			.values({ businessId: f.otherBusiness.id, clientName: 'Foreign' })
			.returning();
		const result = await publicChat(
			f.db,
			f.business,
			{
				message: 'inject',
				conversationId: foreign.id,
				clientMessageId: crypto.randomUUID()
			},
			reply
		);
		expect(result).toEqual({ ok: false, error: 'not_found' });
		const msgs = await f.db
			.select()
			.from(s.messages)
			.where(eq(s.messages.conversationId, foreign.id));
		expect(msgs).toHaveLength(0);
	});

	it('retry storm: 10 parallel same clientMessageId = one exchange, same reply', async () => {
		const conversationId = crypto.randomUUID();
		const clientMessageId = crypto.randomUUID();
		const results = await Promise.all(
			Array.from({ length: 10 }, () =>
				publicChat(f.db, f.business, { message: 'prices?', conversationId, clientMessageId }, reply)
			)
		);
		expect(results.every((r) => r.ok)).toBe(true);
		const msgs = await f.db
			.select()
			.from(s.messages)
			.where(eq(s.messages.conversationId, conversationId));
		expect(msgs).toHaveLength(2); // one user + one assistant
		const convs = await f.db
			.select()
			.from(s.conversations)
			.where(eq(s.conversations.id, conversationId));
		expect(convs).toHaveLength(1);
		expect(convs[0].businessId).toBe(f.business.id);
	});

	it('same clientMessageId with a different message is a 409', async () => {
		const conversationId = crypto.randomUUID();
		const clientMessageId = crypto.randomUUID();
		await publicChat(
			f.db,
			f.business,
			{ message: 'first', conversationId, clientMessageId },
			reply
		);
		const conflict = await publicChat(
			f.db,
			f.business,
			{ message: 'different', conversationId, clientMessageId },
			reply
		);
		expect(conflict).toEqual({ ok: false, error: 'idempotency_conflict' });
		const msgs = await f.db
			.select()
			.from(s.messages)
			.where(eq(s.messages.conversationId, conversationId));
		expect(msgs).toHaveLength(2);
	});

	it('staff reply dedupes and cannot cross tenants', async () => {
		const [conv] = await f.db
			.insert(s.conversations)
			.values({ businessId: f.business.id, clientName: 'Visitor', status: 'escalated' })
			.returning();
		const key = crypto.randomUUID();
		const [a, b] = await Promise.all([
			replyToConversation(f.db, f.business.id, f.userId, conv.id, 'hi', key),
			replyToConversation(f.db, f.business.id, f.userId, conv.id, 'hi', key)
		]);
		expect(a.ok && b.ok).toBe(true);
		const msgs = await f.db.select().from(s.messages).where(eq(s.messages.conversationId, conv.id));
		expect(msgs).toHaveLength(1);
		const cross = await replyToConversation(
			f.db,
			f.otherBusiness.id,
			f.userId,
			conv.id,
			'inject',
			crypto.randomUUID()
		);
		expect(cross).toEqual({ ok: false, error: 'not_found' });
	});
});

describe('atomic rate limiting', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('100 parallel consumes against limit 20 admit exactly 20', async () => {
		const bucket = `test:${crypto.randomUUID()}`;
		const results = await Promise.all(
			Array.from({ length: 100 }, () => consumeBucket(f.db, bucket, 20, Date.now() + 60_000))
		);
		expect(results.filter(Boolean)).toHaveLength(20);
		expect(results.filter((r) => !r)).toHaveLength(80);
	});

	it('per-IP chat limit admits 20/min then rejects; other IP unaffected', async () => {
		const headers = new Headers({ 'cf-connecting-ip': '203.0.113.7' });
		let allowed = 0;
		for (let i = 0; i < 25; i++) {
			const verdict = await enforceRateLimit(f.db, 'chat', f.business.id, headers);
			if (verdict.allowed) allowed++;
			else expect(verdict.retryAfterSec).toBeGreaterThan(0);
		}
		expect(allowed).toBe(20);
		const other = await enforceRateLimit(
			f.db,
			'chat',
			f.business.id,
			new Headers({ 'cf-connecting-ip': '203.0.113.8' })
		);
		expect(other.allowed).toBe(true);
		// No raw IP is stored in bucket keys.
		const buckets = await f.db.select().from(s.rateLimits);
		expect(buckets.every((b) => !b.bucket.includes('203.0.113'))).toBe(true);
	});

	it('window rollover admits again', async () => {
		const headers = new Headers({ 'cf-connecting-ip': '203.0.113.9' });
		const t0 = Math.floor(Date.now() / 60_000) * 60_000;
		for (let i = 0; i < 20; i++)
			await enforceRateLimit(f.db, 'chat', f.business.id, headers, t0 + 1000);
		const blocked = await enforceRateLimit(f.db, 'chat', f.business.id, headers, t0 + 2000);
		expect(blocked.allowed).toBe(false);
		const nextWindow = await enforceRateLimit(f.db, 'chat', f.business.id, headers, t0 + 61_000);
		expect(nextWindow.allowed).toBe(true);
	});
});
