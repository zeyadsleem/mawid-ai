import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';
import { availability, createBooking, findBookingByIdempotencyKey } from './booking';
import { normalizePhone } from '../../domain/booking';
import { addDays, localDateStr, minutesLabel } from '../../shared/slots';
import { money } from '../../shared/format';
import { getEnv, type MawidEnv } from '../env';

/**
 * AI receptionist with two modes:
 * 1. Provider mode — any OpenAI-compatible endpoint (AI_API_KEY / AI_BASE_URL /
 *    AI_MODEL) or Cloudflare Workers AI binding in production. The model is
 *    grounded with the business knowledge base and instructed to never invent
 *    prices/times and to escalate to a human when unsure.
 * 2. Demo mode — deterministic, zero-key engine that answers from the database
 *    (services, prices, hours, location), offers real free slots and can
 *    create a pending booking. This keeps the public demo fully functional.
 */

export interface AiReply {
	reply: string;
	slots?: { date: string; startMin: number; label: string; serviceId: string; staffId: string }[];
	bookingCode?: string;
	escalated?: boolean;
	mode: 'provider' | 'demo';
}

async function knowledgeBase(db: Db, business: s.Business) {
	const services = await db
		.select()
		.from(s.services)
		.where(and(eq(s.services.businessId, business.id), eq(s.services.active, true)));
	const staff = await db
		.select()
		.from(s.staff)
		.where(and(eq(s.staff.businessId, business.id), eq(s.staff.active, true)));
	const hours = await db
		.select()
		.from(s.workingHours)
		.where(eq(s.workingHours.businessId, business.id))
		.orderBy(asc(s.workingHours.dayOfWeek));
	return { services, staff, hours };
}

const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function hoursText(hours: s.WorkingHoursRow[]) {
	const biz = hours.filter((h) => !h.staffId);
	return biz
		.map((h) =>
			h.isOpen
				? `${DAY_NAMES[h.dayOfWeek]}: ${minutesLabel(h.startMin)} – ${minutesLabel(h.endMin)}`
				: `${DAY_NAMES[h.dayOfWeek]}: مغلق`
		)
		.join('\n');
}

export async function aiReply(
	db: Db,
	business: s.Business,
	message: string,
	env: MawidEnv = getEnv(),
	conversationId?: string
): Promise<AiReply> {
	const kb = await knowledgeBase(db, business);
	const apiKey = env.AI_API_KEY;
	if (apiKey) {
		try {
			return await providerReply(business, kb, message, apiKey, env);
		} catch {
			// fall through to deterministic demo mode
		}
	}
	return demoReply(db, business, kb, message, conversationId);
}

async function providerReply(
	business: s.Business,
	kb: Awaited<ReturnType<typeof knowledgeBase>>,
	message: string,
	apiKey: string,
	env: MawidEnv = getEnv()
): Promise<AiReply> {
	const base = env.AI_BASE_URL ?? 'https://api.openai.com/v1';
	const model = env.AI_MODEL ?? 'gpt-4o-mini';
	const system = [
		`أنت موظف استقبال ذكي لنشاط "${business.name}" (${business.city}).`,
		'أجب فقط من البيانات التالية. لا تخترع أسعارًا أو مواعيد. إذا لم تعرف، اعتذر وحوّل لإنسان.',
		`الخدمات: ${kb.services.map((x) => `${x.name} (${x.durationMin} دقيقة، ${x.price} ${business.currency})`).join('، ')}`,
		`الفريق: ${kb.staff.map((x) => `${x.name} — ${x.title}`).join('، ')}`,
		`العنوان: ${business.address}، ${business.city}. الهاتف: ${business.phone}`,
		`ساعات العمل:\n${hoursText(kb.hours)}`,
		'كن مختصرًا وودودًا، وادعُ العميل للحجز من صفحة الحجز عند الحاجة.'
	].join('\n');
	const res = await fetch(`${base.replace(/\/$/, '')}/chat/completions`, {
		method: 'POST',
		headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
		body: JSON.stringify({
			model,
			messages: [
				{ role: 'system', content: system },
				{ role: 'user', content: message }
			],
			temperature: 0.3,
			max_tokens: 400
		}),
		// Bounded wait: a hung provider must not hang the chat request;
		// aiReply falls back to the deterministic engine on timeout.
		signal: AbortSignal.timeout(10_000)
	});
	if (!res.ok) throw new Error(`AI provider ${res.status}`);
	const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
	const reply = data.choices?.[0]?.message?.content?.trim();
	if (!reply) throw new Error('empty AI reply');
	return { reply, mode: 'provider' };
}

async function demoReply(
	db: Db,
	business: s.Business,
	kb: Awaited<ReturnType<typeof knowledgeBase>>,
	message: string,
	conversationId?: string
): Promise<AiReply> {
	const text = message.toLowerCase();
	const has = (...words: string[]) => words.some((w) => text.includes(w));

	// Booking intent with a phone number → try to create a pending booking.
	const phone = message.match(/(\+?\d[\d\s-]{8,}\d)/)?.[1]?.replace(/[\s-]/g, '');
	if (phone && has('احجز', 'حجز', 'book', 'موعد')) {
		const service =
			kb.services.find(
				(x) =>
					text.includes(x.name.toLowerCase()) || (x.nameEn && text.includes(x.nameEn.toLowerCase()))
			) ?? kb.services[0];
		const staffMember = kb.staff[0];
		if (service && staffMember) {
			// Idempotency per conversation+phone+service: repeating the same
			// chat request replays the original booking instead of booking
			// the next free slot. After a cancellation, a fresh attempt key
			// is derived from the cancelled booking id.
			let idempotencyKey = `ai:${conversationId ?? 'anon'}:${normalizePhone(phone ?? '')}:${service.id}`;
			const prior = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
			if (prior && prior.status !== 'cancelled') {
				return {
					reply: `حجزك موجود بالفعل لخدمة «${service.name}». كود الحجز: ${prior.referenceCode}.`,
					bookingCode: prior.referenceCode,
					mode: 'demo'
				};
			}
			if (prior) idempotencyKey = `${idempotencyKey}:${prior.id}`;
			const today = localDateStr(new Date(), business.timezone);
			const startOffset = has('بكرة', 'غدًا', 'غدا', 'tomorrow') ? 1 : 0;
			for (const date of [0, 1, 2].map((n) => addDays(today, startOffset + n))) {
				const slots = await availability(db, business, service.id, staffMember.id, date);
				const free = slots.find((sl) => sl.available);
				if (free) {
					const nameMatch = message.match(/اسمي\s+([\u0600-\u06FFa-zA-Z ]{2,30})/);
					const result = await createBooking(db, {
						business,
						serviceId: service.id,
						staffId: staffMember.id,
						date,
						startMin: free.startMin,
						clientName:
							nameMatch?.[1]?.trim().split(/\s+(?:ورقمي|رقمي|و رقمي)/)[0] ||
							'عميل من المساعد الذكي',
						clientPhone: phone,
						source: 'ai',
						status: 'pending',
						idempotencyKey
					});
					if (!result.ok && result.error === 'idempotency_conflict') {
						const twin = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
						if (twin)
							return {
								reply: `حجزك موجود بالفعل لخدمة «${service.name}». كود الحجز: ${twin.referenceCode}.`,
								bookingCode: twin.referenceCode,
								mode: 'demo'
							};
					}
					if (result.ok) {
						return {
							reply: `تم إنشاء حجز مبدئي لخدمة «${service.name}» يوم ${date} الساعة ${free.label} مع ${staffMember.name}. كود الحجز: ${result.appointment.referenceCode}. سيصلك تأكيد قريبًا على واتساب.`,
							bookingCode: result.appointment.referenceCode,
							mode: 'demo'
						};
					}
				}
			}
		}
		return {
			reply: 'عذرًا، لا توجد مواعيد متاحة قريبًا لهذه الخدمة. جرّب يومًا آخر من صفحة الحجز.',
			mode: 'demo'
		};
	}

	if (has('سعر', 'أسعار', 'بكام', 'price', 'cost', 'خدمات', 'services')) {
		const list = kb.services
			.map((x) => `• ${x.name}: ${money(x.price, business.currency)} (${x.durationMin} دقيقة)`)
			.join('\n');
		return { reply: `خدماتنا وأسعارها:\n${list}\nتحب أحجز لك موعد؟`, mode: 'demo' };
	}

	if (has('مواعيد العمل', 'ساعات', 'بتفتحوا', 'امتى', 'hours', 'open')) {
		return { reply: `ساعات العمل:\n${hoursText(kb.hours)}`, mode: 'demo' };
	}

	if (has('عنوان', 'مكان', 'فين', 'location', 'address', 'where')) {
		return {
			reply: `عنواننا: ${business.address}، ${business.city}. للتواصل: ${business.phone}${business.whatsapp ? ` / واتساب ${business.whatsapp}` : ''}`,
			mode: 'demo'
		};
	}

	if (has('متاح', 'فاضي', 'موعد', 'احجز', 'حجز', 'book', 'available', 'slot')) {
		const service = kb.services[0];
		const staffMember = kb.staff[0];
		if (service && staffMember) {
			// Idempotency per conversation+phone+service: repeating the same
			// chat request replays the original booking instead of booking
			// the next free slot. After a cancellation, a fresh attempt key
			// is derived from the cancelled booking id.
			let idempotencyKey = `ai:${conversationId ?? 'anon'}:${normalizePhone(phone ?? '')}:${service.id}`;
			const prior = await findBookingByIdempotencyKey(db, business.id, idempotencyKey);
			if (prior && prior.status !== 'cancelled') {
				return {
					reply: `حجزك موجود بالفعل لخدمة «${service.name}». كود الحجز: ${prior.referenceCode}.`,
					bookingCode: prior.referenceCode,
					mode: 'demo'
				};
			}
			if (prior) idempotencyKey = `${idempotencyKey}:${prior.id}`;
			const today = localDateStr(new Date(), business.timezone);
			const date = has('بكرة', 'غدًا', 'غدا', 'tomorrow') ? addDays(today, 1) : today;
			const slots = (await availability(db, business, service.id, staffMember.id, date))
				.filter((sl) => sl.available)
				.slice(0, 6);
			if (slots.length) {
				return {
					reply: `أقرب مواعيد متاحة لخدمة «${service.name}» (${date}): اختر وقتًا وسأكمل الحجز معك، أو احجز مباشرة من الصفحة.`,
					slots: slots.map((sl) => ({
						date,
						startMin: sl.startMin,
						label: sl.label,
						serviceId: service.id,
						staffId: staffMember.id
					})),
					mode: 'demo'
				};
			}
			return { reply: 'لا توجد مواعيد متاحة في هذا اليوم. جرّب الغد من صفحة الحجز.', mode: 'demo' };
		}
	}

	if (has('إنسان', 'موظف', 'human', 'agent', 'شكوى')) {
		return {
			reply:
				'تمام، حوّلت محادثتك لفريق الاستقبال وسيتواصل معك إنسان قريبًا. يمكنك أيضًا الاتصال بنا على ' +
				business.phone,
			escalated: true,
			mode: 'demo'
		};
	}

	if (has('سلام', 'اهلا', 'أهلا', 'مرحبا', 'hello', 'hi')) {
		return {
			reply: `أهلًا بك في ${business.name} 👋 أنا المساعد الذكي. اسألني عن الأسعار أو ساعات العمل أو المواعيد المتاحة، أو قل «احجز» وسأساعدك.`,
			mode: 'demo'
		};
	}

	return {
		reply: `أقدر أساعدك في: أسعار الخدمات، ساعات العمل، العنوان، والمواعيد المتاحة والحجز. جرّب تسأل: «بكام الكشف؟» أو «إيه المواعيد المتاحة بكرة؟» — وإذا احتجت إنسانًا اكتب «موظف».`,
		mode: 'demo'
	};
}
