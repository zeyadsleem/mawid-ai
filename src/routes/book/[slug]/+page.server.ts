import { error } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';
import { getDb } from '#lib/server/db/index.ts';
import { getBusinessBySlug } from '#lib/server/domain.ts';
import * as schema from '#lib/server/db/schema.ts';
import type { PageServerLoad } from './$types';

/**
 * Public booking page: load the business, its active services and staff
 * straight from the DB (SSR-friendly, no extra API hop). Availability and
 * booking creation go through the public Hono API from the client.
 */
export const load: PageServerLoad = async ({ params, platform }) => {
	const db = getDb(platform);
	const business = await getBusinessBySlug(db, params.slug);
	if (!business) error(404, 'لم نجد هذه المنشأة. تأكد من رابط الحجز وحاول مرة أخرى.');

	const [services, staff] = await Promise.all([
		db
			.select()
			.from(schema.services)
			.where(and(eq(schema.services.businessId, business.id), eq(schema.services.active, true)))
			.orderBy(asc(schema.services.createdAt)),
		db
			.select()
			.from(schema.staff)
			.where(and(eq(schema.staff.businessId, business.id), eq(schema.staff.active, true)))
			.orderBy(asc(schema.staff.createdAt))
	]);

	return {
		business: {
			id: business.id,
			name: business.name,
			nameEn: business.nameEn,
			slug: business.slug,
			type: business.type,
			description: business.description,
			phone: business.phone,
			whatsapp: business.whatsapp,
			email: business.email,
			city: business.city,
			address: business.address,
			brandColor: business.brandColor,
			timezone: business.timezone,
			currency: business.currency,
			createdAt: business.createdAt.toISOString()
		},
		services: services.map((s) => ({
			id: s.id,
			name: s.name,
			nameEn: s.nameEn,
			description: s.description,
			durationMin: s.durationMin,
			price: s.price,
			color: s.color,
			createdAt: s.createdAt.toISOString()
		})),
		staff: staff.map((m) => ({
			id: m.id,
			name: m.name,
			title: m.title,
			bio: m.bio,
			color: m.color,
			createdAt: m.createdAt.toISOString()
		}))
	};
};
