import type { Handle } from '@sveltejs/kit/hooks';
import { building } from '$app/env';
import { env as workerEnv } from 'cloudflare:workers';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { getAuth } from '#lib/server/auth.ts';
import { registerEnv, type MawidEnv } from '#lib/server/env.ts';
import { ensureReady } from '#lib/server/bootstrap.ts';

// SvelteKit 3 + adapter-cloudflare 10: bindings come from
// `cloudflare:workers` (stubbed by the adapter in `vp dev`, real in
// workerd). Register them once so server code can read env anywhere.
registerEnv(workerEnv as MawidEnv);

// Security headers on every SSR/API response. Static assets served directly
// by the Cloudflare assets binding bypass hooks; they are immutable,
// content-hashed files, so the page-level policy below is what matters.
//
// CSP ships report-only first: everything (fonts, scripts, styles) is
// self-hosted, but the inline locale script in app.html and SvelteKit
// hydration need 'unsafe-inline' until nonces are wired. Watch violation
// reports, then promote to Content-Security-Policy.
const CSP_REPORT_ONLY = [
	"default-src 'self'",
	"script-src 'self' 'unsafe-inline'",
	"style-src 'self' 'unsafe-inline'",
	"img-src 'self' data: blob:",
	"font-src 'self' data:",
	"connect-src 'self'",
	"frame-ancestors 'none'",
	"base-uri 'self'",
	"form-action 'self'",
	"object-src 'none'"
].join('; ');

function applySecurityHeaders(response: Response): Response {
	const headers = new Headers(response.headers);
	headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	headers.set('X-Content-Type-Options', 'nosniff');
	headers.set('X-Frame-Options', 'DENY');
	headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	headers.set('Cross-Origin-Opener-Policy', 'same-origin');
	headers.set('Content-Security-Policy-Report-Only', CSP_REPORT_ONLY);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
}

export const handle: Handle = async ({ event, resolve }) => {
	if (!building) await ensureReady();
	const auth = getAuth(event.platform);
	const session = await auth.api.getSession({ headers: event.request.headers });
	event.locals.user = session?.user ?? null;
	event.locals.session = session?.session ?? null;
	const response = await svelteKitHandler({ auth, event, resolve, building });
	return applySecurityHeaders(response);
};
