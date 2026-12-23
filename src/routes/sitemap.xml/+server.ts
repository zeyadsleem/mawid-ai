import type { RequestHandler } from './$types';
import { getDb } from '#lib/server/db/index.ts';
import { listPublicBusinesses } from '#lib/server/services/booking.ts';
import { SITE_URL } from '#lib/shared/seo.ts';

const esc = (v: string) =>
	v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Dynamic sitemap: landing + signup + every public booking page
 * (/book/<slug>) straight from the DB, so new businesses are indexable
 * without a redeploy. Dashboard/auth/API routes are excluded (and
 * disallowed in robots.txt + noindex in-page).
 */
export const GET: RequestHandler = async ({ platform }) => {
	let businesses: { slug: string; createdAt: Date }[] = [];
	try {
		businesses = await listPublicBusinesses(getDb(platform));
	} catch {
		// DB not ready yet (fresh deploy) — still serve the static entries.
		businesses = [];
	}
	const today = new Date().toISOString().slice(0, 10);
	const urls = [
		{ loc: `${SITE_URL}/`, lastmod: today, changefreq: 'weekly', priority: '1.0' },
		{ loc: `${SITE_URL}/signup`, lastmod: today, changefreq: 'monthly', priority: '0.8' },
		...businesses.map((b) => ({
			loc: `${SITE_URL}/book/${encodeURIComponent(b.slug)}`,
			lastmod: b.createdAt.toISOString().slice(0, 10),
			changefreq: 'weekly',
			priority: '0.9'
		}))
	];
	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
	.map(
		(u) =>
			`\t<url><loc>${esc(u.loc)}</loc><lastmod>${u.lastmod}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
	)
	.join('\n')}
</urlset>
`;
	return new Response(body, {
		headers: {
			'content-type': 'application/xml; charset=utf-8',
			'cache-control': 'public, max-age=3600, s-maxage=3600'
		}
	});
};
