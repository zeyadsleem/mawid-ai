<script lang="ts">
	import { page } from '$app/state';
	import CalendarX from '@lucide/svelte/icons/calendar-x';
	import { Button } from '#lib/components/ui/button/index.ts';
	import Logo from '#lib/features/brand/Logo.svelte';
</script>

<div class="mesh-bg flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
	<Logo />
	<CalendarX class="h-16 w-16 text-muted-foreground" />
	<div>
		<h1 class="text-4xl font-bold">{page.status}</h1>
		<p class="mt-2 text-muted-foreground">
			{page.status === 404 ? 'الصفحة أو النشاط غير موجود.' : page.error?.message ?? 'حدث خطأ غير متوقع.'}
		</p>
	</div>
	<Button href="/" size="lg">العودة للرئيسية</Button>
</div>
