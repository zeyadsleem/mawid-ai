import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { getDb, schema, type Db } from './db';
import { getEnv, type MawidEnv } from './env';

const cache = new WeakMap<object, ReturnType<typeof createAuth>>();

function createAuth(db: Db, env: MawidEnv = getEnv()) {
	// Ignore the documented placeholder so local dev works out of the box;
	// production sets BETTER_AUTH_URL to the real workers.dev/custom domain.
	const baseURL =
		env.BETTER_AUTH_URL && !env.BETTER_AUTH_URL.includes('example.workers.dev')
			? env.BETTER_AUTH_URL
			: 'http://localhost:5173';
	return betterAuth({
		appName: 'Mawid',
		baseURL,
		trustedOrigins: [baseURL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
		secret:
			env.BETTER_AUTH_SECRET ??
			'mawid-local-dev-secret-change-me-in-production-0123456789',
		database: drizzleAdapter(db, {
			provider: 'sqlite',
			schema,
			// Cloudflare D1 does not support interactive transactions.
			transaction: false
		}),
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 8,
			autoSignIn: true
		},
		session: {
			expiresIn: 60 * 60 * 24 * 30,
			updateAge: 60 * 60 * 24,
			cookieCache: { enabled: true, maxAge: 5 * 60 }
		},
		plugins: [sveltekitCookies(getRequestEvent)]
	});
}

export function getAuth(platform?: App.Platform | null) {
	const db = getDb(platform);
	const key = db as unknown as object;
	let auth = cache.get(key);
	if (!auth) {
		auth = createAuth(db, { ...getEnv(), ...platform?.env });
		cache.set(key, auth);
	}
	return auth;
}

export type Auth = ReturnType<typeof getAuth>;
