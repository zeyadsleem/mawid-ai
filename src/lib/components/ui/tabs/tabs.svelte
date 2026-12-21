<script lang="ts">
	import { Tabs as UiTabs, TabsList, TabsTab } from '@ui-sdk/svelte/tabs';
	import { cn } from '#lib/utils.ts';
	import type { TabOption } from './index.ts';
	import type { Snippet } from 'svelte';

	let {
		value = $bindable(),
		items,
		'aria-label': ariaLabel,
		class: cls,
		children
	}: {
		value: string;
		items: TabOption[];
		'aria-label': string;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<UiTabs
	{value}
	onValueChange={(next) => {
		if (next) value = next;
	}}
>
	<div class={cn('flex items-center gap-2', cls)}>
		<TabsList
			aria-label={ariaLabel}
			class="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
		>
		{#each items as item (item.value)}
			<TabsTab
				value={item.value}
				class="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border bg-card px-4 py-2 text-sm font-semibold shadow-soft transition hover:bg-accent active:scale-[0.98] data-selected:border-primary data-selected:bg-primary data-selected:text-primary-foreground data-selected:hover:bg-primary"
			>
				{item.label}
				{#if item.count != null}
					<span
						class="rounded-full px-1.5 py-0.5 text-[11px] font-bold {value === item.value
							? 'bg-primary-foreground/20'
							: 'bg-muted'}"
					>
						{item.count}
					</span>
				{/if}
			</TabsTab>
		{/each}
		</TabsList>
		{@render children?.()}
	</div>
</UiTabs>
