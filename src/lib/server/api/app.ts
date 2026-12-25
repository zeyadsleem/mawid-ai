import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { getDb } from '../db';
import { getAuth } from '../auth';
import { aiReply } from '../services/ai';
import {
	availability,
	createBooking,
	dashboardStats,
	getBusinessBySlug,
	getBusinessForUser,
	upcomingAppointments,
	type Business
} from '../services/booking';
import { publicCatalog } from '../services/catalog';
import { setAppointmentStatus } from '../services/appointments';
import { clientsWithAppointments } from '../services/clients';
import { publicChat } from '../services/inbox';
import { fireWebhooks, listOutbox, testWebhook } from '../services/automations';
import { seedDemo } from '../seed';
import { safeTags } from '#lib/shared/tags.ts';
import { RPCHandler } from '@orpc/server/fetch';
import { rpcRouter } from './router.ts';
import { enforceRateLimit, type RateLimitScope } from '../services/rate-limit';

const rpcHandler = new RPCHandler(rpcRouter);

async function rateLimited(
	db: ReturnType<typeof getDb>,
	scope: RateLimitScope,
	businessId: string,
	headers: Headers
): Promise<number | null> {
	const verdict = await enforceRateLimit(db, scope, businessId, headers);
	return verdict.allowed ? null : verdict.retryAfterSec;
}

/**
 * Typed Hono API mounted inside SvelteKit at /api/*.
 * The same app can be lifted into a standalone Cloudflare Worker unchanged —
 * it only depends on the D1 binding + env, never on SvelteKit internals.
 *
 * The Svelte app calls the oRPC typed contract at `/api/rpc/*`
 * (`src/lib/shared/contract.ts` + `src/lib/rpc-client.ts`); the REST routes
 * below remain as the public/external API surface.
 */
export function createApi(platform?: App.Platform | null) {
	const db = getDb(platform);
	const app = new Hono()
		.basePath('/api')
		.use('/rpc/*', async (c, next) => {
			const { matched, response } = await rpcHandler.handle(c.req.raw, {
				prefix: '/api/rpc',
				context: { db, platform, headers: c.req.raw.headers }
			});
			if (matched) return c.newResponse(response.body, response);
			await next();
		})
		.get('/health', (c) =>
			c.json({ ok: true, service: 'mawid-api', time: new Date().toISOString() })
		)

		/* ---------------- Public booking ---------------- */
		.get('/public/:slug', async (c) => {
			const business = await getBusinessBySlug(db, c.req.param('slug'));
			if (!business) return c.json({ error: 'not_found' }, 404);
			const retry = await rateLimited(db, 'catalog', business.id, c.req.raw.headers);
			if (retry !== null)
				return c.json({ error: 'rate_limited', retryAfterSec: retry }, 429, {
					'Retry-After': String(retry)
				});
			const { services, staff } = await publicCatalog(db, business.id);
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
				const retry = await rateLimited(db, 'availability', business.id, c.req.raw.headers);
				if (retry !== null)
					return c.json({ error: 'rate_limited', retryAfterSec: retry }, 429, {
						'Retry-After': String(retry)
					});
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
					notes: z.string().max(500).optional(),
					idempotencyKey: z.string().min(8).max(200).optional()
				})
			),
			async (c) => {
				const business = await getBusinessBySlug(db, c.req.param('slug'));
				if (!business) return c.json({ error: 'not_found' }, 404);
				const retry = await rateLimited(db, 'booking', business.id, c.req.raw.headers);
				if (retry !== null)
					return c.json({ error: 'rate_limited', retryAfterSec: retry }, 429, {
						'Retry-After': String(retry)
					});
				const body = c.req.valid('json');
				// Idempotency-Key header wins; body field is the fallback.
				// Required: without a key a retry after a lost response
				// cannot replay and may double-book (2026-12-25 audit).
				const idempotencyKey = c.req.header('Idempotency-Key') || body.idempotencyKey;
				if (!idempotencyKey)
					return c.json(
						{
							error: 'idempotency_key_required',
							message: 'أرسل Idempotency-Key فريدًا لكل محاولة حجز.'
						},
						400
					);
				const result = await createBooking(db, {
					business,
					...body,
					idempotencyKey,
					source: 'public'
				});
				if (!result.ok) {
					return c.json(
						{
							error: result.error,
							message:
								result.error === 'idempotency_conflict'
									? 'طلب مكرر ببيانات مختلفة.'
									: 'هذا الموعد لم يعد متاحًا، اختر وقتًا آخر.'
						},
						409
					);
				}
				if (!result.replayed)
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
					result.replayed ? 200 : 201
				);
			}
		)
		.post(
			'/public/:slug/chat',
			zValidator(
				'json',
				z.object({
					message: z.string().min(1).max(1000),
					conversationId: z.string().uuid().optional(),
					clientName: z.string().max(80).optional(),
					clientMessageId: z.string().uuid().optional()
				})
			),
			async (c) => {
				const business = await getBusinessBySlug(db, c.req.param('slug'));
				if (!business) return c.json({ error: 'not_found' }, 404);
				const retry = await rateLimited(db, 'chat', business.id, c.req.raw.headers);
				if (retry !== null)
					return c.json({ error: 'rate_limited', retryAfterSec: retry }, 429, {
						'Retry-After': String(retry)
					});
				const { message, conversationId, clientName, clientMessageId } = c.req.valid('json');
				const result = await publicChat(
					db,
					business,
					{ message, conversationId, clientName, clientMessageId },
					(m, conversationId) => aiReply(db, business, m, undefined, conversationId)
				);
				if (!result.ok)
					return c.json({ error: result.error }, result.error === 'not_found' ? 404 : 409);
				return c.json({
					conversationId: result.conversationId,
					reply: result.reply,
					escalated: result.escalated
				});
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
			const business = c.get('business' as never) as Business;
			return c.json(await dashboardStats(db, business));
		})
		.get('/dashboard/appointments', async (c) => {
			const business = c.get('business' as never) as Business;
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
				const business = c.get('business' as never) as Business;
				const userId = c.get('userId' as never) as string;
				const { status } = c.req.valid('json');
				const result = await setAppointmentStatus(
					db,
					business.id,
					userId,
					c.req.param('id'),
					status
				);
				if (!result.ok)
					return c.json(
						{ error: result.code === 404 ? 'not_found' : 'conflict', message: result.error },
						result.code
					);
				return c.json({ id: result.appointment.id, status: result.appointment.status });
			}
		)
		.get('/dashboard/clients', async (c) => {
			const business = c.get('business' as never) as Business;
			const { clientRows: clients, appts } = await clientsWithAppointments(db, business.id);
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
			const business = c.get('business' as never) as Business;
			const rows = await listOutbox(db, business.id);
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
				const business = c.get('business' as never) as Business;
				const retry = await rateLimited(db, 'webhookTest', business.id, c.req.raw.headers);
				if (retry !== null)
					return c.json({ error: 'rate_limited', retryAfterSec: retry }, 429, {
						'Retry-After': String(retry)
					});
				const { url } = c.req.valid('json');
				const result = await testWebhook(url);
				if ('error' in result) return c.json({ ok: false, error: result.error }, 502);
				return c.json(result);
			}
		);

	return app;
}

export type Api = ReturnType<typeof createApi>;
