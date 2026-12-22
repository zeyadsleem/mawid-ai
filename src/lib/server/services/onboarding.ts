/** Onboarding service: create workspace + defaults. Throws on slug clash. */
import type { Db } from '../db';
import * as s from '../db/schema';

export interface StarterService {
	name: string;
	nameEn: string;
	description: string;
	durationMin: number;
	price: number;
	color: string;
}

export async function createWorkspace(
	db: Db,
	user: { id: string; name: string; email: string },
	input: { name: string; nameEn: string; slug: string; type: string; city: string; phone: string },
	starters: StarterService[],
	ownerTitle: string
) {
	const [business] = await db
		.insert(s.businesses)
		.values({
			ownerId: user.id,
			name: input.name,
			nameEn: input.nameEn,
			slug: input.slug,
			type: input.type,
			phone: input.phone,
			whatsapp: input.phone,
			email: user.email,
			city: input.city
		})
		.returning();
	const businessId = business.id;
	await db.insert(s.members).values({ businessId, userId: user.id, role: 'owner' });
	// Default working hours: Sat–Thu 10:00–22:00, Friday closed.
	await db.insert(s.workingHours).values(
		[0, 1, 2, 3, 4, 5, 6].map((day) => ({
			businessId,
			dayOfWeek: day,
			startMin: 10 * 60,
			endMin: 22 * 60,
			isOpen: day !== 5
		}))
	);
	await db.insert(s.services).values(starters.map((svc) => ({ businessId, ...svc })));
	// The owner is bookable staff from day one.
	await db
		.insert(s.staff)
		.values({ businessId, name: user.name, title: ownerTitle, color: '#0d9488' });
	return business;
}
