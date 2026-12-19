/**
 * Capture portfolio screenshots from a running dev/preview server.
 *
 * Usage:
 *   pnpm dev            # terminal 1 (http://localhost:5173)
 *   pnpm screenshots    # terminal 2
 *
 * Env: BASE_URL (default http://localhost:5173),
 *      CHROME_PATH (default: common Chrome/Chromium locations).
 */
import { mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import puppeteer from 'puppeteer-core';

const base = process.env.BASE_URL ?? 'http://localhost:5173';
const candidates = [
	process.env.CHROME_PATH,
	'/opt/meta-chromium/chrome',
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean) as string[];
const executablePath = candidates.find((p) => existsSync(p));
if (!executablePath) {
	throw new Error('Chrome/Chromium not found. Set CHROME_PATH to your browser binary.');
}

const outDir = join(process.cwd(), 'docs', 'screenshots');
mkdirSync(outDir, { recursive: true });

const browser = await puppeteer.launch({
	executablePath,
	headless: true,
	args: ['--no-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

async function shot(name: string, path: string, waitMs = 1200) {
	await page.goto(`${base}${path}`, { waitUntil: 'networkidle2', timeout: 60_000 });
	await new Promise((r) => setTimeout(r, waitMs));
	await page.screenshot({ path: join(outDir, `${name}.png`) });
	console.log(`✓ ${name}.png  (${path})`);
}

await shot('01-landing', '/');
await shot('02-booking', '/book/noor-clinic');

// Open the AI chat widget on the booking page.
await page.evaluate(() => {
	const buttons = [...document.querySelectorAll('button')];
	buttons.at(-1)?.click();
});
await new Promise((r) => setTimeout(r, 800));
await page.screenshot({ path: join(outDir, '03-ai-chat.png') });
console.log('✓ 03-ai-chat.png  (booking + AI widget)');

// Demo login, then dashboard screens.
await page.goto(`${base}/login`, { waitUntil: 'networkidle2' });
await page.evaluate(async () => {
	await fetch('/api/auth/sign-in/email', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ email: 'demo@mawid.app', password: 'demo1234' })
	});
});
await shot('04-dashboard', '/dashboard');
await shot('05-appointments', '/dashboard/appointments');
await shot('06-clients-crm', '/dashboard/clients');
await shot('07-inbox', '/dashboard/inbox');
await shot('08-automations', '/dashboard/automations');

// Mobile views (390) + narrow Android check (360).
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
await shot('09-booking-mobile', '/book/noor-clinic');
await shot('10-landing-mobile', '/');
await shot('11-dashboard-mobile', '/dashboard');
await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true });
await shot('12-booking-360', '/book/noor-clinic');
await shot('13-dashboard-360', '/dashboard');

await page.setViewport({ width: 320, height: 720, deviceScaleFactor: 2, isMobile: true });
await shot('14-landing-320', '/');
await shot('15-dashboard-320', '/dashboard');

await browser.close();
console.log(`Screenshots written to ${outDir}`);
