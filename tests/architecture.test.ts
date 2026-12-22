import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { isSafeWebhookUrl } from '../src/lib/server/services/automations';

// Layer rules (~/AGENTS.md): domain pure (knows nobody) -> services (domain+db)
// -> api (routes/Hono). Frontend: UI SDK wrappers -> features -> pages.
// Tokens single source in app.css. This test is the CI layer check.
const root = join(process.cwd(), 'src');
function files(dir: string): string[] {
	return readdirSync(dir).flatMap((name) => {
		const p = join(dir, name);
		return statSync(p).isDirectory() ? files(p) : [p];
	});
}
const all = files(root).filter((f) => /\.(ts|svelte)$/.test(f));
const read = (f: string) => readFileSync(f, 'utf8');
const importsOf = (f: string) => [...read(f).matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
const inDir = (f: string, dir: string) => f.includes(join('src', dir));

describe('architecture layers', () => {
	it('domain is pure: no db/server/svelte/framework imports', () => {
		for (const f of all.filter((x) => inDir(x, 'lib/domain'))) {
			for (const imp of importsOf(f)) {
				expect(imp, `${f} -> ${imp}`).not.toMatch(/server|db|drizzle|svelte|hono|\$app/);
			}
		}
	});
	it('api layer (routes + Hono) never touches schema/drizzle directly', () => {
		const apiFiles = all.filter((x) => inDir(x, 'routes') || inDir(x, 'lib/server/api'));
		for (const f of apiFiles) {
			for (const imp of importsOf(f)) {
				expect(imp, `${f} -> ${imp}`).not.toMatch(/drizzle|db\/schema/);
			}
		}
	});
	it('services do not import api/routes (dependency points one way)', () => {
		for (const f of all.filter((x) => inDir(x, 'lib/server/services'))) {
			for (const imp of importsOf(f)) {
				expect(imp, `${f} -> ${imp}`).not.toMatch(/server\/api|routes|\$app/);
			}
		}
	});
	it('frontend: ui wrappers know no features/pages; features know no server/db', () => {
		for (const f of all.filter((x) => inDir(x, 'lib/components/ui'))) {
			for (const imp of importsOf(f)) expect(imp, `${f} -> ${imp}`).not.toMatch(/features|routes/);
		}
		for (const f of all.filter((x) => inDir(x, 'lib/features'))) {
			for (const imp of importsOf(f))
				expect(imp, `${f} -> ${imp}`).not.toMatch(/server|db\/|drizzle/);
		}
	});
	it('no duplicated requireBusiness / toastEnhance definitions', () => {
		const count = (needle: string) => all.filter((f) => read(f).includes(needle)).length;
		expect(count('async function requireBusiness')).toBe(1);
		expect(count('function toastEnhance')).toBe(1);
	});
	it('RTL root + instant preload + hero copy preserved', () => {
		const html = read(join(root, 'app.html'));
		expect(html).toContain('lang="ar" dir="rtl"');
		expect(html).toContain('data-sveltekit-preload-code="viewport"');
		expect(html).toContain('data-sveltekit-preload-data="hover"');
		expect(
			read(join(root, 'routes/+page.svelte')) + read(join(root, 'lib/i18n.svelte.ts'))
		).toContain('ركّز على شغلك');
	});
	it('security headers + fail-closed webhook guard', () => {
		const hooks = read(join(root, 'hooks.server.ts'));
		for (const h of [
			'Strict-Transport-Security',
			'X-Content-Type-Options',
			'Content-Security-Policy'
		])
			expect(hooks).toContain(h);
		expect(isSafeWebhookUrl('https://hooks.example.com/x')).toBe(true);
		expect(isSafeWebhookUrl('http://hooks.example.com/x')).toBe(false);
		expect(isSafeWebhookUrl('https://localhost/x')).toBe(false);
		expect(isSafeWebhookUrl('https://169.254.169.254/latest')).toBe(false);
		expect(isSafeWebhookUrl('https://192.168.1.1/x')).toBe(false);
		expect(isSafeWebhookUrl('not a url')).toBe(false);
	});
});

// oklch -> relative luminance (CSS Color 4 matrices), for token contrast.
function luminance(l: number, c: number, hDeg: number): number {
	const h = (hDeg * Math.PI) / 180;
	const a = c * Math.cos(h);
	const b = c * Math.sin(h);
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const r = 4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_;
	const g = -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_;
	const bl = -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_;
	return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
}
function token(block: string, name: string): [number, number, number] {
	const m = block.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\)`));
	if (!m) throw new Error(`token --${name} not found`);
	return [Number(m[1]), Number(m[2]), Number(m[3])];
}
const contrast = (x: [number, number, number], y: [number, number, number]) => {
	const [hi, lo] = [luminance(...x), luminance(...y)].sort((p, q) => q - p);
	return (hi + 0.05) / (lo + 0.05);
};

describe('design tokens (single source: app.css)', () => {
	const css = read(join(root, 'app.css'));
	const light = css.slice(css.indexOf(':root {'), css.indexOf('.dark {'));
	const dark = css.slice(css.indexOf('.dark {'), css.indexOf('.brand-scope'));
	it('brand color drives everything via --brand-user', () => {
		expect(css).toContain('--primary: var(--brand-user');
		expect(css).toContain('--brand: var(--brand-user');
		expect(css).toContain('--ring: var(--brand-user');
	});
	it.each([
		['light', () => light],
		['dark', () => dark]
	])('%s theme text contrast >= 4.5 (WCAG AA)', (_name, get) => {
		const block = get();
		expect(contrast(token(block, 'foreground'), token(block, 'background'))).toBeGreaterThanOrEqual(
			4.5
		);
		expect(contrast(token(block, 'card-foreground'), token(block, 'card'))).toBeGreaterThanOrEqual(
			4.5
		);
		expect(
			contrast(token(block, 'primary-foreground'), token(block, 'primary'))
		).toBeGreaterThanOrEqual(4.5);
		expect(
			contrast(token(block, 'muted-foreground'), token(block, 'background'))
		).toBeGreaterThanOrEqual(4.5);
	});
});
