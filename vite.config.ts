import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// SvelteKit 3: configuration lives in the Vite plugin (no svelte.config.js).
// Alchemy (alchemy.run.ts) provisions the same Worker + D1 as code for deploys;
// adapter-cloudflare + cloudflare.config.ts keep `vite dev/build` and
// `cf deploy` working as the manual path.
export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			adapter: adapter(),
			preprocess: vitePreprocess()
		})
	],
	server: { port: 5173, host: true }
});
