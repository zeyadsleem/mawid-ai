<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Users from '@lucide/svelte/icons/users';
	import Scissors from '@lucide/svelte/icons/scissors';
	import Bot from '@lucide/svelte/icons/bot';
	import BellRing from '@lucide/svelte/icons/bell-ring';
	import Settings from '@lucide/svelte/icons/settings';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import X from '@lucide/svelte/icons/x';
	import Logo from '#lib/features/brand/Logo.svelte';
	import Seo from '#lib/features/seo/Seo.svelte';
	import { DEFAULT_BRAND_COLOR } from '#lib/shared/brand.ts';
	import ThemeToggle from '#lib/features/brand/ThemeToggle.svelte';
	import LocaleToggle from '#lib/features/brand/LocaleToggle.svelte';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { Dialog } from '#lib/components/ui/dialog/index.ts';
	import { signOut } from '#lib/auth-client.ts';
	import { i18n, type DictKey } from '#lib/i18n.svelte.ts';
	import { pageEnter } from '#lib/page-transition.ts';
	import { fly } from 'svelte/transition';
	import { onMount } from 'svelte';
	import { cn } from '#lib/utils.ts';

	let { data, children } = $props();

	const L = (ar: string, en: string) => (i18n.locale === 'ar' ? ar : en);

	type NavItem = { href: string; key: DictKey; short: [string, string]; icon: typeof LayoutDashboard };
	const nav: NavItem[] = [
		{ href: '/dashboard', key: 'nav_dashboard', short: ['الرئيسية', 'Home'], icon: LayoutDashboard },
		{ href: '/dashboard/appointments', key: 'nav_appointments', short: ['المواعيد', 'Bookings'], icon: CalendarDays },
		{ href: '/dashboard/clients', key: 'nav_clients', short: ['العملاء', 'Clients'], icon: Users },
		{ href: '/dashboard/services', key: 'nav_services', short: ['الخدمات', 'Services'], icon: Scissors },
		{ href: '/dashboard/inbox', key: 'nav_inbox', short: ['المساعد', 'AI inbox'], icon: Bot },
		{ href: '/dashboard/automations', key: 'nav_automations', short: ['الأتمتة', 'Reminders'], icon: BellRing },
		{ href: '/dashboard/settings', key: 'nav_settings', short: ['الإعدادات', 'Settings'], icon: Settings }
	];
	/* Mobile bottom bar: 5 destinations + a "More" sheet for the rest. */
	const mobileNav = $derived(nav.slice(0, 5));
	const moreNav = $derived(nav.slice(5));

	let showMore = $state(false);

	// Fallback page enter (no View Transitions): only <main> animates, the
	// sidebar/header/bottom-nav stay put. First paint stays still.
	let entered = $state(false);
	onMount(() => {
		entered = true;
	});

	function isActive(href: string) {
		return href === '/dashboard' ? page.url.pathname === href : page.url.pathname.startsWith(href);
	}
	const moreActive = $derived(moreNav.some((item) => isActive(item.href)));
	const current = $derived(nav.find((item) => isActive(item.href)));

	async function logout() {
		showMore = false;
		await signOut();
		await goto('/');
	}
</script>

<Seo title="لوحة التحكم — موعد | Mawid" path="/dashboard" noindex />

<div class="brand-scope mesh-bg flex min-h-dvh" style="--brand-user: {data.businessFull.brandColor || DEFAULT_BRAND_COLOR}">
	<!-- Sidebar (desktop) -->
	<aside
		class="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col gap-5 overflow-y-auto border-e bg-card/70 p-5 backdrop-blur-xl lg:flex"
	>
		<div class="px-1"><Logo /></div>

		<!-- Workspace card -->
		<div class="brand-panel relative overflow-hidden rounded-3xl p-4 shadow-lift">
			<div class="pattern-bg pointer-events-none absolute inset-0 opacity-40" aria-hidden="true"></div>
			<div class="relative">
				<p class="text-[11px] font-semibold text-white/70">
					{L('مساحة العمل', 'Workspace')}
				</p>
				<p class="font-display mt-1 truncate text-lg font-bold leading-snug">{data.businessFull.name}</p>
				<p class="truncate text-xs text-white/75" dir="ltr">/book/{data.businessFull.slug}</p>
				<a
					href="/book/{data.businessFull.slug}"
					target="_blank"
					rel="noreferrer"
					class="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-3.5 text-[13px] font-semibold ring-1 ring-white/25 backdrop-blur transition hover:bg-white/25 active:scale-[0.98]"
				>
					<ExternalLink class="size-[18px] rtl:-scale-x-100" strokeWidth={2.1} />
					{i18n.t('nav_booking_page')}
				</a>
			</div>
		</div>

		<nav class="flex flex-1 flex-col gap-1.5" aria-label="Dashboard">
			{#each nav as item (item.href)}
				{@const active = isActive(item.href)}
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					class={cn(
						'group flex min-h-12 items-center gap-3 rounded-2xl px-3 py-2 text-sm font-semibold transition-all',
						active
							? 'bg-primary text-primary-foreground shadow-[0_10px_24px_-10px_var(--primary)]'
							: 'text-muted-foreground hover:bg-accent/70 hover:text-accent-foreground'
					)}
				>
					<span
						class={cn(
							'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
							active ? 'bg-white/18 text-primary-foreground' : 'bg-secondary text-primary group-hover:bg-card'
						)}
					>
						<item.icon class="size-5" strokeWidth={active ? 2.3 : 2} />
					</span>
					<span class="min-w-0 flex-1 truncate">{i18n.t(item.key)}</span>
					{#if active}<span class="h-2 w-2 shrink-0 rounded-full bg-gold" aria-hidden="true"></span>{/if}
				</a>
			{/each}
		</nav>

		<!-- User footer -->
		<div class="flex items-center gap-3 rounded-3xl border bg-card p-3 shadow-soft">
			<Avatar name={data.user?.name ?? 'M'} color={data.businessFull.brandColor} class="h-11 w-11 text-sm ring-2 ring-primary/15" />
			<div class="min-w-0 flex-1 leading-tight">
				<p class="truncate text-sm font-bold">{data.user?.name}</p>
				<p class="truncate text-xs text-muted-foreground" dir="ltr">{data.user?.email}</p>
			</div>
			<button
				onclick={logout}
				aria-label={i18n.t('nav_logout')}
				title={i18n.t('nav_logout')}
				class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive active:scale-95"
			>
				<LogOut class="size-5 rtl:-scale-x-100" strokeWidth={2.1} />
			</button>
		</div>
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<!-- Top bar -->
		<header class="glass sticky top-0 z-40 flex min-h-16 items-center gap-2 px-3 py-2 sm:gap-3 sm:px-6">
			<div class="shrink-0 lg:hidden"><Logo compact /></div>
			<div class="min-w-0 flex-1 leading-tight">
				<p class="truncate font-bold lg:hidden">{data.businessFull.name}</p>
				<p class="hidden truncate text-sm font-bold lg:block">
					{current ? i18n.t(current.key) : data.businessFull.name}
				</p>
				<p class="hidden truncate text-xs text-muted-foreground lg:block">{data.businessFull.name}</p>
			</div>
			<div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
				<LocaleToggle />
				<ThemeToggle />
				<a
					href="/book/{data.businessFull.slug}"
					target="_blank"
					rel="noreferrer"
					class="hidden min-h-11 items-center gap-2 rounded-full border border-input bg-card px-4 text-[13px] font-semibold shadow-soft transition hover:border-primary/40 hover:bg-accent/60 md:inline-flex"
				>
					<ExternalLink class="size-[18px] text-primary rtl:-scale-x-100" strokeWidth={2.1} />
					{i18n.t('nav_booking_page')}
				</a>
			</div>
		</header>

		{#key page.url.pathname}
			<main
				in:fly={pageEnter(entered)}
				class="mx-auto w-full max-w-6xl flex-1 px-4 pb-32 pt-5 sm:px-6 sm:pt-7 lg:pb-12"
			>
				{@render children()}
			</main>
		{/key}
	</div>

	<!-- "More" sheet (mobile) -->
	<Dialog
		bind:open={showMore}
		title={L('المزيد', 'More')}
		titleClass="sr-only"
		class="glass fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-50 rounded-3xl p-3 shadow-lift outline-none lg:hidden"
	>
			<div class="mb-2 flex items-center gap-3 px-2 pt-1">
				<Avatar name={data.user?.name ?? 'M'} color={data.businessFull.brandColor} class="h-10 w-10 text-sm ring-2 ring-primary/15" />
				<div class="min-w-0 flex-1 leading-tight">
					<p class="truncate text-sm font-bold">{data.user?.name}</p>
					<p class="truncate text-xs text-muted-foreground">{data.businessFull.name}</p>
				</div>
				<button
					type="button"
					aria-label={L('إغلاق', 'Close')}
					onclick={() => (showMore = false)}
					class="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent active:scale-95"
				>
					<X class="size-5" strokeWidth={2.1} />
				</button>
			</div>
			<div class="grid grid-cols-2 gap-2">
				{#each moreNav as item (item.href)}
					{@const active = isActive(item.href)}
					<a
						href={item.href}
						onclick={() => (showMore = false)}
						aria-current={active ? 'page' : undefined}
						class={cn(
							'flex min-h-14 items-center gap-2.5 rounded-2xl px-3 py-2.5 text-sm font-semibold transition',
							active ? 'bg-primary text-primary-foreground' : 'bg-secondary/80 hover:bg-accent'
						)}
					>
						<item.icon class="size-5 shrink-0" strokeWidth={2.1} />
						<span class="min-w-0 truncate">{L(item.short[0], item.short[1])}</span>
					</a>
				{/each}
				<a
					href="/book/{data.businessFull.slug}"
					target="_blank"
					rel="noreferrer"
					onclick={() => (showMore = false)}
					class="flex min-h-14 items-center gap-2.5 rounded-2xl bg-secondary/80 px-3 py-2.5 text-sm font-semibold transition hover:bg-accent"
				>
					<ExternalLink class="size-5 shrink-0 text-primary rtl:-scale-x-100" strokeWidth={2.1} />
					<span class="min-w-0 truncate">{L('صفحة الحجز', 'Booking page')}</span>
				</a>
				<button
					type="button"
					onclick={logout}
					class="flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl bg-destructive/10 px-3 py-2.5 text-start text-sm font-semibold text-destructive transition hover:bg-destructive/15"
				>
					<LogOut class="size-5 shrink-0 rtl:-scale-x-100" strokeWidth={2.1} />
					<span class="min-w-0 truncate">{i18n.t('nav_logout')}</span>
				</button>
			</div>
	</Dialog>

	<!-- Bottom navigation (mobile) -->
	<nav
		class="glass fixed inset-x-0 bottom-0 z-40 lg:hidden"
		style="padding-bottom: env(safe-area-inset-bottom)"
		aria-label="Dashboard mobile"
	>
		<div class="mx-auto flex max-w-lg items-stretch gap-1 px-2 py-2">
			{#each mobileNav as item (item.href)}
				{@const active = isActive(item.href)}
				<a
					href={item.href}
					onclick={() => (showMore = false)}
					aria-current={active ? 'page' : undefined}
					class={cn(
						'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1.5 text-[10px] min-[400px]:text-[11px] font-semibold leading-none transition',
						active ? 'bg-primary/12 text-primary' : 'text-muted-foreground active:bg-accent/70'
					)}
				>
					<item.icon class="size-5 shrink-0" strokeWidth={active ? 2.4 : 2} />
					<span class="max-w-full truncate">{L(item.short[0], item.short[1])}</span>
					<span class={cn('h-1 w-1 rounded-full', active ? 'bg-gold' : 'bg-transparent')} aria-hidden="true"></span>
				</a>
			{/each}
			<button
				type="button"
				onclick={() => (showMore = !showMore)}
				aria-expanded={showMore}
				class={cn(
					'flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl px-0.5 py-1.5 text-[10px] min-[400px]:text-[11px] font-semibold leading-none transition',
					showMore || moreActive ? 'bg-primary/12 text-primary' : 'text-muted-foreground active:bg-accent/70'
				)}
			>
				<Ellipsis class="size-5 shrink-0" strokeWidth={showMore || moreActive ? 2.4 : 2} />
				<span class="max-w-full truncate">{L('المزيد', 'More')}</span>
				<span class={cn('h-1 w-1 rounded-full', moreActive ? 'bg-gold' : 'bg-transparent')} aria-hidden="true"></span>
			</button>
		</div>
	</nav>
</div>
