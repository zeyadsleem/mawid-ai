import { bindings, defineConfig } from 'cf/config';

/**
 * Cloudflare Worker configuration (adapter-cloudflare 10 / `cf` CLI).
 *
 * This declares the same resources Alchemy provisions in alchemy.run.ts, so
 * both deploy paths work:
 *   - `pnpm deploy`        → Alchemy (infrastructure as code, recommended)
 *   - `pnpm build && cf deploy` → manual adapter-cloudflare path
 *
 * Secrets are declared only — set real values with `cf secret put` /
 * Alchemy profile env, never commit them.
 */
export default defineConfig({
	worker: {
		name: 'mawid-ai',
		compatibilityDate: '2026-12-01',
		compatibilityFlags: ['nodejs_compat'],
		env: {
			DB: bindings.d1({ name: 'mawid-db' }),
			BETTER_AUTH_SECRET: bindings.secret(),
			BETTER_AUTH_URL: bindings.text('https://mawid-ai.example.workers.dev'),
			AI_API_KEY: bindings.secret(),
			AI_BASE_URL: bindings.text('https://api.openai.com/v1'),
			AI_MODEL: bindings.text('gpt-4o-mini'),
			SEED_DEMO: bindings.text('true')
		}
	}
});
