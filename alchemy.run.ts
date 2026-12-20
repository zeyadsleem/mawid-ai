import * as Alchemy from 'alchemy';
import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Effect from 'effect/Effect';
import * as Config from 'effect/Config';

/**
 * Mawid infrastructure as code (Alchemy v2, exact-pinned beta — see README).
 *
 * Provisions on Cloudflare's free tier:
 * - a D1 database with Drizzle migrations applied on deploy
 * - the SvelteKit app as a Worker (static assets + SSR) with bindings:
 *   DB (D1), BETTER_AUTH_SECRET / AI_API_KEY (secrets), BETTER_AUTH_URL (plain)
 *
 * Usage:
 *   pnpm alchemy profile          # connect your Cloudflare account (once)
 *   pnpm alchemy deploy --stage prod
 *   pnpm alchemy destroy --stage prod
 */
// No `migrations` here: Alchemy beta rejects drizzle-kit's pre-v1 layout,
// and the app bootstrap (src/lib/server/bootstrap.ts) applies migrations and
// seeds the demo clinic on first request against a fresh D1.
export const Database = Cloudflare.D1.Database('Database', {});

export const Site = Cloudflare.Website.SvelteKit('Site', {
	name: 'mawid',
	env: {
		DB: Database,
		BETTER_AUTH_SECRET: Config.Redacted('BETTER_AUTH_SECRET'),
		BETTER_AUTH_URL: Config.String('BETTER_AUTH_URL'),
		AI_API_KEY: Config.Redacted('AI_API_KEY').pipe(Config.withDefault('')),
		AI_BASE_URL: Config.String('AI_BASE_URL').pipe(Config.withDefault('https://api.openai.com/v1')),
		AI_MODEL: Config.String('AI_MODEL').pipe(Config.withDefault('gpt-4o-mini')),
		// 'true' seeds the public demo clinic on first request (portfolio demo).
		// Set SEED_DEMO=false for a real production workspace.
		SEED_DEMO: Config.String('SEED_DEMO').pipe(Config.withDefault('true'))
	}
});

export default Alchemy.Stack(
	'Mawid',
	// Local state: Cloudflare.state() needs a Secrets Store permission on the
	// deploy token; local state keeps deploys working with a Workers+D1 token.
	{ providers: Cloudflare.providers(), state: Alchemy.localState() },
	Effect.gen(function* () {
		const site = yield* Site;
		const database = yield* Database;
		return { url: site.url, databaseId: database.databaseId };
	})
);
