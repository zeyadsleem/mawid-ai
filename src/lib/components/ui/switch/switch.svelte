<script lang="ts">
	import { Switch as UiSwitch, SwitchThumb } from '@ui-sdk/svelte/switch';
	import { cn } from '#lib/utils.ts';

	let {
		checked = $bindable(false),
		id,
		name,
		value,
		disabled,
		required,
		class: cls,
		'aria-label': ariaLabel,
		onchange
	}: {
		checked?: boolean;
		id?: string;
		name?: string;
		value?: string;
		disabled?: boolean;
		required?: boolean;
		class?: string;
		'aria-label'?: string;
		onchange?: (checked: boolean) => void;
	} = $props();
</script>

<UiSwitch
	bind:checked
	{id}
	{name}
	{value}
	{disabled}
	{required}
	aria-label={ariaLabel}
	onCheckedChange={(next) => onchange?.(next === true)}
	class={cn(
		'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-input bg-muted px-0.5 transition-colors data-checked:border-primary data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50',
		cls
	)}
>
	<SwitchThumb
		class="pointer-events-none block size-5 rounded-full bg-card shadow transition-transform duration-200 data-checked:translate-x-5 rtl:data-checked:-translate-x-5"
	/>
</UiSwitch>
