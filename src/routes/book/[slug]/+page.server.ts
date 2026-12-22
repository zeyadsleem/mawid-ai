import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { getBusinessBySlug } from '#lib/server/services/booking.ts';
import { publicCatalog } from '#lib/server/services/catalog.ts';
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

	const { services, staff } = await publicCatalog(db, business.id);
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
