<script lang="ts">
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

<ModeWatcher />
<QueryClientProvider client={queryClient}>
	{@render children()}
</QueryClientProvider>
<Toaster richColors position="top-center" dir={i18n.dir} />
