<script lang="ts">
	import { Avatar as UiAvatar, AvatarFallback, AvatarImage } from '@ui-sdk/svelte/avatar';
	import { cn, initials } from '#lib/utils.ts';

	let {
		name,
		color = '#0d9488',
		src,
		class: cls
	}: { name: string; color?: string; src?: string; class?: string } = $props();
</script>

<UiAvatar
	class={cn(
		'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold text-white',
		cls
	)}
	style="background: color-mix(in srgb, {color} 72%, black)"
	aria-hidden="true"
>
	{#if src}
		<AvatarImage {src} alt="" class="h-full w-full object-cover" />
	{/if}
	<AvatarFallback class="flex h-full w-full items-center justify-center">
		{initials(name)}
	</AvatarFallback>
</UiAvatar>
