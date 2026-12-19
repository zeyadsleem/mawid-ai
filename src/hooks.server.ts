import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { env as workerEnv } from 'cloudflare:workers';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { getAuth } from '#lib/server/auth.ts';
import { registerEnv, type MawidEnv } from '#lib/server/env.ts';
import { ensureReady } from '#lib/server/bootstrap.ts';

// SvelteKit 3 + adapter-cloudflare 10: bindings come from
// `cloudflare:workers` (stubbed by the adapter in `vite dev`, real in
// workerd). Register them once so server code can read env anywhere.
registerEnv(workerEnv as MawidEnv);

export const handle: Handle = async ({ event, resolve }) => {
	if (!building) await ensureReady();
	const auth = getAuth(event.platform);
	const session = await auth.api.getSession({ headers: event.request.headers });
	event.locals.user = session?.user ?? null;
	event.locals.session = session?.session ?? null;
	return svelteKitHandler({ auth, event, resolve, building });
};
