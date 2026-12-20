import { fail, redirect } from '@sveltejs/kit';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '#lib/server/db/index.ts';
import * as s from '#lib/server/db/schema.ts';
import { audit, getBusinessForUser } from '#lib/server/domain.ts';
import type { Actions, PageServerLoad } from './$types';

async function requireBusiness(locals: App.Locals, platform: App.Platform | undefined) {
	if (!locals.user) redirect(303, '/login');
	const db = getDb(platform);
	const membership = await getBusinessForUser(db, locals.user.id);
	if (!membership) redirect(303, '/onboarding');
	return { db, business: membership.business, role: membership.role, user: locals.user };
}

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
	const [memberRows, keyRows, auditRows] = await Promise.all([
		db
			.select({ member: s.members, user: s.user })
			.from(s.members)
			.innerJoin(s.user, eq(s.members.userId, s.user.id))
			.where(eq(s.members.businessId, business.id))
			.orderBy(asc(s.members.createdAt)),
		db
			.select()
			.from(s.apiKeys)
			.where(eq(s.apiKeys.businessId, business.id))
			.orderBy(desc(s.apiKeys.createdAt)),
		db
			.select()
			.from(s.auditLog)
			.where(eq(s.auditLog.businessId, business.id))
			.orderBy(desc(s.auditLog.createdAt))
			.limit(15)
	]);
	return {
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

async function sha256Hex(input: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomKey(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	const b64 = btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
	return `mwd_live_${b64}`;
}

export const actions: Actions = {
	updateProfile: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = profileSchema.safeParse(
			Object.fromEntries((await request.formData()).entries())
		);
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		await db.update(s.businesses).set(parsed.data).where(eq(s.businesses.id, business.id));
		await audit(
			db,
			business.id,
			user.email,
			'business.updated',
			'business',
			business.id,
			parsed.data.name
		);
		return ok('تم حفظ بيانات المنشأة');
	},

	createKey: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = z
			.object({ name: z.string().trim().min(2, 'اسم المفتاح قصير جدًا').max(60) })
			.safeParse(Object.fromEntries((await request.formData()).entries()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const plaintext = randomKey();
		const [row] = await db
			.insert(s.apiKeys)
			.values({
				businessId: business.id,
				name: parsed.data.name,
				keyHash: await sha256Hex(plaintext),
				prefix: plaintext.slice(0, 16)
			})
			.returning();
		await audit(db, business.id, user.email, 'api_key.created', 'api_key', row.id, row.name);
		// Plaintext is returned exactly once; only its SHA-256 hash is stored.
		return ok('تم إنشاء مفتاح API — انسخه الآن، لن يظهر مرة أخرى', plaintext);
	},

	deleteKey: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await db
			.delete(s.apiKeys)
			.where(and(eq(s.apiKeys.id, id), eq(s.apiKeys.businessId, business.id)))
			.returning();
		if (!deleted.length) return bad('المفتاح غير موجود');
		await audit(db, business.id, user.email, 'api_key.deleted', 'api_key', id, deleted[0].name);
		return ok('تم حذف مفتاح API');
	}
};
