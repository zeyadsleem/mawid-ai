import { fail } from '@sveltejs/kit';
import { z } from 'zod';
import { mutationErrorMessage, mutationOpts, requireBusiness } from '#lib/server/api/context.ts';
import {
	catalogData,
	createService,
	createStaff,
	deleteService,
	deleteStaff,
	saveHours,
	setServiceActive,
	setStaffActive,
	updateService
} from '#lib/server/services/catalog.ts';
import type { Actions, PageServerLoad } from './$types';

const ok = (message: string) => ({ success: true, error: null as string | null, message });
const bad = (error: string) => fail(400, { success: false, error, message: null as string | null });
const conflict = (error: string) =>
	fail(409, { success: false, error, message: null as string | null });

function mutationError(error: string, notFound: string) {
	return error === 'not_found' ? bad(notFound) : conflict(mutationErrorMessage(error, notFound));
}

export const load: PageServerLoad = async ({ locals, platform }) => {
	const { db, business } = await requireBusiness(locals, platform);
	const { serviceRows, staffRows, hourRows, hoursVersion } = await catalogData(db, business.id);
	const byDay = new Map(hourRows.map((h) => [h.dayOfWeek, h]));
	return {
		// Fresh per-intent idempotency keys on every load: a retry of the
		// same rendered form replays, the next intent gets a new key.
		createStaffKey: crypto.randomUUID(),
		hoursKey: crypto.randomUUID(),
		hoursVersion,
		services: serviceRows.map((r) => ({
			...r,
			createdAt: r.createdAt.toISOString(),
			toggleKey: crypto.randomUUID(),
			deleteKey: crypto.randomUUID()
		})),
		staff: staffRows.map((r) => ({
			...r,
			createdAt: r.createdAt.toISOString(),
			toggleKey: crypto.randomUUID(),
			deleteKey: crypto.randomUUID()
		})),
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
		const formData = await request.formData();
		const parsed = serviceSchema.safeParse(formObject(formData));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const created = await createService(
			db,
			business.id,
			user.email,
			parsed.data,
			mutationOpts(formData)
		);
		if (!created.ok) return mutationError(created.error, 'الخدمة غير موجودة');
		return ok('تمت إضافة الخدمة');
	},

	updateService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const data = formObject(formData);
		const id = String(data.id ?? '');
		const parsed = serviceSchema.safeParse(data);
		if (!id || !parsed.success)
			return bad(
				parsed.success ? 'خدمة غير محددة' : (parsed.error.issues[0]?.message ?? 'بيانات غير صالحة')
			);
		const updated = await updateService(
			db,
			business.id,
			user.email,
			id,
			parsed.data,
			mutationOpts(formData)
		);
		if (!updated.ok) return mutationError(updated.error, 'الخدمة غير موجودة');
		return ok('تم حفظ تعديلات الخدمة');
	},

	toggleService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		// Desired state, never a flip: retries converge instead of reversing.
		const desired = String(formData.get('active') ?? '') === 'true';
		const row = await setServiceActive(
			db,
			business.id,
			user.email,
			id,
			desired,
			mutationOpts(formData)
		);
		if (!row.ok) return mutationError(row.error, 'الخدمة غير موجودة');
		return ok(row.value.active ? 'تم تفعيل الخدمة' : 'تم إيقاف الخدمة');
	},

	deleteService: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		const deleted = await deleteService(db, business.id, user.email, id, mutationOpts(formData));
		if (!deleted.ok) return mutationError(deleted.error, 'الخدمة غير موجودة');
		return ok('تم حذف الخدمة');
	},

	createStaff: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const parsed = staffSchema.safeParse(formObject(formData));
		if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? 'بيانات غير صالحة');
		const created = await createStaff(
			db,
			business.id,
			user.email,
			parsed.data,
			mutationOpts(formData)
		);
		if (!created.ok) return mutationError(created.error, 'عضو الفريق غير موجود');
		return ok('تمت إضافة عضو الفريق');
	},

	toggleStaff: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		const desired = String(formData.get('active') ?? '') === 'true';
		const row = await setStaffActive(
			db,
			business.id,
			user.email,
			id,
			desired,
			mutationOpts(formData)
		);
		if (!row.ok) return mutationError(row.error, 'عضو الفريق غير موجود');
		return ok(row.value.active ? 'تم تفعيل العضو' : 'تم إيقاف العضو');
	},

	deleteStaff: async ({ request, locals, platform }) => {
		const { db, business, user } = await requireBusiness(locals, platform);
		const formData = await request.formData();
		const id = String(formData.get('id') ?? '');
		const deleted = await deleteStaff(db, business.id, user.email, id, mutationOpts(formData));
		if (!deleted.ok) return mutationError(deleted.error, 'عضو الفريق غير موجود');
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
		const saved = await saveHours(db, business.id, user.email, rows, mutationOpts(formData));
		if (!saved.ok) return mutationError(saved.error, 'المنشأة غير موجودة');
		return ok('تم حفظ ساعات العمل');
	}
};
