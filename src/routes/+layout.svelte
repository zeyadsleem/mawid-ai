<script lang="ts">
	// Self-hosted fonts (Fontsource, bundled by Vite — no Google Fonts requests).
	// Cairo Variable = display/headings (Arabic + Latin), Tajawal = Arabic body,
	// Inter Variable = Latin/digits. Every @font-face ships font-display: swap
	// with unicode-range subsets, so browsers download only the glyphs in use.
	import '@fontsource-variable/cairo';
	import '@fontsource/tajawal/400.css';
	import '@fontsource/tajawal/500.css';
	import '@fontsource/tajawal/700.css';
	import '@fontsource/tajawal/800.css';
	import '@fontsource/tajawal/900.css';
	import '@fontsource-variable/inter';
	// Critical subsets preloaded below (same hashed assets the CSS references).
	import cairoArabicUrl from '@fontsource-variable/cairo/files/cairo-arabic-wght-normal.woff2?url';
	import tajawalArabicUrl from '@fontsource/tajawal/files/tajawal-arabic-400-normal.woff2?url';
	import interLatinUrl from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url';
	import '../app.css';
	import { onMount } from 'svelte';
	import { browser } from '$app/env';
	import { QueryClient, QueryClientProvider } from '@tanstack/svelte-query';
	import { ModeWatcher } from 'mode-watcher';
	import { Toaster } from 'svelte-sonner';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { goto, onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { fly } from 'svelte/transition';
	import {
		navDirection,
		pageEnter,
		prefersReducedMotion,
		setNavDirection,
		supportsViewTransitions
	} from '#lib/page-transition.ts';
	import { registerWebMcpTools } from '#lib/webmcp.ts';

	let { children } = $props();

	// Page transitions (fast but beautiful): native View Transitions
	// crossfade + gentle slide, styled in app.css. Direction (forward/back)
	// is stamped on <html> so CSS can flip the slide; RTL flipping lives in
	// the --page-enter-x token. Same-path navigations (hash/query only) and
	// prefers-reduced-motion skip it entirely. Browsers without View
	// Transitions fall back to the keyed fly enter below / in the dashboard.
	onNavigate((navigation) => {
		const from = navigation.from?.url;
		const to = navigation.to?.url;
		if (!to || (from && from.pathname === to.pathname)) return;
		const delta = navigation.type === 'popstate' ? navigation.delta : undefined;
		const direction = navDirection(from?.pathname, to.pathname, navigation.type, delta);
		setNavDirection(direction);
		if (!supportsViewTransitions() || prefersReducedMotion()) return;
		document.documentElement.dataset.navDirection = direction;
		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
		});
	});

	// Fallback enter shell, keyed by top-level section only: switching
	// sections (landing <-> login <-> dashboard <-> booking) animates, while
	// moving inside the dashboard keeps its layout mounted (its <main> has
	// its own keyed enter) and hash/query changes never remount the page.
	// `entered` keeps the first paint still — no intro flash on load.
	let entered = $state(false);
	const section = $derived(page.url.pathname.split('/')[1] ?? '');
	const queryClient = new QueryClient({
		defaultOptions: { queries: { enabled: browser, staleTime: 30_000, retry: 1 } }
	});
	onMount(() => {
		entered = true;
		i18n.init();
		// WebMCP: expose safe agent tools (feature-detected, no-op elsewhere);
		// aborting unregisters them when the layout unmounts.
		const controller = new AbortController();
		registerWebMcpTools({ navigate: (path) => goto(path) }, controller.signal);
		return () => controller.abort();
	});
</script>

<svelte:head>
	<link rel="preload" href={cairoArabicUrl} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={tajawalArabicUrl} as="font" type="font/woff2" crossorigin="anonymous" />
	<link rel="preload" href={interLatinUrl} as="font" type="font/woff2" crossorigin="anonymous" />
</svelte:head>

<ModeWatcher />
<QueryClientProvider client={queryClient}>
	{#key section}
		<div in:fly={pageEnter(entered)}>
			{@render children()}
		</div>
	{/key}
</QueryClientProvider>
<Toaster richColors position="top-center" dir={i18n.dir} />
