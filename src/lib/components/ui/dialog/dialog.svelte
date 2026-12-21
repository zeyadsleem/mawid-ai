<script lang="ts">
	import {
		Dialog as UiDialog,
		DialogBackdrop,
		DialogContent,
		DialogDescription,
		DialogTitle
	} from '@ui-sdk/svelte/dialog';
	import { cn } from '#lib/utils.ts';
	import type { Snippet } from 'svelte';

	let {
		open = $bindable(false),
		title,
		description,
		modal = true,
		backdrop = true,
		class: cls,
		titleClass,
		children
	}: {
		open?: boolean;
		title: string;
		description?: string;
		modal?: boolean | 'trap-focus';
		backdrop?: boolean;
		class?: string;
		titleClass?: string;
		children: Snippet;
	} = $props();
</script>

<UiDialog bind:open {modal} closeOnOutsidePress={modal !== false}>
	{#if backdrop}
		<DialogBackdrop class="fixed inset-0 z-50 bg-ink/45 backdrop-blur-[2px]" />
	{/if}
	<DialogContent
		class={cls ??
			'fixed start-1/2 top-1/2 z-[60] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rtl:translate-x-1/2 rounded-3xl border bg-card p-5 text-card-foreground shadow-lift outline-none'}
	>
		<DialogTitle class={cn('font-display text-lg font-bold', titleClass)}>{title}</DialogTitle>
		{#if description}
			<DialogDescription class="mt-1 text-sm text-muted-foreground">
				{description}
			</DialogDescription>
		{/if}
		{@render children()}
	</DialogContent>
</UiDialog>
