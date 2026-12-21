<script lang="ts">
	import { Button as UiButton } from '@ui-sdk/svelte/button';
	import { cn } from '#lib/utils.ts';
	import { tv, type VariantProps } from 'tailwind-variants';
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes, HTMLAnchorAttributes } from 'svelte/elements';

	export const buttonVariants = tv({
		base: 'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:size-[18px] [&_svg]:shrink-0 cursor-pointer select-none',
		variants: {
			variant: {
				default:
					'bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_var(--primary)] hover:brightness-110 hover:-translate-y-px active:translate-y-0 active:scale-[0.98]',
				secondary: 'bg-secondary text-secondary-foreground hover:bg-accent',
				outline:
					'border border-input bg-card shadow-soft hover:border-primary/40 hover:bg-accent/60 hover:text-accent-foreground active:scale-[0.98]',
				ghost: 'hover:bg-accent/70 hover:text-accent-foreground active:scale-[0.98]',
				destructive: 'bg-destructive text-white hover:brightness-110',
				gold: 'bg-gold text-amber-950 shadow-sm hover:brightness-105 active:scale-[0.98]'
			},
			size: {
				default: 'min-h-11 px-5 py-2.5',
				sm: 'min-h-11 px-3.5 py-2 text-[13px] rounded-lg sm:min-h-9',
				lg: 'min-h-[52px] px-7 py-3 text-base rounded-2xl',
				icon: 'h-11 w-11 rounded-xl'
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

	let {
		variant,
		size,
		class: cls,
		href,
		children,
		type = 'button',
		disabled,
		onclick,
		...rest
	}: Props = $props();
	const classes = $derived(cn(buttonVariants({ variant, size }), cls));
</script>

{#if href}
	<UiButton class={classes} disabled={disabled ?? undefined} onclick={onclick
			? (event) =>
					onclick(event as MouseEvent & { currentTarget: HTMLButtonElement & HTMLAnchorElement })
			: undefined} {...rest}>
		{#snippet render({ props })}
			<a {...props} {href}>{@render children()}</a>
		{/snippet}
	</UiButton>
{:else}
	<UiButton type={type ?? 'button'} class={classes} disabled={disabled ?? undefined} onclick={onclick
			? (event) =>
					onclick(event as MouseEvent & { currentTarget: HTMLButtonElement & HTMLAnchorElement })
			: undefined} {...rest}>{@render children()}</UiButton>
{/if}
