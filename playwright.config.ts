import { defineConfig, devices } from '@playwright/test';

// Smoke + a11y only: landing, booking, login render and pass axe with no
// critical/serious violations, on desktop and a 360px mobile viewport
// (the width Zeyad checks on his real phone). The dev server runs against
// a throwaway local SQLite DB and seeds the demo clinic on first request.
export default defineConfig({
	testDir: './e2e',
	testMatch: '**/*.e2e.ts',
	timeout: 60_000,
	workers: 1,
	reporter: process.env.CI ? [['github'], ['list'], ['html', { open: 'never' }]] : [['list']],
	use: {
		baseURL: 'http://localhost:5173',
		trace: 'retain-on-failure',
		// Deterministic rendering: entrance animations (fade-up) otherwise
		// race axe's contrast sampling on fast CI runners.
		reducedMotion: 'reduce',
		// Local runs may point at a system Chrome instead of downloading
		// Playwright's bundled Chromium (CI installs the bundled one).
		launchOptions: process.env.PW_CHROME_PATH
			? { executablePath: process.env.PW_CHROME_PATH, args: ['--no-sandbox'] }
			: undefined
	},
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{
			name: 'mobile-360',
			use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } }
		}
	],
	webServer: {
		command: 'pnpm exec vp dev --port 5173 --strictPort',
		url: 'http://localhost:5173/',
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
		env: {
			BETTER_AUTH_URL: 'http://localhost:5173',
			SEED_DEMO: 'true'
		}
	}
});
