<script lang="ts">
	import { cn } from '#lib/utils.ts';
	import type { Snippet } from 'svelte';
	let { class: cls, for: htmlFor, children }: { class?: string; for?: string; children: Snippet } = $props();
</script>

<!-- svelte-ignore a11y_label_has_associated_control -->
<label for={htmlFor} class={cn('text-sm font-medium leading-none', cls)}>{@render children()}</label>
