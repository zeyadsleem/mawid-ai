import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb, type Db } from './db';
import * as s from './db/schema';
import { getAuth } from './auth';
import { aiReply } from './ai';
import {
	availability,
	audit,
	createBooking,
	dashboardStats,
	getBusinessBySlug,
	getBusinessForUser,
	upcomingAppointments
} from './domain';
import { seedDemo } from './seed';

/**
 * Typed Hono API mounted inside SvelteKit at /api/*.
 * The same app can be lifted into a standalone Cloudflare Worker unchanged —
 * it only depends on the D1 binding + env, never on SvelteKit internals.
 */
export function createApi(platform?: App.Platform | null) {
	const db = getDb(platform);
	const app = new Hono()
		.basePath('/api')
		.get('/health', (c) =>
			c.json({ ok: true, service: 'mawid-api', time: new Date().toISOString() })
		)

		/* ---------------- Public booking ---------------- */
		.get('/public/:slug', async (c) => {
			const business = await getBusinessBySlug(db, c.req.param('slug'));
			if (!business) return c.json({ error: 'not_found' }, 404);
			const [services, staff] = await Promise.all([
				db
					.select()
					.from(s.services)
					.where(and(eq(s.services.businessId, business.id), eq(s.services.active, true))),
				db
					.select()
					.from(s.staff)
					.where(and(eq(s.staff.businessId, business.id), eq(s.staff.active, true)))
			]);
			return c.json({ business, services, staff });
		})
		.get(
			'/public/:slug/availability',
			zValidator(
				'query',
				z.object({
					serviceId: z.string().min(1),
					staffId: z.string().min(1),
					date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
				})
			),
			async (c) => {
				const business = await getBusinessBySlug(db, c.req.param('slug'));
				if (!business) return c.json({ error: 'not_found' }, 404);
				const { serviceId, staffId, date } = c.req.valid('query');
				const slots = await availability(db, business, serviceId, staffId, date);
				return c.json({
					slots: slots.map((sl) => ({
						startMin: sl.startMin,
						label: sl.label,
						available: sl.available,
						startsAt: sl.startsAt.toISOString()
					}))
				});
			}
		)
		.post(
			'/public/:slug/bookings',
			zValidator(
				'json',
				z.object({
					serviceId: z.string().min(1),
					staffId: z.string().min(1),
					date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
					startMin: z.number().int().min(0).max(1439),
					clientName: z.string().min(2).max(80),
					clientPhone: z.string().min(8).max(20),
					clientEmail: z.string().email().optional().or(z.literal('')),
					notes: z.string().max(500).optional()
				})
			),
			async (c) => {
				const business = await getBusinessBySlug(db, c.req.param('slug'));
				if (!business) return c.json({ error: 'not_found' }, 404);
				const body = c.req.valid('json');
				const result = await createBooking(db, { business, ...body, source: 'public' });
				if (!result.ok) {
					return c.json(
						{ error: result.error, message: 'هذا الموعد لم يعد متاحًا، اختر وقتًا آخر.' },
						409
					);
				}
				await fireWebhooks(db, business.id, 'booking.created', {
					referenceCode: result.appointment.referenceCode,
					startsAt: result.appointment.startsAt.toISOString()
				});
				return c.json(
					{
						referenceCode: result.appointment.referenceCode,
						startsAt: result.appointment.startsAt.toISOString(),
						status: result.appointment.status
					},
					201
				);
			}
		)
		.post(
			'/public/:slug/chat',
			zValidator(
				'json',
				z.object({
					message: z.string().min(1).max(1000),
					conversationId: z.string().optional(),
					clientName: z.string().max(80).optional()
				})
			),
			async (c) => {
				const business = await getBusinessBySlug(db, c.req.param('slug'));
				if (!business) return c.json({ error: 'not_found' }, 404);
				const { message, conversationId, clientName } = c.req.valid('json');
				let convId = conversationId;
				if (!convId) {
					const [conv] = await db
						.insert(s.conversations)
						.values({ businessId: business.id, clientName: clientName || 'زائر', channel: 'web' })
						.returning();
					convId = conv.id;
				}
				await db
					.insert(s.messages)
					.values({ conversationId: convId, role: 'user', content: message });
				const reply = await aiReply(db, business, message);
				await db
					.insert(s.messages)
					.values({ conversationId: convId, role: 'assistant', content: reply.reply });
				if (reply.escalated) {
					await db
						.update(s.conversations)
						.set({ status: 'escalated' })
						.where(eq(s.conversations.id, convId));
				}
				return c.json({ conversationId: convId, ...reply });
			}
		)

		/* ---------------- Authenticated dashboard ---------------- */
		.use('/dashboard/*', async (c, next) => {
			const session = await getAuth(platform).api.getSession({ headers: c.req.raw.headers });
			if (!session) return c.json({ error: 'unauthorized' }, 401);
			const membership = await getBusinessForUser(db, session.user.id);
			if (!membership) return c.json({ error: 'no_workspace' }, 403);
			c.set('userId' as never, session.user.id as never);
			c.set('business' as never, membership.business as never);
			await next();
		})
		.get('/dashboard/stats', async (c) => {
			const business = c.get('business' as never) as s.Business;
			return c.json(await dashboardStats(db, business));
		})
		.get('/dashboard/appointments', async (c) => {
			const business = c.get('business' as never) as s.Business;
			const rows = await upcomingAppointments(db, business.id, 100);
			return c.json({
				appointments: rows.map((r) => ({
					id: r.appointment.id,
					referenceCode: r.appointment.referenceCode,
					startsAt: r.appointment.startsAt.toISOString(),
					endsAt: r.appointment.endsAt.toISOString(),
					status: r.appointment.status,
					source: r.appointment.source,
					price: r.appointment.priceSnapshot,
					clientName: r.client.name,
					clientPhone: r.client.phone,
					serviceName: r.service.name,
					staffName: r.staff.name,
					staffColor: r.staff.color
				}))
			});
		})
		.patch(
			'/dashboard/appointments/:id/status',
			zValidator(
				'json',
				z.object({ status: z.enum(['pending', 'confirmed', 'completed', 'cancelled', 'no_show']) })
			),
			async (c) => {
				const business = c.get('business' as never) as s.Business;
				const userId = c.get('userId' as never) as string;
				const { status } = c.req.valid('json');
				const [updated] = await db
					.update(s.appointments)
					.set({ status })
					.where(
						and(
							eq(s.appointments.id, c.req.param('id')),
							eq(s.appointments.businessId, business.id)
						)
					)
					.returning();
				if (!updated) return c.json({ error: 'not_found' }, 404);
				await audit(
					db,
					business.id,
					userId,
					`appointment.${status}`,
					'appointment',
					updated.id,
					updated.referenceCode
				);
				return c.json({ id: updated.id, status: updated.status });
			}
		)
		.get('/dashboard/clients', async (c) => {
			const business = c.get('business' as never) as s.Business;
			const clients = await db
				.select()
				.from(s.clients)
				.where(eq(s.clients.businessId, business.id))
				.orderBy(desc(s.clients.createdAt));
			const appts = await db
				.select()
				.from(s.appointments)
				.where(eq(s.appointments.businessId, business.id));
			return c.json({
				clients: clients.map((cl) => {
					const mine = appts.filter((a) => a.clientId === cl.id);
					return {
						...cl,
						tags: safeTags(cl.tags),
						visits: mine.filter((a) => a.status === 'completed').length,
						totalBookings: mine.length,
						spent: mine
							.filter((a) => a.status !== 'cancelled')
							.reduce((sum, a) => sum + a.priceSnapshot, 0),
						createdAt: cl.createdAt.toISOString(),
						lastVisitAt: cl.lastVisitAt?.toISOString() ?? null
					};
				})
			});
		})
		.get('/dashboard/outbox', async (c) => {
			const business = c.get('business' as never) as s.Business;
			const rows = await db
				.select()
				.from(s.outbox)
				.where(eq(s.outbox.businessId, business.id))
				.orderBy(desc(s.outbox.createdAt))
				.limit(50);
			return c.json({
				outbox: rows.map((r) => ({
					...r,
					scheduledFor: r.scheduledFor.toISOString(),
					sentAt: r.sentAt?.toISOString() ?? null,
					createdAt: r.createdAt.toISOString()
				}))
			});
		})
		.post('/dashboard/reset-demo', async (c) => {
			const userId = c.get('userId' as never) as string;
			const business = await seedDemo(db, userId, true);
			return c.json({ ok: true, slug: business.slug });
		})
		.post(
			'/dashboard/webhooks/test',
			zValidator('json', z.object({ url: z.string().url() })),
			async (c) => {
				const { url } = c.req.valid('json');
				try {
					const res = await fetch(url, {
						method: 'POST',
						headers: { 'content-type': 'application/json', 'x-mawid-event': 'test' },
						body: JSON.stringify({ event: 'test', at: new Date().toISOString() }),
						signal: AbortSignal.timeout(5000)
					});
					return c.json({ ok: res.ok, status: res.status });
				} catch (e) {
					return c.json({ ok: false, error: e instanceof Error ? e.message : 'fetch failed' }, 502);
				}
			}
		);

	return app;
}

export type Api = ReturnType<typeof createApi>;

function safeTags(tags: string): string[] {
	try {
		const parsed = JSON.parse(tags);
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
}

async function fireWebhooks(db: Db, businessId: string, event: string, payload: unknown) {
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
		// Fire-and-forget; failures are logged in the audit trail, never block booking.
		fetch(hook.url, {
			method: 'POST',
			headers: { 'content-type': 'application/json', 'x-mawid-event': event },
			body: JSON.stringify({ event, data: payload }),
			signal: AbortSignal.timeout(5000)
		}).catch(() => audit(db, businessId, 'system', 'webhook.failed', 'webhook', hook.id, hook.url));
	}
}

export { asc };
