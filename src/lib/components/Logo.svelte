<script lang="ts">
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import { i18n } from '#lib/i18n.svelte.ts';
	let { compact = false }: { compact?: boolean } = $props();
</script>

<a href="/" class="flex items-center gap-2.5" aria-label="Mawid home">
	<span
		class="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-teal-500 to-teal-700 text-white shadow-md shadow-teal-600/25"
	>
		<CalendarCheck class="h-5 w-5" />
	</span>
	{#if !compact}
		<span class="leading-tight">
			<span class="block text-lg font-bold">{i18n.t('brand')}</span>
			<span class="block text-[11px] text-muted-foreground">Mawid AI</span>
		</span>
	{/if}
</a>
