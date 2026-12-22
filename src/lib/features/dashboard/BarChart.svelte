<script lang="ts">
	/** Lightweight dependency-free SVG bar chart (LayerChart alternative). */
	let {
		data,
		height = 180,
		label
	}: { data: { label: string; value: number; sub?: string }[]; height?: number; label: string } = $props();
	const max = $derived(Math.max(1, ...data.map((d) => d.value)));
</script>

<div role="img" aria-label={label}>
	<div class="flex items-end gap-2 sm:gap-3" style="height: {height}px" dir="ltr">
		{#each data as d (d.label)}
			<div class="group flex flex-1 flex-col items-center justify-end gap-2" title="{d.label}: {d.value}">
				<span class="font-display text-[13px] font-bold text-foreground">{d.value}</span>
				<div
					class="w-full max-w-12 rounded-t-xl bg-gradient-to-t from-[oklch(0.42_0.1_180)] to-[oklch(0.66_0.13_168)] shadow-[inset_0_1px_0_oklch(1_0_0/0.35)] transition-all duration-500 group-hover:brightness-110"
					style="height: {Math.max(4, (d.value / max) * (height - 48))}px"
				></div>
				<span class="text-[11px] text-muted-foreground">{d.label}</span>
			</div>
		{/each}
	</div>
</div>
