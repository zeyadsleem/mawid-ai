import type { RequestHandler } from './$types';
import { SITE_URL } from '#lib/shared/seo.ts';

/**
 * robots.txt — public pages (landing, signup, /book/<slug>) are crawlable;
 * dashboard, auth, onboarding and the API are not. Private pages also carry
 * `noindex` meta (Seo.svelte) as a second line of defence.
 */
export const GET: RequestHandler = () =>
	new Response(
		`User-agent: *
Allow: /
Allow: /book/
Allow: /signup
Disallow: /dashboard
Disallow: /login
Disallow: /onboarding
Disallow: /api/

Sitemap: ${SITE_URL}/sitemap.xml
`,
		{
			headers: {
				'content-type': 'text/plain; charset=utf-8',
				'cache-control': 'public, max-age=86400, s-maxage=86400'
			}
		}
	);
