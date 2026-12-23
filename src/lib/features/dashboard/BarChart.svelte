<script lang="ts">
	/**
	 * Dashboard bar chart on LayerChart (ready chart library — no hand-drawn
	 * SVG/canvas). Brand color flows through `--primary`, which the
	 * brand-scope tokens drive from `--brand-user`, so the chart follows the
	 * business brand color in light + dark.
	 */
	import { BarChart } from 'layerchart/svg';

	let {
		data,
		height = 180,
		label
	}: { data: { label: string; value: number; sub?: string }[]; height?: number; label: string } =
		$props();
</script>

<div role="img" aria-label={label} dir="ltr">
	<BarChart
		{data}
		x="label"
		y="value"
		{height}
		bandPadding={0.35}
		series={[{ key: 'value', label, color: 'var(--primary)' }]}
		grid={{ y: true, x: false }}
		labels
		props={{
			xAxis: { tickLabelProps: { class: 'fill-muted-foreground text-[11px]' } },
			yAxis: { tickLabelProps: { class: 'fill-muted-foreground text-[11px]' } },
			bars: { radius: 6 }
		}}
	/>
</div>
