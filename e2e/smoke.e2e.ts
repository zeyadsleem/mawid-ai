import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = [
	{ path: '/', name: 'landing' },
	{ path: '/book/noor-clinic', name: 'booking' },
	{ path: '/login', name: 'login' }
];

async function settle(page: import('@playwright/test').Page) {
	// Webfonts swap in after first paint; measuring overflow/contrast
	// before they land makes CI (no Arabic system fonts) flaky.
	await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

for (const { path, name } of PAGES) {
	test(`${name} (${path}) renders RTL with no horizontal overflow`, async ({ page }) => {
		const response = await page.goto(path);
		await settle(page);
		expect(response?.status()).toBe(200);
		await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
		await expect(page.locator('body')).toBeVisible();
		const overflow = await page.evaluate(() => {
			const doc = document.documentElement;
			return doc.scrollWidth - doc.clientWidth;
		});
		expect(overflow).toBeLessThanOrEqual(0);
	});

	test(`${name} (${path}) has no critical/serious axe violations`, async ({ page }) => {
		await page.goto(path);
		await settle(page);
		const results = await new AxeBuilder({ page }).analyze();
		const blocking = results.violations.filter(
			(v) => v.impact === 'critical' || v.impact === 'serious'
		);
		const summary = blocking.map((v) => `${v.id}: ${v.help} (${v.nodes.length} nodes)`);
		if (summary.length) console.log(`::error::axe ${path}: ${summary.join('; ')}`);
		expect(summary).toEqual([]);
	});
}

test('security headers are present on the landing page', async ({ page }) => {
	const response = await page.goto('/');
	const headers = response?.headers() ?? {};
	expect(headers['x-content-type-options']).toBe('nosniff');
	expect(headers['x-frame-options']).toBe('DENY');
	expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
	expect(headers['content-security-policy-report-only']).toContain("default-src 'self'");
});

// UI SDK primitives: the booking chat is a non-modal Dialog and the login
// fields are UI SDK Inputs — both must stay operable after the migration.
test('booking chat dialog opens, accepts typing, and closes with Escape', async ({ page }) => {
	await page.goto('/book/noor-clinic', { waitUntil: 'networkidle' });
	await settle(page);
	await page.locator('button[data-slot="button"]', { hasText: 'المساعد الذكي' }).last().click();
	const dialog = page.locator('[data-slot="dialog-content"]').first();
	await expect(dialog).toBeVisible();
	await dialog.locator('input').first().fill('ما الأسعار؟');
	await expect(dialog.locator('input').first()).toHaveValue('ما الأسعار؟');
	await page.keyboard.press('Escape');
	await expect(dialog).toBeHidden();
});

test('login inputs accept typing', async ({ page }) => {
	await page.goto('/login', { waitUntil: 'networkidle' });
	await settle(page);
	await page.locator('#email').fill('demo@mawid.app');
	await page.locator('#password').fill('demo1234');
	await expect(page.locator('#email')).toHaveValue('demo@mawid.app');
	await expect(page.locator('#password')).toHaveValue('demo1234');
});
