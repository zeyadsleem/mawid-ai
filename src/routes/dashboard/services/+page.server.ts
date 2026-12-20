import { fail, redirect } from '@sveltejs/kit';
import { and, asc, eq, isNull } from 'drizzle-orm';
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

const ok = (message: string) => ({ success: true, error: null as string | null, message });
const bad = (error: string) => fail(400, { success: false, error, message: null as string | null });

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business } = await requireBusiness(locals, platform);
	const [serviceRows, staffRows, hourRows] = await Promise.all([
		db
			.select()
			.from(s.services)
			.where(eq(s.services.businessId, business.id))
			.orderBy(asc(s.services.createdAt)),
		db
			.select()
			.from(s.staff)
			.where(eq(s.staff.businessId, business.id))
			.orderBy(asc(s.staff.createdAt)),
		db
			.select()
			.from(s.workingHours)
			.where(and(eq(s.workingHours.businessId, business.id), isNull(s.workingHours.staffId)))
	]);
	const byDay = new Map(hourRows.map((h) => [h.dayOfWeek, h]));
	return {
		services: serviceRows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
		staff: staffRows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
		// Always hand the editor a full 7-day grid (0=Sunday … 6=Saturday).
		hours: Array.from({ length: 7 }, (_, dayOfWeek) => {
			const row = byDay.get(dayOfWeek);
			return {
				dayOfWeek,
				isOpen: row?.isOpen ?? dayOfWeek !== 5,
				startMin: row?.startMin ?? 9 * 60,
				endMin: row?.endMin ?? 17 * 60
			};
		})
	};
};

const serviceSchema = z.object({
	name: z.string().trim().min(2, 'اسم الخدمة قصير جدًا').max(80),
	nameEn: z.string().trim().max(80).default(''),
	description: z.string().trim().max(500).default(''),
	durationMin: z.coerce.number().int().min(5, 'المدة لا تقل عن 5 دقائق').max(480),
	price: z.coerce.number().min(0, 'السعر لا يكون سالبًا').max(1_000_000),
	color: z
		.string()
		.regex(/^#[0-9a-fA-F]{6}$/, 'لون غير صالح')
		.default('#0d9488')
});

const staffSchema = z.object({
	name: z.string().trim().min(2, 'اسم العضو قصير جدًا').max(80),
	title: z.string().trim().max(80).default(''),
	bio: z.string().trim().max(500).default(''),
	color: z
		.string()
		.regex(/^#[0-9a-fA-F]{6}$/, 'لون غير صالح')
		.default('#0f766e')
});

function formObject(formData: FormData) {
	return Object.fromEntries(formData.entries());
}

export const actions: Actions = {
	createService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = serviceSchema.safeParse(formObject(await request.formData()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const [row] = await db
			.insert(s.services)
			.values({ businessId: business.id, ...parsed.data })
			.returning();
		await audit(db, business.id, user.email, 'service.created', 'service', row.id, row.name);
		return ok('تمت إضافة الخدمة');
	},

	updateService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const data = formObject(await request.formData());
		const id = String(data.id ?? '');
		const parsed = serviceSchema.safeParse(data);
		if (!id || !parsed.success)
			return bad(
				parsed.success ? 'خدمة غير محددة' : (parsed.error.issues[0]?.message ?? 'بيانات غير صالحة')
			);
		const updated = await db
			.update(s.services)
			.set(parsed.data)
			.where(and(eq(s.services.id, id), eq(s.services.businessId, business.id)))
			.returning();
		if (!updated.length) return bad('الخدمة غير موجودة');
		await audit(db, business.id, user.email, 'service.updated', 'service', id, parsed.data.name);
		return ok('تم حفظ تعديلات الخدمة');
	},

	toggleService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const [row] = await db
			.select()
			.from(s.services)
			.where(and(eq(s.services.id, id), eq(s.services.businessId, business.id)))
			.limit(1);
		if (!row) return bad('الخدمة غير موجودة');
		await db.update(s.services).set({ active: !row.active }).where(eq(s.services.id, id));
		await audit(
			db,
			business.id,
			user.email,
			row.active ? 'service.deactivated' : 'service.activated',
			'service',
			id,
			row.name
		);
		return ok(row.active ? 'تم إيقاف الخدمة' : 'تم تفعيل الخدمة');
	},

	deleteService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await db
			.delete(s.services)
			.where(and(eq(s.services.id, id), eq(s.services.businessId, business.id)))
			.returning();
		if (!deleted.length) return bad('الخدمة غير موجودة');
		await audit(db, business.id, user.email, 'service.deleted', 'service', id, deleted[0].name);
		return ok('تم حذف الخدمة');
	},

	createStaff: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const parsed = staffSchema.safeParse(formObject(await request.formData()));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const [row] = await db
			.insert(s.staff)
			.values({ businessId: business.id, ...parsed.data })
			.returning();
		await audit(db, business.id, user.email, 'staff.created', 'staff', row.id, row.name);
		return ok('تمت إضافة عضو الفريق');
	},

	toggleStaff: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const [row] = await db
			.select()
			.from(s.staff)
			.where(and(eq(s.staff.id, id), eq(s.staff.businessId, business.id)))
			.limit(1);
		if (!row) return bad('عضو الفريق غير موجود');
		await db.update(s.staff).set({ active: !row.active }).where(eq(s.staff.id, id));
		await audit(
			db,
			business.id,
			user.email,
			row.active ? 'staff.deactivated' : 'staff.activated',
			'staff',
			id,
			row.name
		);
		return ok(row.active ? 'تم إيقاف العضو' : 'تم تفعيل العضو');
	},

	deleteStaff: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const id = String((await request.formData()).get('id') ?? '');
		const deleted = await db
			.delete(s.staff)
			.where(and(eq(s.staff.id, id), eq(s.staff.businessId, business.id)))
			.returning();
		if (!deleted.length) return bad('عضو الفريق غير موجود');
		await audit(db, business.id, user.email, 'staff.deleted', 'staff', id, deleted[0].name);
		return ok('تم حذف عضو الفريق');
	},

	saveHours: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const toMin = (v: FormDataEntryValue | null) => {
			const m = /^(\d{1,2}):(\d{2})$/.exec(String(v ?? ''));
			return m ? Number(m[1]) * 60 + Number(m[2]) : null;
		};
		const rows: { dayOfWeek: number; startMin: number; endMin: number; isOpen: boolean }[] = [];
		for (let day = 0; day < 7; day++) {
			const isOpen = formData.get(`open_${day}`) === 'on';
			const startMin = toMin(formData.get(`start_${day}`));
			const endMin = toMin(formData.get(`end_${day}`));
			if (startMin === null || endMin === null || startMin < 0 || endMin > 24 * 60) {
				return bad('أوقات العمل غير صالحة');
			}
			if (isOpen && endMin <= startMin) return bad('وقت الإغلاق يجب أن يكون بعد وقت الفتح');
			rows.push({ dayOfWeek: day, startMin, endMin, isOpen });
		}
		await db
			.delete(s.workingHours)
			.where(and(eq(s.workingHours.businessId, business.id), isNull(s.workingHours.staffId)));
		await db
			.insert(s.workingHours)
			.values(rows.map((r) => ({ businessId: business.id, staffId: null, ...r })));
		await audit(
			db,
			business.id,
			user.email,
			'hours.updated',
			'working_hours',
			business.id,
			`${rows.filter((r) => r.isOpen).length} أيام مفتوحة`
		);
		return ok('تم حفظ ساعات العمل');
	}
};
