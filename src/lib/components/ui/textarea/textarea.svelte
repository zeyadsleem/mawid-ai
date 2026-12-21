<script lang="ts">
	import { Textarea as UiTextarea } from '@ui-sdk/svelte/textarea';
	import { cn } from '#lib/utils.ts';
	import type { HTMLTextareaAttributes } from 'svelte/elements';

	let {
		class: cls,
		value = $bindable(),
		disabled,
		defaultValue,
		required,
		readonly,
		...rest
	}: { class?: string } & HTMLTextareaAttributes = $props();
</script>

<UiTextarea
	disabled={disabled ?? undefined}
	required={required ?? undefined}
	readonly={readonly ?? undefined}
	defaultValue={defaultValue == null ? undefined : String(defaultValue)}
	value={value == null ? undefined : String(value)}
	onValueChange={(next) => (value = next)}
	class={cn(
		'flex min-h-24 w-full rounded-xl border border-input bg-card px-3.5 py-3 text-base transition placeholder:text-muted-foreground/80 hover:border-primary/35 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 disabled:opacity-50 sm:text-sm',
		cls
	)}
	{...rest}
/>
