import { integer, real, sqliteTable, text, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

/* ------------------------------------------------------------------ */
/* Better Auth core tables (generated shape, provider: sqlite)         */
/* ------------------------------------------------------------------ */

export const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
	image: text('image'),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
});

export const session = sqliteTable('session', {
	id: text('id').primaryKey(),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
	token: text('token').notNull().unique(),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' })
});

export const account = sqliteTable('account', {
	id: text('id').primaryKey(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
	refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
	scope: text('scope'),
	password: text('password'),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull()
});

export const verification = sqliteTable('verification', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
});

/* ------------------------------------------------------------------ */
/* Mawid domain tables                                                 */
/* ------------------------------------------------------------------ */

const id = () =>
	text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
	integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date());

export const businesses = sqliteTable('businesses', {
	id: id(),
	ownerId: text('owner_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	nameEn: text('name_en').notNull().default(''),
	slug: text('slug').notNull().unique(),
	type: text('type').notNull().default('clinic'), // clinic | salon | consultant | coach | other
	description: text('description').notNull().default(''),
	phone: text('phone').notNull().default(''),
	whatsapp: text('whatsapp').notNull().default(''),
	email: text('email').notNull().default(''),
	city: text('city').notNull().default(''),
	address: text('address').notNull().default(''),
	brandColor: text('brand_color').notNull().default('#0d9488'),
	timezone: text('timezone').notNull().default('Africa/Cairo'),
	currency: text('currency').notNull().default('EGP'),
	locale: text('locale').notNull().default('ar'),
	slotStepMin: integer('slot_step_min').notNull().default(30),
	createdAt: createdAt(),
	// Optimistic-concurrency version for profile edits (CAS: UPDATE …
	// WHERE version = expected, bump in the same statement).
	version: integer('version').notNull().default(1),
	// Separate CAS version for the working-hours aggregate (replace-set).
	hoursVersion: integer('hours_version').notNull().default(1)
});

export const members = sqliteTable(
	'members',
	{
		id: id(),
		businessId: text('business_id')
			.notNull()
			.references(() => businesses.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: text('role').notNull().default('owner'), // owner | admin | staff
		createdAt: createdAt()
	},
	(t) => [uniqueIndex('members_business_user_idx').on(t.businessId, t.userId)]
);

export const services = sqliteTable('services', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	nameEn: text('name_en').notNull().default(''),
	description: text('description').notNull().default(''),
	durationMin: integer('duration_min').notNull().default(30),
	price: real('price').notNull().default(0),
	color: text('color').notNull().default('#0d9488'),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: createdAt(),
	version: integer('version').notNull().default(1)
});

export const staff = sqliteTable('staff', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	title: text('title').notNull().default(''),
	bio: text('bio').notNull().default(''),
	color: text('color').notNull().default('#0f766e'),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: createdAt(),
	version: integer('version').notNull().default(1)
});

export const workingHours = sqliteTable(
	'working_hours',
	{
		id: id(),
		businessId: text('business_id')
			.notNull()
			.references(() => businesses.id, { onDelete: 'cascade' }),
		staffId: text('staff_id').references(() => staff.id, { onDelete: 'cascade' }),
		dayOfWeek: integer('day_of_week').notNull(), // 0=Sunday … 6=Saturday
		startMin: integer('start_min').notNull(), // minutes from midnight, business local time
		endMin: integer('end_min').notNull(),
		isOpen: integer('is_open', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [
		// One row per business-wide day and one per staff day: concurrent
		// saveHours batches can never duplicate a day (NULL staff needs a
		// partial index — a plain unique treats NULLs as distinct).
		uniqueIndex('working_hours_business_day_idx')
			.on(t.businessId, t.dayOfWeek)
			.where(sql`${t.staffId} IS NULL`),
		uniqueIndex('working_hours_staff_day_idx')
			.on(t.businessId, t.staffId, t.dayOfWeek)
			.where(sql`${t.staffId} IS NOT NULL`)
	]
);

export const clients = sqliteTable(
	'clients',
	{
		id: id(),
		businessId: text('business_id')
			.notNull()
			.references(() => businesses.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		phone: text('phone').notNull(),
		// Canonical identity (domain normalizePhone); unique per business so
		// concurrent bookings with the same number can never split a client.
		phoneNormalized: text('phone_normalized').notNull().default(''),
		email: text('email').notNull().default(''),
		tags: text('tags').notNull().default('[]'), // JSON string[]
		notes: text('notes').notNull().default(''),
		lastVisitAt: integer('last_visit_at', { mode: 'timestamp_ms' }),
		createdAt: createdAt(),
		version: integer('version').notNull().default(1)
	},
	(t) => [uniqueIndex('clients_business_phone_normalized_idx').on(t.businessId, t.phoneNormalized)]
);

export const appointments = sqliteTable(
	'appointments',
	{
		id: id(),
		businessId: text('business_id')
			.notNull()
			.references(() => businesses.id, { onDelete: 'cascade' }),
		clientId: text('client_id')
			.notNull()
			.references(() => clients.id, { onDelete: 'cascade' }),
		serviceId: text('service_id')
			.notNull()
			.references(() => services.id, { onDelete: 'cascade' }),
		staffId: text('staff_id')
			.notNull()
			.references(() => staff.id, { onDelete: 'cascade' }),
		startsAt: integer('starts_at', { mode: 'timestamp_ms' }).notNull(),
		endsAt: integer('ends_at', { mode: 'timestamp_ms' }).notNull(),
		// pending | confirmed | completed | cancelled | no_show
		status: text('status').notNull().default('pending'),
		source: text('source').notNull().default('public'), // public | ai | dashboard | api
		referenceCode: text('reference_code').notNull().unique(),
		// Client-generated idempotency key + request fingerprint: a retry
		// after a lost response replays the original booking instead of
		// creating a second one (unique per business below).
		idempotencyKey: text('idempotency_key'),
		idempotencyFingerprint: text('idempotency_fingerprint'),
		notes: text('notes').notNull().default(''),
		priceSnapshot: real('price_snapshot').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [
		index('appointments_business_start_idx').on(t.businessId, t.startsAt),
		index('appointments_staff_start_idx').on(t.staffId, t.startsAt),
		uniqueIndex('appointments_business_idempotency_idx').on(t.businessId, t.idempotencyKey)
	]
);

export const conversations = sqliteTable('conversations', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	clientName: text('client_name').notNull().default('زائر'),
	channel: text('channel').notNull().default('web'), // web | whatsapp
	status: text('status').notNull().default('open'), // open | escalated | closed
	createdAt: createdAt(),
	version: integer('version').notNull().default(1)
});

export const messages = sqliteTable(
	'messages',
	{
		id: id(),
		conversationId: text('conversation_id')
			.notNull()
			.references(() => conversations.id, { onDelete: 'cascade' }),
		role: text('role').notNull(), // user | assistant | system
		content: text('content').notNull(),
		createdAt: createdAt(),
		// Client-generated per message intent: a retry after a lost response
		// replays instead of duplicating the message (unique per conversation;
		// NULLs stay distinct for server-generated rows).
		clientMessageId: text('client_message_id')
	},
	(t) => [
		uniqueIndex('messages_conversation_client_msg_idx').on(t.conversationId, t.clientMessageId)
	]
);

export const reminderRules = sqliteTable('reminder_rules', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	trigger: text('trigger').notNull().default('before_appointment'), // before_appointment | booking_created | after_visit
	offsetHours: integer('offset_hours').notNull().default(24),
	channel: text('channel').notNull().default('whatsapp'), // whatsapp | email | sms
	template: text('template').notNull().default(''),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: createdAt(),
	version: integer('version').notNull().default(1)
});

export const outbox = sqliteTable('outbox', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	appointmentId: text('appointment_id').references(() => appointments.id, {
		onDelete: 'set null'
	}),
	channel: text('channel').notNull().default('whatsapp'),
	recipient: text('recipient').notNull(),
	body: text('body').notNull(),
	status: text('status').notNull().default('queued'), // queued | sent | failed | simulated
	scheduledFor: integer('scheduled_for', { mode: 'timestamp_ms' }).notNull(),
	sentAt: integer('sent_at', { mode: 'timestamp_ms' }),
	createdAt: createdAt()
});

export const auditLog = sqliteTable('audit_log', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	actor: text('actor').notNull().default('system'),
	action: text('action').notNull(),
	entity: text('entity').notNull().default(''),
	entityId: text('entity_id').notNull().default(''),
	details: text('details').notNull().default(''),
	createdAt: createdAt()
});

export const apiKeys = sqliteTable('api_keys', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	name: text('name').notNull(),
	keyHash: text('key_hash').notNull(),
	prefix: text('prefix').notNull(),
	lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
	createdAt: createdAt()
});

export const webhooks = sqliteTable('webhooks', {
	id: id(),
	businessId: text('business_id')
		.notNull()
		.references(() => businesses.id, { onDelete: 'cascade' }),
	url: text('url').notNull(),
	events: text('events').notNull().default('booking.created'),
	secretHash: text('secret_hash').notNull().default(''),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: createdAt(),
	version: integer('version').notNull().default(1)
});

/**
 * Idempotency records for dashboard mutations (creates, desired-state
 * toggles, CAS updates, deletes): one row per (business, client key),
 * written in the SAME batch as the mutation + audit row. A retry with the
 * same key + same payload fingerprint replays the stored result; the same
 * key with a different fingerprint is a 409, never a silent second effect.
 */
export const idempotencyKeys = sqliteTable(
	'idempotency_keys',
	{
		id: id(),
		businessId: text('business_id')
			.notNull()
			.references(() => businesses.id, { onDelete: 'cascade' }),
		key: text('key').notNull(),
		operation: text('operation').notNull(),
		fingerprint: text('fingerprint').notNull(),
		result: text('result').notNull().default('{}'), // JSON
		createdAt: createdAt()
	},
	(t) => [
		uniqueIndex('idempotency_keys_business_key_idx').on(t.businessId, t.key),
		index('idempotency_keys_created_idx').on(t.createdAt)
	]
);

/**
 * Fixed-window rate-limit buckets for public endpoints. The counter only
 * ever moves by one atomic INSERT … ON CONFLICT DO UPDATE … WHERE
 * count < limit statement (services/rate-limit.ts) — no read-then-write.
 * Bucket keys carry a hash of the client IP, never the raw address.
 */
export const rateLimits = sqliteTable(
	'rate_limits',
	{
		bucket: text('bucket').primaryKey(),
		count: integer('count').notNull().default(0),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => [index('rate_limits_expires_idx').on(t.expiresAt)]
);

export type Business = typeof businesses.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Staff = typeof staff.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type WorkingHoursRow = typeof workingHours.$inferSelect;
