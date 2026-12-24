import { eq } from 'drizzle-orm';
import type { Db } from './db';
import * as s from './db/schema';
import { addDays, localDateStr, zonedToUtc } from '../shared/slots';
import { referenceCode } from '../utils';
import { normalizePhone } from '../domain/booking';

export const DEMO_EMAIL = 'demo@mawid.app';
export const DEMO_PASSWORD = 'demo1234';
export const DEMO_SLUG = 'noor-clinic';

/** Deterministic PRNG so the demo looks the same on every reset. */
function rng(seed: number) {
	return () => {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		return seed / 2147483648;
	};
}

export async function seedDemo(db: Db, ownerId: string, reset = false) {
	const existing = await db
		.select()
		.from(s.businesses)
		.where(eq(s.businesses.slug, DEMO_SLUG))
		.limit(1);
	if (existing[0] && !reset) return existing[0];
	if (existing[0] && reset) {
		await db.delete(s.businesses).where(eq(s.businesses.id, existing[0].id));
	}

	const [business] = await db
		.insert(s.businesses)
		.values({
			ownerId,
			name: 'عيادات نور لطب الأسنان',
			nameEn: 'Noor Dental Clinics',
			slug: DEMO_SLUG,
			type: 'clinic',
			description:
				'عيادة أسنان حديثة في مدينة نصر: زراعة، تقويم، تجميل وتبييض بأحدث الأجهزة وفريق متخصص. احجز موعدك أونلاين في أقل من دقيقة.',
			phone: '01001234567',
			whatsapp: '01001234567',
			email: 'hello@noor-clinic.example',
			city: 'القاهرة — مدينة نصر',
			address: '12 شارع مصطفى النحاس، الدور الثالث',
			brandColor: '#0d9488',
			timezone: 'Africa/Cairo',
			currency: 'EGP',
			slotStepMin: 30
		})
		.returning();

	await db.insert(s.members).values({ businessId: business.id, userId: ownerId, role: 'owner' });

	const serviceRows = await db
		.insert(s.services)
		.values([
			{
				businessId: business.id,
				name: 'كشف وتشخيص',
				nameEn: 'Checkup & diagnosis',
				description: 'فحص شامل وأشعة بانوراما وخطة علاج',
				durationMin: 30,
				price: 400,
				color: '#0d9488'
			},
			{
				businessId: business.id,
				name: 'تنظيف وتلميع',
				nameEn: 'Cleaning & polish',
				description: 'إزالة جير وتلميع بالهواء المضغوط',
				durationMin: 45,
				price: 650,
				color: '#0284c7'
			},
			{
				businessId: business.id,
				name: 'تبييض بالليزر',
				nameEn: 'Laser whitening',
				description: 'تبييض آمن في جلسة واحدة',
				durationMin: 60,
				price: 2500,
				color: '#d97706'
			},
			{
				businessId: business.id,
				name: 'زراعة أسنان — استشارة',
				nameEn: 'Implant consult',
				description: 'تقييم زراعة وأشعة ثلاثية الأبعاد',
				durationMin: 45,
				price: 800,
				color: '#7c3aed'
			},
			{
				businessId: business.id,
				name: 'تقويم — متابعة',
				nameEn: 'Orthodontics follow-up',
				description: 'شد ومتابعة التقويم الشهري',
				durationMin: 30,
				price: 500,
				color: '#db2777'
			}
		])
		.returning();

	const staffRows = await db
		.insert(s.staff)
		.values([
			{
				businessId: business.id,
				name: 'د. سارة النجار',
				title: 'استشاري طب وتجميل الأسنان',
				bio: 'خبرة 12 سنة في التجميل والزراعة',
				color: '#0d9488'
			},
			{
				businessId: business.id,
				name: 'د. عمر الشريف',
				title: 'أخصائي تقويم',
				bio: 'ماجستير تقويم الأسنان — جامعة القاهرة',
				color: '#0284c7'
			},
			{
				businessId: business.id,
				name: 'د. مريم عادل',
				title: 'أخصائي علاج جذور',
				bio: 'علاج جذور بالميكروسكوب في جلسة واحدة',
				color: '#db2777'
			}
		])
		.returning();

	// Sat–Thu 10:00–22:00, Friday closed (Egyptian weekend pattern).
	await db.insert(s.workingHours).values(
		[0, 1, 2, 3, 4, 5, 6].map((day) => ({
			businessId: business.id,
			dayOfWeek: day,
			startMin: 10 * 60,
			endMin: 22 * 60,
			isOpen: day !== 5
		}))
	);

	const clientNames = [
		['أحمد محمود', '01011112222', ['VIP']],
		['فاطمة الزهراء علي', '01112223333', ['تقويم']],
		['محمد سامي', '01223334444', []],
		['نورهان خالد', '01099887766', ['جديد']],
		['يوسف إبراهيم', '01555556666', ['زراعة']],
		['هبة مصطفى', '01066778899', []],
		['كريم وليد', '01144332211', ['VIP', 'تبييض']],
		['دينا أشرف', '01277665544', []],
		['طارق حسان', '01033445566', []],
		['ريم سامح', '01599887766', ['تقويم']],
		['عمر فاروق', '01155667788', []],
		['سلمى ناصر', '01022334455', ['جديد']]
	] as const;
	// D1 caps bound variables per statement (~100): 12 clients x 9 params
	// (incl. phone_normalized) exceeds it, so insert in small chunks.
	const clientValues = clientNames.map(([name, phone, tags], i) => ({
		businessId: business.id,
		name,
		phone,
		phoneNormalized: normalizePhone(phone),
		email: `client${i + 1}@example.com`,
		tags: JSON.stringify(tags),
		notes: i % 4 === 0 ? 'يفضّل المواعيد المسائية بعد العمل.' : ''
	}));
	const clientRows: (typeof s.clients.$inferSelect)[] = [];
	for (let i = 0; i < clientValues.length; i += 5) {
		clientRows.push(
			...(await db
				.insert(s.clients)
				.values(clientValues.slice(i, i + 5))
				.returning())
		);
	}

	const rand = rng(42);
	const today = localDateStr(new Date(), business.timezone);
	const apptValues: (typeof s.appointments.$inferInsert)[] = [];
	for (let offset = -14; offset <= 7; offset++) {
		const date = addDays(today, offset);
		const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
		if (dow === 5) continue; // Friday closed
		const perDay = offset === 0 ? 6 : 3 + Math.floor(rand() * 5);
		const used = new Set<string>();
		for (let i = 0; i < perDay; i++) {
			const service = serviceRows[Math.floor(rand() * serviceRows.length)];
			const member = staffRows[Math.floor(rand() * staffRows.length)];
			const startMin = 10 * 60 + Math.floor(rand() * 20) * 30;
			const key = `${member.id}-${startMin}`;
			if (used.has(key)) continue;
			used.add(key);
			const startsAt = zonedToUtc(date, startMin, business.timezone);
			const past = startsAt < new Date();
			const status = past
				? rand() < 0.12
					? 'no_show'
					: rand() < 0.06
						? 'cancelled'
						: 'completed'
				: rand() < 0.25
					? 'pending'
					: 'confirmed';
			apptValues.push({
				businessId: business.id,
				clientId: clientRows[Math.floor(rand() * clientRows.length)].id,
				serviceId: service.id,
				staffId: member.id,
				startsAt,
				endsAt: new Date(startsAt.getTime() + service.durationMin * 60_000),
				status,
				source: ['public', 'ai', 'dashboard'][Math.floor(rand() * 3)],
				referenceCode: referenceCode(),
				priceSnapshot: service.price
			});
		}
	}
	// D1 caps bound variables per statement (~100), so insert in small chunks.
	for (let i = 0; i < apptValues.length; i += 5) {
		await db.insert(s.appointments).values(apptValues.slice(i, i + 5));
	}

	await db.insert(s.reminderRules).values([
		{
			businessId: business.id,
			name: 'تأكيد الحجز فورًا',
			trigger: 'booking_created',
			offsetHours: 0,
			channel: 'whatsapp',
			template: 'أهلًا {name} 👋 تم استلام حجزك في {business}: {service} — {when}. كود الحجز {code}'
		},
		{
			businessId: business.id,
			name: 'تذكير قبل الموعد بيوم',
			trigger: 'before_appointment',
			offsetHours: 24,
			channel: 'whatsapp',
			template: 'تذكير: موعدك بكرة في {business} — {service} {when}. لو محتاج تأجيل رد علينا هنا.'
		},
		{
			businessId: business.id,
			name: 'تذكير قبل الموعد بساعتين',
			trigger: 'before_appointment',
			offsetHours: 2,
			channel: 'whatsapp',
			template: 'موعدك بعد ساعتين في {business} — {service}. نراك قريبًا يا {name}!'
		}
	]);

	const [conv] = await db
		.insert(s.conversations)
		.values({ businessId: business.id, clientName: 'نورهان خالد', channel: 'web', status: 'open' })
		.returning();
	await db.insert(s.messages).values([
		{ conversationId: conv.id, role: 'user', content: 'بكام تبييض الأسنان بالليزر؟' },
		{
			conversationId: conv.id,
			role: 'assistant',
			content:
				'تبييض الأسنان بالليزر عندنا بـ ٢٬٥٠٠ ج.م في جلسة واحدة (60 دقيقة). تحبي أحجز لك موعد؟'
		},
		{ conversationId: conv.id, role: 'user', content: 'إيه المواعيد المتاحة بكرة؟' },
		{
			conversationId: conv.id,
			role: 'assistant',
			content:
				'عندنا مواعيد متاحة بكرة من 10 صباحًا. اختاري الوقت المناسب من صفحة الحجز أو قولي لي الوقت اللي يناسبك.'
		}
	]);

	await db.insert(s.auditLog).values({
		businessId: business.id,
		actor: 'system',
		action: 'demo.seeded',
		entity: 'business',
		entityId: business.id,
		details: 'Demo workspace created with realistic clinic data'
	});

	return business;
}
