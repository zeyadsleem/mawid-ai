<script lang="ts">
	import Languages from '@lucide/svelte/icons/languages';
	import { i18n } from '#lib/i18n.svelte.ts';
</script>

<button
	type="button"
	onclick={() => i18n.toggle()}
	aria-label={i18n.locale === 'ar' ? 'عربي EN — Switch to English' : 'عربي EN — التبديل إلى العربية'}
	title={i18n.locale === 'ar' ? 'English' : 'العربية'}
	class="group inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border border-input bg-card p-1 shadow-soft transition hover:border-primary/40 active:scale-[0.98]"
>
	<span class="hidden h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-foreground min-[400px]:flex">
		<Languages class="h-[18px] w-[18px]" strokeWidth={2.2} />
	</span>
	<span
		class="rounded-full px-2.5 py-1 text-[13px] font-bold transition {i18n.locale === 'ar'
			? 'bg-primary text-primary-foreground'
			: 'text-muted-foreground group-hover:text-foreground'}">عربي</span
	>
	<span
		class="rounded-full px-2.5 py-1 text-[13px] font-bold tracking-wide transition {i18n.locale === 'en'
			? 'bg-primary text-primary-foreground'
			: 'text-muted-foreground group-hover:text-foreground'}">EN</span
	>
</button>
