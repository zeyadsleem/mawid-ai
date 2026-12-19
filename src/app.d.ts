/// <reference types="vite/client" />
import type { Session, User } from 'better-auth';
import type { MawidEnv } from '#lib/server/env.ts';

declare global {
	namespace App {
		interface Locals {
			user: User | null;
			session: Session | null;
		}
		// Kept for compatibility with server load/action signatures.
		// SvelteKit 3 + adapter-cloudflare 10 no longer populate
		// `event.platform`; bindings arrive via `cloudflare:workers`
		// (see src/lib/server/env.ts).
		interface Platform {
			env: MawidEnv;
			ctx?: ExecutionContext;
			caches?: CacheStorage;
		}
	}
	namespace Cloudflare {
		interface Env extends MawidEnv {}
	}
}

export {};
