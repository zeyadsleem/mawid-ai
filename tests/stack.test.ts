import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';

// Essential-stack guard (~/AGENTS.md, adopted 2026-12-23): a dependency in
// package.json does NOT count — it must be actually imported/used, and
// hand-rolled equivalents must not come back.
const root = process.cwd();
const src = join(root, 'src');
function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const p = join(dir, name);
		return statSync(p).isDirectory() ? files(p) : [p];
	});
}
const all = files(src).filter((f) => /\.(ts|svelte)$/.test(f));
const read = (f: string) => readFileSync(f, 'utf8');
const corpus = all.map(read).join('\n');
const pkg = JSON.parse(read(join(root, 'package.json')));

describe('essential stack is actually imported', () => {
	it.each([
		['@orpc/contract', "from '@orpc/contract'"],
		['@orpc/client', "from '@orpc/client'"],
		['@orpc/server', "from '@orpc/server'"],
		['@tanstack/svelte-query', "from '@tanstack/svelte-query'"],
		['@tanstack/svelte-table', "from '@tanstack/svelte-table'"],
		['@tanstack/svelte-form', "from '@tanstack/svelte-form'"],
		['@tanstack/svelte-virtual', "from '@tanstack/svelte-virtual'"],
		['layerchart', "from 'layerchart/svg'"],
		['svelte-meta-tags', "from 'svelte-meta-tags'"],
		['hono', "from 'hono'"],
		['better-auth', 'better-auth'],
		['drizzle-orm', 'drizzle-orm'],
		['@lucide/svelte', '@lucide/svelte'],
		['svelte-sonner', "from 'svelte-sonner'"]
	])('%s is in dependencies and imported in src', (dep, needle) => {
		expect(pkg.dependencies[dep], dep).toBeTruthy();
		expect(corpus, needle).toContain(needle);
	});

	it('no hand-written client fetch in .svelte files (oRPC typed client only)', () => {
		for (const f of all.filter((x) => x.endsWith('.svelte'))) {
			// refetch() (TanStack Query) is fine; bare fetch( is not.
			expect(read(f), f).not.toMatch(/(?<![\w.])fetch\s*\(/);
		}
		expect(corpus).toContain('rpc.public.createBooking');
		expect(corpus).toContain('rpc.dashboard.clients');
	});

	it('no hand-drawn chart remains (LayerChart owns the dashboard chart)', () => {
		const chart = read(join(src, 'lib/features/dashboard/BarChart.svelte'));
		expect(chart).toContain("from 'layerchart/svg'");
		expect(chart).not.toContain('<svg');
	});

	it('SEO surface exists: sitemap, robots, OG images, Seo component usage', () => {
		expect(existsSync(join(src, 'routes/sitemap.xml/+server.ts'))).toBe(true);
		expect(existsSync(join(src, 'routes/robots.txt/+server.ts'))).toBe(true);
		// OG PNGs are materialized from scripts/og-images.mjs (base64 text)
		// by scripts/ensure-og-images.mjs before test/build, because the
		// GitHub snapshot push is UTF-8-only and cannot carry binaries.
		expect(existsSync(join(root, 'scripts/og-images.mjs'))).toBe(true);
		expect(existsSync(join(root, 'scripts/ensure-og-images.mjs'))).toBe(true);
		for (const rel of ['static/og.png', 'static/og-booking.png']) {
			const png = readFileSync(join(root, rel));
			// PNG signature + IHDR width/height must be exactly 1200x630.
			expect(png.subarray(0, 8).toString('hex'), rel).toBe('89504e470d0a1a0a');
			expect(png.readUInt32BE(16), rel).toBe(1200);
			expect(png.readUInt32BE(20), rel).toBe(630);
		}
		for (const page of [
			'routes/+page.svelte',
			'routes/book/[slug]/+page.svelte',
			'routes/login/+page.svelte',
			'routes/signup/+page.svelte',
			'routes/dashboard/+layout.svelte'
		]) {
			expect(read(join(src, page)), page).toContain('Seo');
		}
		expect(corpus).toContain("'@type': 'SoftwareApplication'");
		expect(corpus).toContain('FAQPage');
		expect(corpus).toContain('MedicalClinic');
	});
});
