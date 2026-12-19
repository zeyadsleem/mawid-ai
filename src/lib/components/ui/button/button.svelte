<script lang="ts">
	import { cn } from '#lib/utils.ts';
	import { tv, type VariantProps } from 'tailwind-variants';
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes, HTMLAnchorAttributes } from 'svelte/elements';

	export const buttonVariants = tv({
		base: 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer',
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground shadow-sm hover:brightness-110 active:scale-[0.98]',
				secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
				outline: 'border border-input bg-card hover:bg-accent hover:text-accent-foreground',
				ghost: 'hover:bg-accent hover:text-accent-foreground',
				destructive: 'bg-destructive text-white hover:brightness-110',
				gold: 'bg-gold text-amber-950 shadow-sm hover:brightness-105 active:scale-[0.98]'
			},
			size: {
				default: 'h-10 px-4 py-2',
				sm: 'h-8 px-3 text-xs rounded-lg',
				lg: 'h-12 px-6 text-base rounded-2xl',
				icon: 'h-9 w-9'
			}
		},
		defaultVariants: { variant: 'default', size: 'default' }
	});

	type Props = {
		variant?: VariantProps<typeof buttonVariants>['variant'];
		size?: VariantProps<typeof buttonVariants>['size'];
		class?: string;
		href?: string;
		children: Snippet;
	} & HTMLButtonAttributes &
		HTMLAnchorAttributes;

	let { variant, size, class: cls, href, children, type = 'button', ...rest }: Props = $props();
</script>

{#if href}
	<a {href} class={cn(buttonVariants({ variant, size }), cls)} {...rest}>{@render children()}</a>
{:else}
	<button {type} class={cn(buttonVariants({ variant, size }), cls)} {...rest}>{@render children()}</button>
{/if}
