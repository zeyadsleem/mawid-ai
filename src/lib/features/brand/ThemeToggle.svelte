<script lang="ts">
	import { toggleMode } from 'mode-watcher';
	import Sun from '@lucide/svelte/icons/sun';
	import Moon from '@lucide/svelte/icons/moon';
	import { i18n } from '#lib/i18n.svelte.ts';
</script>

<button
	type="button"
	onclick={toggleMode}
	aria-label={i18n.locale === 'ar' ? 'تبديل المظهر' : 'Toggle theme'}
	class="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-input bg-card text-foreground shadow-soft transition hover:border-primary/40 hover:bg-accent/60 active:scale-95"
>
	<Moon class="h-5 w-5 dark:hidden" strokeWidth={2.1} />
	<Sun class="hidden h-5 w-5 text-gold dark:block" strokeWidth={2.1} />
</button>
