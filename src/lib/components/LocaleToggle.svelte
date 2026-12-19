<script lang="ts">
	import Languages from '@lucide/svelte/icons/languages';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
</script>

<Button variant="ghost" size="sm" onclick={() => i18n.toggle()} aria-label="Switch language">
	<Languages class="h-4 w-4" />
	{i18n.locale === 'ar' ? 'EN' : 'عربي'}
</Button>
