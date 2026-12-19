<script lang="ts">
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import { i18n } from '#lib/i18n.svelte.ts';
	let { compact = false }: { compact?: boolean } = $props();
</script>

<a href="/" class="flex items-center gap-2.5" aria-label="Mawid home">
	<span
		class="brand-panel flex h-10 w-10 shrink-0 sm:h-11 sm:w-11 items-center justify-center rounded-2xl shadow-lift ring-1 ring-white/20"
	>
		<CalendarCheck class="h-6 w-6" strokeWidth={2.2} />
	</span>
	{#if !compact}
		<span class="leading-tight">
			<span class="font-display block text-lg font-bold leading-6 sm:text-xl">{i18n.t('brand')}</span>
			<span class="hidden text-[11px] font-medium tracking-wide whitespace-nowrap text-muted-foreground min-[400px]:block">Mawid AI</span>
		</span>
	{/if}
</a>
