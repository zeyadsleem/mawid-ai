<script lang="ts">
	import { Label as UiLabel } from '@ui-sdk/svelte/label';
	import { cn } from '#lib/utils.ts';
	import type { Snippet } from 'svelte';
	import type { HTMLLabelAttributes } from 'svelte/elements';

	let {
		class: cls,
		for: htmlFor,
		children,
		...rest
	}: { class?: string; for?: string; children: Snippet } & HTMLLabelAttributes = $props();
</script>

<UiLabel for={htmlFor} class={cn('text-sm font-medium leading-none', cls)} {...rest}>
	{@render children()}
</UiLabel>
