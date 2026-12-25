/**
 * Mawid typed API contract (oRPC + shared Zod schemas).
 *
 * Single source of truth for every client↔server call the Svelte app makes:
 * the browser client (`src/lib/rpc-client.ts`) and the Hono-mounted server
 * router (`src/lib/server/api/router.ts`) both derive their types from this
 * contract, so a renamed field or changed payload is a compile error on both
 * sides — no hand-written `fetch` + `as` casts.
 *
 * Lives in `shared/` (not `server/`) because the client imports it; it must
 * never import DB/server/Svelte code (enforced by tests/architecture.test.ts
 * layer rules for features, and by convention here).
 */
import { oc } from '@orpc/contract';
import { z } from 'zod';

const slug = z.string().min(1).max(80);
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const appointmentStatus = z.enum([
	'pending',
	'confirmed',
	'completed',
	'cancelled',
	'no_show'
]);

const slot = z.object({
	startMin: z.number().int(),
	label: z.string(),
	available: z.boolean(),
	startsAt: z.string()
});

const appointmentRow = z.object({
	id: z.string(),
	referenceCode: z.string(),
	startsAt: z.string(),
	endsAt: z.string(),
	status: z.string(),
	source: z.string(),
	price: z.number(),
	notes: z.string(),
	clientId: z.string(),
	clientName: z.string(),
	clientPhone: z.string(),
	serviceName: z.string(),
	staffName: z.string(),
	staffColor: z.string()
});

const clientRow = z.object({
	id: z.string(),
	name: z.string(),
	phone: z.string(),
	email: z.string(),
	tags: z.array(z.string()),
	notes: z.string(),
	visits: z.number().int(),
	totalBookings: z.number().int(),
	spent: z.number(),
	createdAt: z.string(),
	lastVisitAt: z.string().nullable()
});

const outboxRow = z.object({
	id: z.string(),
	businessId: z.string(),
	appointmentId: z.string().nullable(),
	channel: z.string(),
	recipient: z.string(),
	body: z.string(),
	status: z.string(),
	scheduledFor: z.string(),
	sentAt: z.string().nullable(),
	createdAt: z.string()
});

export const contract = {
	health: oc.output(z.object({ ok: z.boolean(), service: z.string(), time: z.string() })),

	public: {
		availability: oc
			.input(
				z.object({
					slug,
					serviceId: z.string().min(1),
					staffId: z.string().min(1),
					date: dateStr
				})
			)
			.output(z.object({ slots: z.array(slot) })),

		createBooking: oc
			.input(
				z.object({
					slug,
					serviceId: z.string().min(1),
					staffId: z.string().min(1),
					date: dateStr,
					startMin: z.number().int().min(0).max(1439),
					clientName: z.string().min(2).max(80),
					clientPhone: z.string().min(8).max(20),
					clientEmail: z.string().email().optional().or(z.literal('')),
					notes: z.string().max(500).optional(),
					// Client-generated per attempt; retries of the same payload
					// reuse it so the server replays instead of double-booking.
					idempotencyKey: z.string().uuid()
				})
			)
			.output(
				z.object({
					referenceCode: z.string(),
					startsAt: z.string(),
					status: z.string()
				})
			),

		chat: oc
			.input(
				z.object({
					slug,
					message: z.string().min(1).max(1000),
					conversationId: z.string().uuid().optional(),
					clientName: z.string().max(80).optional(),
					// Per-message intent key: retries replay the same exchange
					// instead of duplicating messages / AI calls.
					clientMessageId: z.string().uuid()
				})
			)
			.output(
				z.object({
					conversationId: z.string(),
					reply: z.string(),
					escalated: z.boolean().optional()
				})
			)
	},

	dashboard: {
		stats: oc.output(
			z.object({
				todayCount: z.number().int(),
				weekBookings: z.number().int(),
				monthRevenue: z.number(),
				clients: z.number().int(),
				noShowRate: z.number(),
				repeatClients: z.number().int(),
				pending: z.number().int(),
				last7: z.array(
					z.object({ date: z.string(), bookings: z.number().int(), revenue: z.number() })
				)
			})
		),

		appointments: oc.output(z.object({ appointments: z.array(appointmentRow) })),

		setAppointmentStatus: oc
			.input(z.object({ id: z.string().min(1), status: appointmentStatus }))
			.output(z.object({ id: z.string(), status: z.string() })),

		clients: oc.output(z.object({ clients: z.array(clientRow) })),

		outbox: oc.output(z.object({ outbox: z.array(outboxRow) })),

		resetDemo: oc.output(z.object({ ok: z.boolean(), slug: z.string() })),

		saveService: oc
			.input(
				z
					.object({
						id: z.string().min(1).optional(),
						name: z.string().trim().min(2).max(80),
						nameEn: z.string().trim().max(80),
						description: z.string().trim().max(500),
						durationMin: z.number().int().min(5).max(480),
						price: z.number().min(0).max(1_000_000),
						color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
						// Per-intent key + CAS version (required when editing).
						idempotencyKey: z.string().uuid(),
						expectedVersion: z.number().int().min(1).optional()
					})
					.refine((v) => !v.id || v.expectedVersion !== undefined, {
						message: 'expectedVersion is required when editing a service'
					})
			)
			.output(z.object({ message: z.string(), id: z.string(), version: z.number().int() })),

		updateProfile: oc
			.input(
				z.object({
					name: z.string().trim().min(2).max(100),
					nameEn: z.string().trim().max(100),
					description: z.string().trim().max(1000),
					phone: z.string().trim().max(20),
					whatsapp: z.string().trim().max(20),
					email: z.union([z.email(), z.literal('')]),
					city: z.string().trim().max(80),
					address: z.string().trim().max(200),
					brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
					currency: z.enum(['EGP', 'SAR', 'AED', 'KWD', 'USD']),
					timezone: z.enum([
						'Africa/Cairo',
						'Asia/Riyadh',
						'Asia/Dubai',
						'Asia/Kuwait',
						'Asia/Qatar',
						'Asia/Baghdad',
						'Asia/Amman',
						'Asia/Beirut',
						'Africa/Casablanca',
						'Africa/Algiers'
					]),
					slotStepMin: z
						.number()
						.int()
						.refine((v) => [15, 30, 45, 60].includes(v)),
					idempotencyKey: z.string().uuid(),
					expectedVersion: z.number().int().min(1)
				})
			)
			.output(z.object({ message: z.string(), version: z.number().int() })),

		testWebhook: oc.input(z.object({ url: z.string().url() })).output(
			z.object({
				ok: z.boolean(),
				status: z.number().int().optional(),
				error: z.string().optional()
			})
		)
	}
};

export type Contract = typeof contract;
