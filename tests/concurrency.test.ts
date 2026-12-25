import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// Node entry explicitly: the web build rejects file: URLs.
import { createClient } from '@libsql/client/node';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/libsql';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { allowedPreviousStatuses, normalizePhone } from '../src/lib/domain/booking';
import type { Db } from '../src/lib/server/db';
import * as s from '../src/lib/server/db/schema';
import { upgradeConcurrencySchema } from '../src/lib/server/db/upgrade';
import { createBooking, type BookingInput } from '../src/lib/server/services/booking';
import {
	rescheduleAppointment,
	setAppointmentStatus
} from '../src/lib/server/services/appointments';
import { saveHours } from '../src/lib/server/services/catalog';
import { createClient as createClientRow } from '../src/lib/server/services/clients';
import { createWorkspace } from '../src/lib/server/services/onboarding';

/**
 * Release gate (AGENTS.md 2026-12-24): two simultaneous requests against
 * the same database must produce exactly one winner with no duplicate
 * side effects. These run the real services on a real libSQL file DB with
 * the real migrations — Promise.all, not sequential calls.
 */

const DATE = '2027-01-04'; // Monday, far future: lead-time never interferes

async function freshDb(migrations: string[]): Promise<Db> {
	const dir = mkdtempSync(join(tmpdir(), 'mawid-concurrency-'));
	const db = drizzle(createClient({ url: `file:${join(dir, 'test.db')}` }), {
		schema: s
	}) as unknown as Db;
	for (const name of migrations) {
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
	serviceId: string;
	staffId: string;
	userId: string;
}

async function fixture(): Promise<Fixture> {
	const db = await freshDb([
		'0000_pale_leech.sql',
		'0001_concurrency_invariants.sql',
		'0002_extended_concurrency.sql'
	]);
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
	await db.insert(s.members).values({ businessId: business.id, userId, role: 'owner' });
	const [service] = await db
		.insert(s.services)
		.values({ businessId: business.id, name: 'Checkup', durationMin: 60, price: 300 })
		.returning();
	const [member] = await db
		.insert(s.staff)
		.values({ businessId: business.id, name: 'Dr A', title: 'Dentist' })
		.returning();
	await db.insert(s.workingHours).values(
		[0, 1, 2, 3, 4, 5, 6].map((day) => ({
			businessId: business.id,
			dayOfWeek: day,
			startMin: 0,
			endMin: 24 * 60,
			isOpen: true
		}))
	);
	await db.insert(s.reminderRules).values({
		businessId: business.id,
		name: 'Reminder',
		trigger: 'before_appointment',
		offsetHours: 24,
		channel: 'whatsapp',
		template: '',
		active: true
	});
	return { db, business, serviceId: service.id, staffId: member.id, userId };
}

function bookingInput(f: Fixture, overrides: Partial<BookingInput> = {}): BookingInput {
	return {
		business: f.business,
		serviceId: f.serviceId,
		staffId: f.staffId,
		date: DATE,
		startMin: 600,
		clientName: 'Sara Ahmed',
		clientPhone: '01001234567',
		source: 'public',
		idempotencyKey: crypto.randomUUID(),
		...overrides
	};
}

async function counts(db: Db, businessId: string) {
	const [appointments, clients, outbox, audit] = await Promise.all([
		db.select().from(s.appointments).where(eq(s.appointments.businessId, businessId)),
		db.select().from(s.clients).where(eq(s.clients.businessId, businessId)),
		db.select().from(s.outbox).where(eq(s.outbox.businessId, businessId)),
		db.select().from(s.auditLog).where(eq(s.auditLog.businessId, businessId))
	]);
	return { appointments, clients, outbox, audit };
}

describe('phone normalization + state machine (domain)', () => {
	it('equivalent Egyptian formats collapse to one identity', () => {
		for (const raw of [
			'01001234567',
			'0100 123 4567',
			'+20 100 123 4567',
			'00201001234567',
			'201001234567',
			'1001234567',
			'٠١٠٠١٢٣٤٥٦٧'
		])
			expect(normalizePhone(raw), raw).toBe('01001234567');
		expect(normalizePhone('+1 555 010 2030')).toBe('+15550102030');
	});
	it('terminal states have no outgoing transitions', () => {
		expect(allowedPreviousStatuses('confirmed')).toEqual(['pending']);
		expect(allowedPreviousStatuses('cancelled')).toEqual(['pending', 'confirmed']);
		expect(allowedPreviousStatuses('pending')).toEqual([]);
	});
});

describe('concurrent booking claims', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('two simultaneous bookings, same staff/slot, different keys: exactly one wins', async () => {
		const [a, b] = await Promise.all([
			createBooking(f.db, bookingInput(f)),
			createBooking(f.db, bookingInput(f, { clientName: 'Mona', clientPhone: '01112223334' }))
		]);
		const oks = [a, b].filter((r) => r.ok);
		const taken = [a, b].filter((r) => !r.ok && r.error === 'slot_taken');
		expect(oks).toHaveLength(1);
		expect(taken).toHaveLength(1);
		const c = await counts(f.db, f.business.id);
		expect(c.appointments).toHaveLength(1);
		expect(c.outbox).toHaveLength(1); // reminders only for the winner
		expect(c.audit.filter((x) => x.action === 'booking.created')).toHaveLength(1);
	});

	it('overlapping intervals with different starts (10:00 vs 10:30, 60min): exactly one wins', async () => {
		const [a, b] = await Promise.all([
			createBooking(f.db, bookingInput(f, { startMin: 600 })),
			createBooking(f.db, bookingInput(f, { startMin: 630, clientPhone: '01112223334' }))
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect((await counts(f.db, f.business.id)).appointments).toHaveLength(1);
	});

	it('same idempotency key + same payload concurrently: both return the one booking', async () => {
		const input = bookingInput(f);
		const [a, b] = await Promise.all([
			createBooking(f.db, input),
			createBooking(f.db, { ...input })
		]);
		expect(a.ok && b.ok).toBe(true);
		if (a.ok && b.ok) {
			expect(a.appointment.id).toBe(b.appointment.id);
			expect([a.replayed, b.replayed].sort((x, y) => Number(x) - Number(y))).toEqual([false, true]);
		}
		const c = await counts(f.db, f.business.id);
		expect(c.appointments).toHaveLength(1);
		expect(c.clients).toHaveLength(1);
		expect(c.outbox).toHaveLength(1);
		expect(c.audit.filter((x) => x.action === 'booking.created')).toHaveLength(1);
	});

	it('retry after a lost response replays; same key + different payload conflicts', async () => {
		const input = bookingInput(f);
		const first = await createBooking(f.db, input);
		expect(first.ok).toBe(true);
		const retry = await createBooking(f.db, { ...input });
		expect(retry.ok).toBe(true);
		if (first.ok && retry.ok) {
			expect(retry.replayed).toBe(true);
			expect(retry.appointment.referenceCode).toBe(first.appointment.referenceCode);
		}
		const conflict = await createBooking(
			f.db,
			bookingInput(f, { idempotencyKey: input.idempotencyKey, startMin: 720 })
		);
		expect(conflict).toEqual({ ok: false, error: 'idempotency_conflict' });
		expect((await counts(f.db, f.business.id)).appointments).toHaveLength(1);
	});

	it('equivalent phone formats concurrently create exactly one client', async () => {
		const [a, b] = await Promise.all([
			createBooking(f.db, bookingInput(f, { startMin: 600, clientPhone: '0100 123 4567' })),
			createBooking(f.db, bookingInput(f, { startMin: 720, clientPhone: '+20 100 123 4567' }))
		]);
		expect(a.ok && b.ok).toBe(true);
		expect((await counts(f.db, f.business.id)).clients).toHaveLength(1);
	});

	it('concurrent dashboard client creates with equivalent phones: one client', async () => {
		const data = { name: 'Sara', email: '', tags: '', notes: '' };
		const [a, b] = await Promise.all([
			createClientRow(f.db, f.business.id, f.userId, { ...data, phone: '01001234567' }),
			createClientRow(f.db, f.business.id, f.userId, { ...data, phone: '00201001234567' })
		]);
		expect([a, b].filter((r) => r.ok)).toHaveLength(1);
		expect([a, b].filter((r) => !r.ok && r.error === 'duplicate')).toHaveLength(1);
		expect((await counts(f.db, f.business.id)).clients).toHaveLength(1);
	});
});

describe('concurrent reschedule / status claims', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('reschedule racing a new booking into the same interval: exactly one wins', async () => {
		const first = await createBooking(f.db, bookingInput(f, { startMin: 600 }));
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		const [moved, booked] = await Promise.all([
			rescheduleAppointment(f.db, f.business, f.userId, first.appointment.id, DATE, '12:00'),
			createBooking(f.db, bookingInput(f, { startMin: 720, clientPhone: '01112223334' }))
		]);
		expect([moved.ok, booked.ok].filter(Boolean)).toHaveLength(1);
		const c = await counts(f.db, f.business.id);
		const at720 = c.appointments.filter(
			(a) =>
				a.status !== 'cancelled' && a.startsAt.getTime() === c.appointments[0].startsAt.getTime()
		);
		expect(at720.length).toBeGreaterThanOrEqual(1);
		// No two active appointments overlap for the staff member.
		const active = c.appointments
			.filter((a) => ['pending', 'confirmed', 'completed'].includes(a.status))
			.sort((x, y) => x.startsAt.getTime() - y.startsAt.getTime());
		for (let i = 1; i < active.length; i++)
			expect(active[i].startsAt.getTime()).toBeGreaterThanOrEqual(active[i - 1].endsAt.getTime());
	});

	it('two reschedules racing into the same interval: exactly one wins', async () => {
		const a = await createBooking(f.db, bookingInput(f, { startMin: 600 }));
		const b = await createBooking(
			f.db,
			bookingInput(f, { startMin: 720, clientPhone: '01112223334' })
		);
		expect(a.ok && b.ok).toBe(true);
		if (!a.ok || !b.ok) return;
		const [ra, rb] = await Promise.all([
			rescheduleAppointment(f.db, f.business, f.userId, a.appointment.id, DATE, '14:00'),
			rescheduleAppointment(f.db, f.business, f.userId, b.appointment.id, DATE, '14:00')
		]);
		expect([ra.ok, rb.ok].filter(Boolean)).toHaveLength(1);
		expect([ra, rb].filter((r) => !r.ok && r.code === 409)).toHaveLength(1);
	});

	it('cancel vs complete concurrently: one transition, one audit row, terminal state', async () => {
		const first = await createBooking(f.db, bookingInput(f));
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		const id = first.appointment.id;
		const [cancel, complete] = await Promise.all([
			setAppointmentStatus(f.db, f.business.id, f.userId, id, 'cancelled'),
			setAppointmentStatus(f.db, f.business.id, f.userId, id, 'completed')
		]);
		expect([cancel.ok, complete.ok].filter(Boolean)).toHaveLength(1);
		const c = await counts(f.db, f.business.id);
		expect(['cancelled', 'completed']).toContain(c.appointments[0].status);
		expect(
			c.audit.filter(
				(x) => x.action.startsWith('appointment.') && x.action !== 'appointment.rescheduled'
			)
		).toHaveLength(1);

		// A cancelled/completed appointment can never be revived.
		const revive = await setAppointmentStatus(f.db, f.business.id, f.userId, id, 'confirmed');
		expect(revive.ok).toBe(false);
		if (!revive.ok) expect(revive.code).toBe(409);
	});

	it('same status twice concurrently: one change, one idempotent success, one audit row', async () => {
		const first = await createBooking(f.db, bookingInput(f));
		expect(first.ok).toBe(true);
		if (!first.ok) return;
		const id = first.appointment.id;
		const [a, b] = await Promise.all([
			setAppointmentStatus(f.db, f.business.id, f.userId, id, 'confirmed'),
			setAppointmentStatus(f.db, f.business.id, f.userId, id, 'confirmed')
		]);
		expect(a.ok && b.ok).toBe(true);
		if (a.ok && b.ok)
			expect([a.changed, b.changed].sort((x, y) => Number(x) - Number(y))).toEqual([false, true]);
		const c = await counts(f.db, f.business.id);
		expect(c.audit.filter((x) => x.action === 'appointment.confirmed')).toHaveLength(1);
	});
});

describe('concurrent hours / onboarding', () => {
	let f: Fixture;
	beforeEach(async () => {
		f = await fixture();
	});

	it('two simultaneous saveHours: final set is one complete save, no duplicate days', async () => {
		const rows = (startMin: number) =>
			[0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
				dayOfWeek,
				startMin,
				endMin: 22 * 60,
				isOpen: dayOfWeek !== 5
			}));
		await Promise.all([
			saveHours(f.db, f.business.id, f.userId, rows(9 * 60)),
			saveHours(f.db, f.business.id, f.userId, rows(10 * 60))
		]);
		const hours = await f.db
			.select()
			.from(s.workingHours)
			.where(eq(s.workingHours.businessId, f.business.id));
		expect(hours).toHaveLength(7);
		expect(new Set(hours.map((h) => h.dayOfWeek)).size).toBe(7);
		expect(new Set(hours.map((h) => h.startMin)).size).toBe(1);
	});

	it('same user onboarding twice concurrently (different slugs): one workspace', async () => {
		const userId = crypto.randomUUID();
		await f.db.insert(s.user).values({
			id: userId,
			name: 'New',
			email: 'new@example.com',
			createdAt: new Date(),
			updatedAt: new Date()
		});
		const user = { id: userId, name: 'New', email: 'new@example.com' };
		const input = { name: 'Shop', nameEn: '', type: 'other', city: '', phone: '0100' };
		const [a, b] = await Promise.all([
			createWorkspace(f.db, user, { ...input, slug: 'shop-a' }, [], 'Owner'),
			createWorkspace(f.db, user, { ...input, slug: 'shop-b' }, [], 'Owner')
		]);
		expect([a, b].filter(Boolean)).toHaveLength(1);
		const memberships = await f.db.select().from(s.members).where(eq(s.members.userId, userId));
		expect(memberships).toHaveLength(1);
	});

	it('two users racing for the same slug: one workspace, one clean failure', async () => {
		const mkUser = async (email: string) => {
			const id = crypto.randomUUID();
			await f.db.insert(s.user).values({
				id,
				name: 'U',
				email,
				createdAt: new Date(),
				updatedAt: new Date()
			});
			return { id, name: 'U', email };
		};
		const [u1, u2] = await Promise.all([mkUser('u1@example.com'), mkUser('u2@example.com')]);
		const input = {
			name: 'Shop',
			nameEn: '',
			slug: 'same-slug',
			type: 'other',
			city: '',
			phone: ''
		};
		const results = await Promise.allSettled([
			createWorkspace(f.db, u1, input, [], 'Owner'),
			createWorkspace(f.db, u2, input, [], 'Owner')
		]);
		expect(results.filter((r) => r.status === 'fulfilled' && r.value)).toHaveLength(1);
		expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
		const businesses = await f.db
			.select()
			.from(s.businesses)
			.where(eq(s.businesses.slug, 'same-slug'));
		expect(businesses).toHaveLength(1);
	});
});

describe('old-schema bootstrap upgrade', () => {
	it('backfills normalized phones, merges duplicates, dedupes hours, is idempotent', async () => {
		const db = await freshDb(['0000_pale_leech.sql']);
		const userId = crypto.randomUUID();
		await db.insert(s.user).values({
			id: userId,
			name: 'Owner',
			email: 'old@example.com',
			createdAt: new Date(),
			updatedAt: new Date()
		});
		const businessId = crypto.randomUUID();
		await db.run(sql`
			INSERT INTO businesses (id, owner_id, name, slug, created_at)
			VALUES (${businessId}, ${userId}, 'Old Clinic', 'old-clinic', ${Date.now()})
		`);
		const canonicalId = crypto.randomUUID();
		const duplicateId = crypto.randomUUID();
		await db.run(sql`
			INSERT INTO clients (id, business_id, name, phone, created_at)
			VALUES (${canonicalId}, ${businessId}, 'Sara', '01001234567', ${Date.now() - 1000}),
				(${duplicateId}, ${businessId}, 'Sara Again', '+20 100 123 4567', ${Date.now()})
		`);
		const serviceId = crypto.randomUUID();
		const staffId = crypto.randomUUID();
		await db.run(sql`
			INSERT INTO services (id, business_id, name, created_at)
			VALUES (${serviceId}, ${businessId}, 'Checkup', ${Date.now()})
		`);
		await db.run(sql`
			INSERT INTO staff (id, business_id, name, created_at)
			VALUES (${staffId}, ${businessId}, 'Dr', ${Date.now()})
		`);
		await db.run(sql`
			INSERT INTO appointments
				(id, business_id, client_id, service_id, staff_id, starts_at, ends_at, reference_code, created_at)
			VALUES (${crypto.randomUUID()}, ${businessId}, ${duplicateId}, ${serviceId}, ${staffId},
				${Date.now()}, ${Date.now() + 3_600_000}, 'MWD-OLD1', ${Date.now()})
		`);
		await db.run(sql`
			INSERT INTO working_hours (id, business_id, staff_id, day_of_week, start_min, end_min, is_open)
			VALUES (${crypto.randomUUID()}, ${businessId}, NULL, 1, 600, 1320, 1),
				(${crypto.randomUUID()}, ${businessId}, NULL, 1, 540, 1320, 1)
		`);

		await upgradeConcurrencySchema(db);
		await upgradeConcurrencySchema(db); // second boot: no-op, no throw

		const clients = await db.select().from(s.clients).where(eq(s.clients.businessId, businessId));
		expect(clients).toHaveLength(1);
		expect(clients[0].id).toBe(canonicalId);
		expect(clients[0].phoneNormalized).toBe('01001234567');
		const appointments = await db
			.select()
			.from(s.appointments)
			.where(eq(s.appointments.businessId, businessId));
		expect(appointments[0].clientId).toBe(canonicalId);
		const hours = await db
			.select()
			.from(s.workingHours)
			.where(eq(s.workingHours.businessId, businessId));
		expect(hours).toHaveLength(1);
		const indexes = await db.all<{ name: string }>(
			sql`SELECT name FROM sqlite_master WHERE type = 'index'`
		);
		const names = indexes.map((i) => i.name);
		expect(names).toContain('clients_business_phone_normalized_idx');
		expect(names).toContain('appointments_business_idempotency_idx');
		expect(names).toContain('working_hours_business_day_idx');
		expect(names).toContain('idempotency_keys_business_key_idx');
		expect(names).toContain('messages_conversation_client_msg_idx');
		const bizCols = await db.all<{ name: string }>(sql`PRAGMA table_info(businesses)`);
		expect(bizCols.map((c) => c.name)).toContain('hours_version');
	});
});

describe('D1 batch compatibility (regression: live 500 on 2026-12-24)', () => {
	it('services never batch raw sql queries (D1 batch has no stmt for them)', () => {
		const dir = join(process.cwd(), 'src/lib/server/services');
		for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
			const text = readFileSync(join(dir, file), 'utf8');
			expect(text, file).not.toMatch(/db\.(run|all)\(sql`/);
		}
	});
});
