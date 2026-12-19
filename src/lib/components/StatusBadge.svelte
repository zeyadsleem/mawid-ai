<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { i18n, type DictKey } from '#lib/i18n.svelte.ts';
	let { status }: { status: string } = $props();
	const map: Record<string, { key: DictKey; variant: 'gold' | 'success' | 'secondary' | 'danger' | 'outline' }> = {
		pending: { key: 'status_pending', variant: 'gold' },
		confirmed: { key: 'status_confirmed', variant: 'success' },
		completed: { key: 'status_completed', variant: 'secondary' },
		cancelled: { key: 'status_cancelled', variant: 'danger' },
		no_show: { key: 'status_no_show', variant: 'outline' }
	};
	const item = $derived(map[status] ?? map.pending);
</script>

<Badge variant={item.variant}><span class="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80" aria-hidden="true"></span>{i18n.t(item.key)}</Badge>
