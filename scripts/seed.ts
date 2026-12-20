/**
 * Seed the demo workspace. Creates the demo user through Better Auth itself
 * (so the password hash is always valid), then inserts realistic clinic data.
 * Usage: pnpm db:migrate:local && pnpm db:seed
 */
import { eq } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { getDb, schema } from '../src/lib/server/db';
import { user } from '../src/lib/server/db/schema';
import { seedDemo, DEMO_EMAIL, DEMO_PASSWORD } from '../src/lib/server/seed';

const db = getDb(null);
let [demoUser] = await db.select().from(user).where(eq(user.email, DEMO_EMAIL)).limit(1);
if (!demoUser) {
	const auth = betterAuth({
		secret:
			process.env.BETTER_AUTH_SECRET ?? 'mawid-local-dev-secret-change-me-in-production-0123456789',
		baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:5173',
		database: drizzleAdapter(db, { provider: 'sqlite', schema, transaction: false }),
		emailAndPassword: { enabled: true }
	});
	await auth.api.signUpEmail({
		body: { name: 'زياد — حساب تجريبي', email: DEMO_EMAIL, password: DEMO_PASSWORD }
	});
	[demoUser] = await db.select().from(user).where(eq(user.email, DEMO_EMAIL)).limit(1);
}
if (!demoUser) throw new Error('Failed to create demo user');

const business = await seedDemo(db, demoUser.id, process.argv.includes('--reset'));
console.log(`Seeded "${business.name}" → /book/${business.slug}`);
console.log(`Demo login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
