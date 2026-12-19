<script lang="ts">
	import { cn } from '#lib/utils.ts';
	let { class: cls }: { class?: string } = $props();
</script>

<div class={cn('animate-pulse rounded-xl bg-muted', cls)}></div>
