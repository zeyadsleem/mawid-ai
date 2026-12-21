<script lang="ts">
	import {
		Select as UiSelect,
		SelectContent,
		SelectItem,
		SelectItemIndicator,
		SelectTrigger,
		SelectValue
	} from '@ui-sdk/svelte/select';
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { cn } from '#lib/utils.ts';
	import type { SelectOption } from './index.ts';

	let {
		id,
		name,
		items,
		value = $bindable(),
		defaultValue,
		placeholder,
		disabled,
		required,
		class: cls,
		'aria-label': ariaLabel,
		onchange,
		onblur
	}: {
		id?: string;
		name?: string;
		items: SelectOption[];
		value?: string;
		defaultValue?: string;
		placeholder?: string;
		disabled?: boolean;
		required?: boolean;
		class?: string;
		'aria-label'?: string;
		onchange?: (value: string) => void;
		onblur?: () => void;
	} = $props();

	// A native <select> starts on its first option and submits it; keep that
	// contract for form posts that never touch the control.
	const current = $derived(value ?? defaultValue ?? items[0]?.value);
</script>

<UiSelect
	{items}
	{name}
	{disabled}
	{required}
	{placeholder}
	value={current}
	onValueChange={(next) => {
		if (typeof next !== 'string') return;
		value = next;
		onchange?.(next);
	}}
>
	<SelectTrigger
		{id}
		aria-label={ariaLabel}
		{onblur}
		class={cn(
			'flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-input bg-card px-3 py-2 text-start text-base shadow-[inset_0_1px_2px_oklch(0.25_0.04_190/0.05)] transition hover:border-primary/35 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 data-disabled:cursor-not-allowed data-disabled:opacity-50 data-open:border-ring data-open:ring-4 data-open:ring-ring/20 sm:text-sm [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate',
			cls
		)}
	>
		<SelectValue />
		<ChevronDown class="size-4 shrink-0 text-muted-foreground" strokeWidth={2.2} aria-hidden="true" />
	</SelectTrigger>
	<SelectContent
		class="z-[70] max-h-[min(18rem,var(--available-height))] min-w-[var(--anchor-width)] overflow-y-auto rounded-2xl border bg-popover p-1.5 text-popover-foreground shadow-lift outline-none"
	>
		{#each items as item (item.value)}
			<SelectItem
				value={item.value}
				class="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm outline-none transition data-highlighted:bg-accent data-highlighted:text-accent-foreground data-selected:font-bold data-selected:text-primary"
			>
				<span class="min-w-0 truncate">{item.label}</span>
				<SelectItemIndicator class="shrink-0 data-unselected:hidden">
					<Check class="size-4" strokeWidth={2.4} aria-hidden="true" />
				</SelectItemIndicator>
			</SelectItem>
		{/each}
	</SelectContent>
</UiSelect>
