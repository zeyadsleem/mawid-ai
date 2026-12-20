import { fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import { getDb } from '#lib/server/db/index.ts';
import { getBusinessBySlug, getBusinessForUser } from '#lib/server/domain.ts';
import * as schema from '#lib/server/db/schema.ts';
import type { Actions, PageServerLoad } from './$types';

const onboardingSchema = z.object({
	name: z.string().trim().min(2, 'اكتب اسم المنشأة (حرفان على الأقل)').max(80, 'الاسم طويل جدًا'),
	nameEn: z.string().trim().max(80, 'الاسم بالإنجليزية طويل جدًا').default(''),
	slug: z
		.string()
		.trim()
		.toLowerCase()
		.min(3, 'الرابط قصير جدًا (٣ أحرف على الأقل)')
		.max(48, 'الرابط طويل جدًا')
		.regex(
			/^[a-z0-9]+(?:-[a-z0-9]+)*$/,
			'استخدم حروفًا إنجليزية صغيرة وأرقامًا وشرطات فقط، مثال: noor-clinic'
		),
	type: z.enum(['clinic', 'salon', 'consultant', 'coach', 'other'], {
		message: 'اختر نوع المنشأة'
	}),
	city: z.string().trim().min(2, 'اكتب المدينة').max(60, 'اسم المدينة طويل جدًا'),
	phone: z
		.string()
		.trim()
		.regex(/^[+\d][\d\s-]{7,19}$/, 'اكتب رقم هاتف صحيحًا، مثال: 01001234567')
});

/** Two starter services per business type, editable later from the dashboard. */
const SAMPLE_SERVICES: Record<
	string,
	{
		name: string;
		nameEn: string;
		description: string;
		durationMin: number;
		price: number;
		color: string;
	}[]
> = {
	clinic: [
		{
			name: 'كشف وتشخيص',
			nameEn: 'Checkup',
			description: 'فحص شامل وخطة علاج',
			durationMin: 30,
			price: 400,
			color: '#0d9488'
		},
		{
			name: 'جلسة متابعة',
			nameEn: 'Follow-up',
			description: 'متابعة الحالة وتقييم التقدم',
			durationMin: 30,
			price: 300,
			color: '#0284c7'
		}
	],
	salon: [
		{
			name: 'قص وتصفيف',
			nameEn: 'Haircut & styling',
			description: 'قص احترافي وتصفيف كامل',
			durationMin: 45,
			price: 350,
			color: '#db2777'
		},
		{
			name: 'صبغة شعر',
			nameEn: 'Hair coloring',
			description: 'صبغة آمنة بألوان عصرية',
			durationMin: 90,
			price: 900,
			color: '#7c3aed'
		}
	],
	consultant: [
		{
			name: 'استشارة أولى',
			nameEn: 'Initial consultation',
			description: 'جلسة تعارف وتقييم للاحتياجات',
			durationMin: 45,
			price: 600,
			color: '#0d9488'
		},
		{
			name: 'جلسة متابعة',
			nameEn: 'Follow-up session',
			description: 'مراجعة التقدم والخطوات التالية',
			durationMin: 45,
			price: 500,
			color: '#d97706'
		}
	],
	coach: [
		{
			name: 'جلسة تدريب شخصية',
			nameEn: 'Personal training',
			description: 'تدريب فردي بخطة مخصصة',
			durationMin: 60,
			price: 400,
			color: '#059669'
		},
		{
			name: 'تقييم وخطة تغذية',
			nameEn: 'Assessment & nutrition',
			description: 'قياسات وخطة غذائية متكاملة',
			durationMin: 45,
			price: 350,
			color: '#ea580c'
		}
	],
	other: [
		{
			name: 'خدمة أساسية',
			nameEn: 'Core service',
			description: 'عدّل الاسم والسعر من لوحة التحكم',
			durationMin: 30,
			price: 300,
			color: '#0d9488'
		},
		{
			name: 'خدمة مميزة',
			nameEn: 'Premium service',
			description: 'عدّل الاسم والسعر من لوحة التحكم',
			durationMin: 60,
			price: 600,
			color: '#0284c7'
		}
	]
};

const OWNER_TITLES: Record<string, string> = {
	clinic: 'الطبيب المعالج',
	salon: 'كبير المصففين',
	consultant: 'المستشار',
	coach: 'المدرب',
	other: 'صاحب المنشأة'
};

export const load: PageServerLoad = async ({ locals, platform }) => {
	if (!locals.user) redirect(303, '/login');
	const membership = await getBusinessForUser(getDb(platform), locals.user.id);
	if (membership) redirect(303, '/dashboard');
	return { user: { name: locals.user.name, email: locals.user.email } };
};

export const actions: Actions = {
	default: async ({ request, locals, platform }) => {
		if (!locals.user) redirect(303, '/login');
		const db = getDb(platform);

		const existing = await getBusinessForUser(db, locals.user.id);
		if (existing) redirect(303, '/dashboard');

		const formData = await request.formData();
		const raw = {
			name: String(formData.get('name') ?? ''),
			nameEn: String(formData.get('nameEn') ?? ''),
			slug: String(formData.get('slug') ?? ''),
			type: String(formData.get('type') ?? 'other'),
			city: String(formData.get('city') ?? ''),
			phone: String(formData.get('phone') ?? '')
		};

		const parsed = onboardingSchema.safeParse(raw);
		if (!parsed.success) {
			const errors: Record<string, string> = {};
			for (const issue of parsed.error.issues) {
				const key = String(issue.path[0] ?? 'form');
				if (!errors[key]) errors[key] = issue.message;
			}
			return fail(400, {
				error: 'راجع الحقول المميزة بالأحمر ثم حاول مرة أخرى.',
				errors,
				values: raw
			});
		}
		const input = parsed.data;

		const slugTaken = await getBusinessBySlug(db, input.slug);
		if (slugTaken) {
			return fail(400, {
				error: 'هذا الرابط مستخدم بالفعل، جرّب رابطًا آخر.',
				errors: { slug: 'هذا الرابط محجوز لمنشأة أخرى — جرّب إضافة المدينة أو رقمًا.' } as Record<
					string,
					string
				>,
				values: raw
			});
		}

		let businessId: string;
		try {
			const [business] = await db
				.insert(schema.businesses)
				.values({
					ownerId: locals.user.id,
					name: input.name,
					nameEn: input.nameEn,
					slug: input.slug,
					type: input.type,
					phone: input.phone,
					whatsapp: input.phone,
					email: locals.user.email,
					city: input.city
				})
				.returning();
			businessId = business.id;
		} catch {
			return fail(400, {
				error: 'هذا الرابط مستخدم بالفعل، جرّب رابطًا آخر.',
				errors: { slug: 'هذا الرابط محجوز لمنشأة أخرى — جرّب إضافة المدينة أو رقمًا.' } as Record<
					string,
					string
				>,
				values: raw
			});
		}

		await db.insert(schema.members).values({ businessId, userId: locals.user.id, role: 'owner' });

		// Default working hours: Sat–Thu 10:00–22:00, Friday closed.
		await db.insert(schema.workingHours).values(
			[0, 1, 2, 3, 4, 5, 6].map((day) => ({
				businessId,
				dayOfWeek: day,
				startMin: 10 * 60,
				endMin: 22 * 60,
				isOpen: day !== 5
			}))
		);

		await db
			.insert(schema.services)
			.values(
				(SAMPLE_SERVICES[input.type] ?? SAMPLE_SERVICES.other).map((s) => ({ businessId, ...s }))
			);

		// The owner is bookable staff from day one.
		await db.insert(schema.staff).values({
			businessId,
			name: locals.user.name,
			title: OWNER_TITLES[input.type] ?? 'صاحب المنشأة',
			color: '#0d9488'
		});

		redirect(303, '/dashboard');
	}
};
