/**
 * Onboarding service: create workspace + defaults atomically. Throws on
 * slug clash; returns null when the user already has a workspace (the
 * membership guard lives inside the INSERT, so two simultaneous
 * onboarding submits create exactly one workspace).
 */
import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db';
import { insertSelect } from '../db/batch';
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
	const businessId = crypto.randomUUID();
	const nowMs = Date.now();
	// insertSelect SELECTs list every column in schema order (see db/batch).
	const dependent = (table: Parameters<typeof insertSelect>[1], select: ReturnType<typeof sql>) =>
		insertSelect(db, table, select);
	const statements: unknown[] = [
		insertSelect(
			db,
			s.businesses,
			sql`
				SELECT ${businessId}, ${user.id}, ${input.name}, ${input.nameEn}, ${input.slug},
					${input.type}, '', ${input.phone}, ${input.phone}, ${user.email}, ${input.city}, '',
					'#0d9488', 'Africa/Cairo', 'EGP', 'ar', 30, ${nowMs}, 1, 1
				WHERE NOT EXISTS (SELECT 1 FROM members WHERE user_id = ${user.id})
			`
		).returning({ id: s.businesses.id }),
		dependent(
			s.members,
			sql`
				SELECT ${crypto.randomUUID()}, businesses.id, ${user.id}, 'owner', ${nowMs}
				FROM businesses WHERE businesses.id = ${businessId}
			`
		)
	];
	// Default working hours: Sat–Thu 10:00–22:00, Friday closed.
	for (let day = 0; day < 7; day++) {
		statements.push(
			dependent(
				s.workingHours,
				sql`
					SELECT ${crypto.randomUUID()}, businesses.id, NULL, ${day}, ${10 * 60}, ${22 * 60},
						${day !== 5 ? 1 : 0}
					FROM businesses WHERE businesses.id = ${businessId}
				`
			)
		);
	}
	for (const svc of starters) {
		statements.push(
			dependent(
				s.services,
				sql`
					SELECT ${crypto.randomUUID()}, businesses.id, ${svc.name}, ${svc.nameEn},
						${svc.description}, ${svc.durationMin}, ${svc.price}, ${svc.color}, 1, ${nowMs}, 1
					FROM businesses WHERE businesses.id = ${businessId}
				`
			)
		);
	}
	// The owner is bookable staff from day one.
	statements.push(
		dependent(
			s.staff,
			sql`
				SELECT ${crypto.randomUUID()}, businesses.id, ${user.name}, ${ownerTitle}, '', '#0d9488', 1, ${nowMs}, 1
				FROM businesses WHERE businesses.id = ${businessId}
			`
		)
	);
	const results = (await db.batch(statements as never)) as unknown[];
	if (!(results[0] as { id: string }[]).length) return null;
	const [business] = await db
		.select()
		.from(s.businesses)
		.where(eq(s.businesses.id, businessId))
		.limit(1);
	return business ?? null;
}
