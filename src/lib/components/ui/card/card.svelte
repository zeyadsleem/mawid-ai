<script lang="ts">
	import { cn } from '#lib/utils.ts';
	import type { Snippet } from 'svelte';
	let { class: cls, children }: { class?: string; children: Snippet } = $props();
</script>

<div class={cn('rounded-2xl border bg-card text-card-foreground shadow-[0_1px_3px_oklch(0.2_0.03_200/0.06)]', cls)}>
	{@render children()}
</div>
