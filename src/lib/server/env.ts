/**
 * Runtime environment access.
 *
 * SvelteKit 3 + adapter-cloudflare 10 no longer populate `event.platform`;
 * bindings come from the `cloudflare:workers` module. hooks.server.ts imports
 * that module (the adapter stubs it in `vite dev`, workerd provides it in
 * production) and registers the bindings here, so the rest of the server code
 * — and plain Node scripts/tests, which never load hooks — can read env
 * without statically importing a Workers-only module.
 */
export interface MawidEnv {
	DB?: D1Database;
	AI?: Ai;
	BETTER_AUTH_SECRET?: string;
	BETTER_AUTH_URL?: string;
	AI_API_KEY?: string;
	AI_BASE_URL?: string;
	AI_MODEL?: string;
	WHATSAPP_TOKEN?: string;
	WHATSAPP_PHONE_ID?: string;
	RESEND_API_KEY?: string;
	SEED_DEMO?: string;
	DATABASE_URL?: string;
}

const globalRef = globalThis as typeof globalThis & { __mawid_env?: MawidEnv };

export function registerEnv(env: MawidEnv | undefined | null) {
	if (env && Object.keys(env).length) globalRef.__mawid_env = env;
}

export function getEnv(): MawidEnv {
	const fromProcess: MawidEnv =
		typeof process !== 'undefined' && process.env ? (process.env as MawidEnv) : {};
	// Worker bindings/secrets win over process.env; empty strings don't.
	const merged: MawidEnv = { ...fromProcess };
	for (const [key, value] of Object.entries(globalRef.__mawid_env ?? {})) {
		if (value !== undefined && value !== '') {
			(merged as Record<string, unknown>)[key] = value;
		}
	}
	return merged;
}
