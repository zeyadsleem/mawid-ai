<script lang="ts">
	import { cn } from '#lib/utils.ts';
	import type { HTMLInputAttributes } from 'svelte/elements';
	let { class: cls, value = $bindable(), ...rest }: { class?: string } & HTMLInputAttributes = $props();
</script>

<input
	bind:value
	class={cn(
		'flex min-h-11 w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-base shadow-[inset_0_1px_2px_oklch(0.25_0.04_190/0.05)] transition placeholder:text-muted-foreground/80 hover:border-primary/35 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/20 disabled:opacity-50 sm:text-sm',
		cls
	)}
	{...rest}
/>
