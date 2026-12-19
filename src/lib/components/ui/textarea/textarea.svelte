<script lang="ts">
	import { cn } from '#lib/utils.ts';
	import type { HTMLTextareaAttributes } from 'svelte/elements';
	let { class: cls, value = $bindable(), ...rest }: { class?: string } & HTMLTextareaAttributes = $props();
</script>

<textarea
	bind:value
	class={cn(
		'flex min-h-20 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
		cls
	)}
	{...rest}
></textarea>
