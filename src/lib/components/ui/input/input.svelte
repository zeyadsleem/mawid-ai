<script lang="ts">
	import { Input as UiInput } from '@ui-sdk/svelte/input';
	import { cn } from '#lib/utils.ts';
	import type { HTMLInputAttributes } from 'svelte/elements';

	let {
		class: cls,
		value = $bindable(),
		disabled,
		defaultValue,
		required,
		readonly,
		...rest
	}: { class?: string } & HTMLInputAttributes = $props();
</script>

<UiInput
	disabled={disabled ?? undefined}
	required={required ?? undefined}
	readonly={readonly ?? undefined}
	defaultValue={defaultValue == null ? undefined : String(defaultValue)}
	value={value == null ? undefined : String(value)}
	onValueChange={(next) => (value = next)}
	class={cn(
		'flex min-h-11 w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-base shadow-[inset_0_1px_2px_oklch(0.25_0.04_190/0.05)] transition placeholder:text-muted-foreground/80 hover:border-primary/35 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 disabled:opacity-50 sm:text-sm',
		cls
	)}
	{...rest}
/>
