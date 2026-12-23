import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, lazyPlugins } from 'vite-plus';

// SvelteKit 3: configuration lives in the Vite plugin (no svelte.config.js).
// Alchemy (alchemy.run.ts) provisions the same Worker + D1 as code for deploys;
// adapter-cloudflare + cloudflare.config.ts keep `vp dev/build` and
// `cf deploy` working as the manual path.
//
// Vite+ (vp) unifies Vite/Rolldown, Vitest, Oxlint, Oxfmt and git hooks:
// `vp dev|build|test|check|staged`. `pnpm check` stays svelte-check —
// vp's typecheck is not a Svelte checker.
export default defineConfig({
	// Pre-commit (via .vite-hooks/pre-commit -> `vp staged`): format + lint
	// staged files only. CI repeats the full checks — hooks are convenience,
	// CI is enforcement (snapshot pushes bypass local hooks).
	staged: {
		'*': 'vp check --fix'
	},
	fmt: {
		useTabs: true,
		singleQuote: true,
		semi: true,
		trailingComma: 'none',
		printWidth: 100,
		// scripts/og-images.mjs is generated base64 (OG PNGs as text for the
		// UTF-8-only GitHub snapshot push) — never hand/format-edit it.
		ignorePatterns: [
			'docs/**',
			'migrations/**',
			'pnpm-lock.yaml',
			'.svelte-kit/**',
			'scripts/og-images.mjs'
		]
	},
	lint: {
		jsPlugins: [{ name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' }],
		rules: { 'vite-plus/prefer-vite-plus-imports': 'error' },
		options: { typeAware: true, typeCheck: true }
	},
	plugins: lazyPlugins(() => [
		tailwindcss(),
		sveltekit({
			// Alchemy replaces the adapter with its own deploy target; declaring
			// adapter-cloudflare during an Alchemy deploy rewrites the
			// `cloudflare:workers` import to a virtual file its bundler cannot
			// load. Set ALCHEMY_DEPLOY=1 for `alchemy deploy`.
			adapter: process.env.ALCHEMY_DEPLOY ? undefined : adapter(),
			preprocess: vitePreprocess()
		})
	]),
	server: { port: 5173, host: true },
	// workerd provides `cloudflare:workers` at runtime; externalize it for
	// Alchemy deploys (adapter-cloudflare stubs it for dev/manual builds).
	build: process.env.ALCHEMY_DEPLOY
		? { rolldownOptions: { external: ['cloudflare:workers'] } }
		: undefined,
	// Unit tests via `vp test` (was vitest.config.ts; Vite+ owns test config).
	test: { include: ['tests/**/*.test.ts'] }
});
