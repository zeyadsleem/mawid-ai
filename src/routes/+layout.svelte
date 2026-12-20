<script lang="ts">
	// Self-hosted fonts (Fontsource, bundled by Vite — no Google Fonts requests).
	// Readex Pro Variable = display/headings (Arabic + Latin), Tajawal = Arabic body,
	// Inter Variable = Latin/digits. Every @font-face ships font-display: swap
	// with unicode-range subsets, so browsers download only the glyphs in use.
	import '@fontsource-variable/readex-pro';
	import '@fontsource/tajawal/400.css';
	import '@fontsource/tajawal/500.css';
	import '@fontsource/tajawal/700.css';
	import '@fontsource/tajawal/800.css';
	import '@fontsource/tajawal/900.css';
	import '@fontsource-variable/inter';
	// Critical subsets preloaded below (same hashed assets the CSS references).
	import readexArabicUrl from '@fontsource-variable/readex-pro/files/readex-pro-arabic-wght-normal.woff2?url';
	import tajawalArabicUrl from '@fontsource/tajawal/files/tajawal-arabic-400-normal.woff2?url';
	import interLatinUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
	import '../app.css';
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import { QueryClient, QueryClientProvider } from '@tanstack/svelte-query';
	import { ModeWatcher } from 'mode-watcher';
	import { Toaster } from 'svelte-sonner';
	import { i18n } from '#lib/i18n.svelte.ts';

	let { children } = $props();
	const queryClient = new QueryClient({
		defaultOptions: { queries: { enabled: browser, staleTime: 30_000, retry: 1 } }
	});
	onMount(() => i18n.init());
</script>

<svelte:head>
	<link rel="preload" href={readexArabicUrl} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={tajawalArabicUrl} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={interLatinUrl} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<ModeWatcher />
<QueryClientProvider client={queryClient}>
	{@render children()}
</QueryClientProvider>
<Toaster richColors position="top-center" dir={i18n.dir} />
