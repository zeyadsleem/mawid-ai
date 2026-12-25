/**
 * oRPC router implementing the shared contract (`src/lib/shared/contract.ts`).
 *
 * Mounted inside the Hono app at `/api/rpc/*` (see `app.ts`); the legacy REST
 * routes in `app.ts` stay for external/public API compatibility, but the
 * Svelte app itself only calls this typed router via `src/lib/rpc-client.ts`.
 *
 * Context is built per-request by the Hono mount: DB handle + raw headers
 * (for the Better Auth session lookup on dashboard procedures).
 */
import { implement, ORPCError } from '@orpc/server';
import { contract } from '#lib/shared/contract.ts';
import { safeTags } from '#lib/shared/tags.ts';
import type { Db } from '../db/index.ts';
import { getAuth } from '../auth.ts';
import { aiReply } from '../services/ai.ts';
import {
	availability,
	createBooking,
	dashboardStats,
	getBusinessBySlug,
	getBusinessForUser,
	upcomingAppointments
} from '../services/booking.ts';
import { setAppointmentStatus } from '../services/appointments.ts';
import { clientsWithAppointments } from '../services/clients.ts';
import { publicChat } from '../services/inbox.ts';
import { fireWebhooks, listOutbox, testWebhook } from '../services/automations.ts';
import { seedDemo } from '../seed.ts';
import { createService, updateService } from '../services/catalog.ts';
import { enforceRateLimit, type RateLimitScope } from '../services/rate-limit.ts';
import { updateProfile } from '../services/settings.ts';

export interface RpcContext {
	db: Db;
	platform?: App.Platform | null;
	headers: Headers;
}

const os = implement(contract).$context<RpcContext>();

async function requireRpcBusiness(ctx: RpcContext) {
	const session = await getAuth(ctx.platform).api.getSession({ headers: ctx.headers });
	if (!session) throw new ORPCError('UNAUTHORIZED', { message: 'unauthorized' });
	const membership = await getBusinessForUser(ctx.db, session.user.id);
	if (!membership) throw new ORPCError('FORBIDDEN', { message: 'no_workspace' });
	return { userId: session.user.id, email: session.user.email, business: membership.business };
}

async function requirePublicBusiness(ctx: RpcContext, slug: string) {
	const business = await getBusinessBySlug(ctx.db, slug);
	if (!business) throw new ORPCError('NOT_FOUND', { message: 'not_found' });
	return business;
}

async function rateLimit(ctx: RpcContext, scope: RateLimitScope, businessId: string) {
	const verdict = await enforceRateLimit(ctx.db, scope, businessId, ctx.headers);
	if (!verdict.allowed)
		throw new ORPCError('TOO_MANY_REQUESTS', {
			message: `طلبات كثيرة جدًا، حاول بعد ${verdict.retryAfterSec} ثانية.`
		});
}

export const rpcRouter = os.router({
	health: os.health.handler(() => ({
		ok: true,
		service: 'mawid-api',
		time: new Date().toISOString()
	})),

	public: {
		availability: os.public.availability.handler(async ({ input, context }) => {
			const business = await requirePublicBusiness(context, input.slug);
			await rateLimit(context, 'availability', business.id);
			const slots = await availability(
				context.db,
				business,
				input.serviceId,
				input.staffId,
				input.date
			);
			return {
				slots: slots.map((sl) => ({
					startMin: sl.startMin,
					label: sl.label,
					available: sl.available,
					startsAt: sl.startsAt.toISOString()
				}))
			};
		}),

		createBooking: os.public.createBooking.handler(async ({ input, context }) => {
			const business = await requirePublicBusiness(context, input.slug);
			await rateLimit(context, 'booking', business.id);
			const { slug: _slug, ...body } = input;
			const result = await createBooking(context.db, { business, ...body, source: 'public' });
			if (!result.ok) {
				throw new ORPCError('CONFLICT', {
					message:
						result.error === 'idempotency_conflict'
							? 'طلب مكرر ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.'
							: 'هذا الموعد لم يعد متاحًا، اختر وقتًا آخر.'
				});
			}
			// Replay of an earlier attempt: no duplicate webhook.
			if (!result.replayed)
				await fireWebhooks(context.db, business.id, 'booking.created', {
					referenceCode: result.appointment.referenceCode,
					startsAt: result.appointment.startsAt.toISOString()
				});
			return {
				referenceCode: result.appointment.referenceCode,
				startsAt: result.appointment.startsAt.toISOString(),
				status: result.appointment.status
			};
		}),

		chat: os.public.chat.handler(async ({ input, context }) => {
			const business = await requirePublicBusiness(context, input.slug);
			await rateLimit(context, 'chat', business.id);
			const result = await publicChat(
				context.db,
				business,
				{
					message: input.message,
					conversationId: input.conversationId,
					clientName: input.clientName,
					clientMessageId: input.clientMessageId
				},
				(m, conversationId) => aiReply(context.db, business, m, undefined, conversationId)
			);
			if (!result.ok)
				throw new ORPCError(result.error === 'not_found' ? 'NOT_FOUND' : 'CONFLICT', {
					message:
						result.error === 'not_found'
							? 'المحادثة غير موجودة'
							: 'رسالة مكررة ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.'
				});
			return {
				conversationId: result.conversationId,
				reply: result.reply,
				escalated: result.escalated
			};
		})
	},

	dashboard: {
		stats: os.dashboard.stats.handler(async ({ context }) => {
			const { business } = await requireRpcBusiness(context);
			return dashboardStats(context.db, business);
		}),

		appointments: os.dashboard.appointments.handler(async ({ context }) => {
			const { business } = await requireRpcBusiness(context);
			const rows = await upcomingAppointments(context.db, business.id, 100);
			return {
				appointments: rows.map((r) => ({
					id: r.appointment.id,
					referenceCode: r.appointment.referenceCode,
					startsAt: r.appointment.startsAt.toISOString(),
					endsAt: r.appointment.endsAt.toISOString(),
					status: r.appointment.status,
					source: r.appointment.source,
					price: r.appointment.priceSnapshot,
					notes: r.appointment.notes,
					clientId: r.client.id,
					clientName: r.client.name,
					clientPhone: r.client.phone,
					serviceName: r.service.name,
					staffName: r.staff.name,
					staffColor: r.staff.color
				}))
			};
		}),

		setAppointmentStatus: os.dashboard.setAppointmentStatus.handler(async ({ input, context }) => {
			const { business, userId } = await requireRpcBusiness(context);
			const result = await setAppointmentStatus(
				context.db,
				business.id,
				userId,
				input.id,
				input.status
			);
			if (!result.ok)
				throw new ORPCError(result.code === 404 ? 'NOT_FOUND' : 'CONFLICT', {
					message: result.error
				});
			return { id: result.appointment.id, status: result.appointment.status };
		}),

		clients: os.dashboard.clients.handler(async ({ context }) => {
			const { business } = await requireRpcBusiness(context);
			const { clientRows, appts } = await clientsWithAppointments(context.db, business.id);
			return {
				clients: clientRows.map((cl) => {
					const mine = appts.filter((a) => a.clientId === cl.id);
					return {
						id: cl.id,
						name: cl.name,
						phone: cl.phone,
						email: cl.email,
						tags: safeTags(cl.tags),
						notes: cl.notes,
						visits: mine.filter((a) => a.status === 'completed').length,
						totalBookings: mine.length,
						spent: mine
							.filter((a) => a.status !== 'cancelled')
							.reduce((sum, a) => sum + a.priceSnapshot, 0),
						createdAt: cl.createdAt.toISOString(),
						lastVisitAt: cl.lastVisitAt?.toISOString() ?? null
					};
				})
			};
		}),

		outbox: os.dashboard.outbox.handler(async ({ context }) => {
			const { business } = await requireRpcBusiness(context);
			const rows = await listOutbox(context.db, business.id);
			return {
				outbox: rows.map((r) => ({
					id: r.id,
					businessId: r.businessId,
					appointmentId: r.appointmentId,
					channel: r.channel,
					recipient: r.recipient,
					body: r.body,
					status: r.status,
					scheduledFor: r.scheduledFor.toISOString(),
					sentAt: r.sentAt?.toISOString() ?? null,
					createdAt: r.createdAt.toISOString()
				}))
			};
		}),

		resetDemo: os.dashboard.resetDemo.handler(async ({ context }) => {
			const { userId } = await requireRpcBusiness(context);
			const business = await seedDemo(context.db, userId, true);
			return { ok: true, slug: business.slug };
		}),

		saveService: os.dashboard.saveService.handler(async ({ input, context }) => {
			const { business, email } = await requireRpcBusiness(context);
			const { id, idempotencyKey, expectedVersion, ...data } = input;
			if (id) {
				const updated = await updateService(context.db, business.id, email, id, data, {
					idempotencyKey,
					expectedVersion
				});
				if (!updated.ok)
					throw new ORPCError(updated.error === 'not_found' ? 'NOT_FOUND' : 'CONFLICT', {
						message:
							updated.error === 'not_found'
								? 'الخدمة غير موجودة'
								: updated.error === 'stale'
									? 'عدّل شخص آخر الخدمة للتو، حدّث الصفحة وحاول مرة أخرى.'
									: 'طلب مكرر ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.'
					});
				return {
					message: 'تم حفظ تعديلات الخدمة',
					id: updated.value.id,
					version: updated.value.version
				};
			}
			const created = await createService(context.db, business.id, email, data, {
				idempotencyKey
			});
			if (!created.ok)
				throw new ORPCError('CONFLICT', {
					message: 'طلب مكرر ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.'
				});
			return { message: 'تمت إضافة الخدمة', id: created.value.id, version: 1 };
		}),

		updateProfile: os.dashboard.updateProfile.handler(async ({ input, context }) => {
			const { business, email } = await requireRpcBusiness(context);
			const { idempotencyKey, expectedVersion, ...data } = input;
			const updated = await updateProfile(context.db, business.id, email, data, {
				idempotencyKey,
				expectedVersion
			});
			if (!updated.ok)
				throw new ORPCError('CONFLICT', {
					message:
						updated.error === 'stale'
							? 'عدّل شخص آخر بيانات المنشأة للتو، حدّث الصفحة وحاول مرة أخرى.'
							: 'طلب مكرر ببيانات مختلفة، حدّث الصفحة وحاول مرة أخرى.'
				});
			return { message: 'تم حفظ بيانات المنشأة', version: updated.value.version };
		}),

		testWebhook: os.dashboard.testWebhook.handler(async ({ input, context }) => {
			const { business } = await requireRpcBusiness(context);
			await rateLimit(context, 'webhookTest', business.id);
			return testWebhook(input.url);
		})
	}
});
