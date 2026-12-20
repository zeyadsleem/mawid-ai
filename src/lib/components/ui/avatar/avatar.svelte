<script lang="ts">
	import { cn, initials } from '#lib/utils.ts';
	let { name, color = '#0d9488', class: cls }: { name: string; color?: string; class?: string } = $props();
</script>

<div
	class={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white', cls)}
	style="background: color-mix(in srgb, {color} 72%, black)"
	aria-hidden="true"
>
	{initials(name)}
</div>
