import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { mutationErrorMessage, mutationOpts, requireBusiness } from '#lib/server/api/context.ts';
import {
	createApiKey,
	deleteApiKey,
	settingsData,
	updateProfile
} from '#lib/server/services/settings.ts';
import type { Actions, PageServerLoad } from './$types';

type ActionResult = {
	success: boolean;
	error: string | null;
	message: string | null;
	apiKey: string | null;
};
const ok = (message: string, apiKey: string | null = null): ActionResult => ({
	success: true,
	error: null,
	message,
	apiKey
});
const bad = (error: string) =>
	fail(400, { success: false, error, message: null, apiKey: null } satisfies ActionResult);

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business, role } = await requireBusiness(locals, platform);
	const { memberRows, keyRows, auditRows } = await settingsData(db, business.id);
	return {
		createKeyKey: crypto.randomUUID(),
		role,
		profile: { ...business, createdAt: business.createdAt.toISOString() },
		members: memberRows.map(({ member, user }) => ({
			id: member.id,
			role: member.role,
			name: user.name,
			email: user.email,
			joinedAt: member.createdAt.toISOString()
		})),
		apiKeys: keyRows.map((k) => ({
			id: k.id,
			name: k.name,
			prefix: k.prefix,
			deleteKey: crypto.randomUUID(),
			createdAt: k.createdAt.toISOString(),
			lastUsedAt: k.lastUsedAt?.toISOString() ?? null
		})),
		audit: auditRows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }))
	};
};

const TIMEZONES = [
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
] as const;

const profileSchema = z.object({
	name: z.string().trim().min(2, 'اسم المنشأة قصير جدًا').max(100),
	nameEn: z.string().trim().max(100).default(''),
	description: z.string().trim().max(1000).default(''),
	phone: z.string().trim().max(20).default(''),
	whatsapp: z.string().trim().max(20).default(''),
	email: z.union([z.email('بريد إلكتروني غير صالح'), z.literal('')]).default(''),
	city: z.string().trim().max(80).default(''),
	address: z.string().trim().max(200).default(''),
	brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'لون غير صالح'),
	currency: z.enum(['EGP', 'SAR', 'AED', 'KWD', 'USD']),
	timezone: z.enum(TIMEZONES),
	slotStepMin: z.coerce
		.number()
		.int()
		.refine((v) => [15, 30, 45, 60].includes(v), 'فاصل المواعيد غير صالح')
});

export const actions: Actions = {
	updateProfile: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const parsed = profileSchema.safeParse(Object.fromEntries(formData.entries()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const updated = await updateProfile(
			db,
			business.id,
			user.email,
			parsed.data,
			mutationOpts(formData)
		);
		if (!updated.ok)
			return fail(409, {
				success: false,
				error: mutationErrorMessage(updated.error, 'المنشأة غير موجودة'),
				message: null,
				apiKey: null
			} satisfies ActionResult);
		return ok('تم حفظ بيانات المنشأة');
	},

	createKey: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const parsed = z
			.object({ name: z.string().trim().min(2, 'اسم المفتاح قصير جدًا').max(60) })
			.safeParse(Object.fromEntries(formData.entries()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const created = await createApiKey(
			db,
			business.id,
			user.email,
			parsed.data.name,
			mutationOpts(formData)
		);
		if (!created.ok)
			return fail(409, {
				success: false,
				error: mutationErrorMessage(created.error, 'المفتاح غير موجود'),
				message: null,
				apiKey: null
			} satisfies ActionResult);
		// Plaintext is returned exactly once; only its SHA-256 hash is stored.
		// A replayed create cannot show it again.
		if (!created.value.plaintext)
			return ok('تم إنشاء هذا المفتاح بالفعل — إن فقدته احذفه وأنشئ مفتاحًا جديدًا');
		return ok('تم إنشاء مفتاح API — انسخه الآن، لن يظهر مرة أخرى', created.value.plaintext);
	},

	deleteKey: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		const deleted = await deleteApiKey(db, business.id, user.email, id, mutationOpts(formData));
		if (!deleted.ok) return bad(mutationErrorMessage(deleted.error, 'المفتاح غير موجود'));
		return ok('تم حذف مفتاح API');
	}
};
