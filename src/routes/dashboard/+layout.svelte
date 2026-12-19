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
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import LocaleToggle from '#lib/components/LocaleToggle.svelte';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { signOut } from '#lib/auth-client.ts';
	import { i18n, type DictKey } from '#lib/i18n.svelte.ts';
	import { cn } from '#lib/utils.ts';

	let { data, children } = $props();

	const nav: { href: string; key: DictKey; icon: typeof LayoutDashboard }[] = [
		{ href: '/dashboard', key: 'nav_dashboard', icon: LayoutDashboard },
		{ href: '/dashboard/appointments', key: 'nav_appointments', icon: CalendarDays },
		{ href: '/dashboard/clients', key: 'nav_clients', icon: Users },
		{ href: '/dashboard/services', key: 'nav_services', icon: Scissors },
		{ href: '/dashboard/inbox', key: 'nav_inbox', icon: Bot },
		{ href: '/dashboard/automations', key: 'nav_automations', icon: BellRing },
		{ href: '/dashboard/settings', key: 'nav_settings', icon: Settings }
	];

	function isActive(href: string) {
		return href === '/dashboard' ? page.url.pathname === href : page.url.pathname.startsWith(href);
	}

	async function logout() {
		await signOut();
		await goto('/');
	}
</script>

<div class="flex min-h-screen bg-background">
	<!-- Sidebar (desktop) -->
	<aside class="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e bg-card/60 p-4 backdrop-blur lg:flex">
		<Logo />
		<div class="mt-6 rounded-2xl bg-secondary/70 p-3">
			<p class="truncate text-sm font-bold">{data.businessFull.name}</p>
			<p class="truncate text-xs text-muted-foreground" dir="ltr">/book/{data.businessFull.slug}</p>
			<a
				href="/book/{data.businessFull.slug}"
				target="_blank"
				rel="noreferrer"
				class="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
			>
				{i18n.t('nav_booking_page')}
				<ExternalLink class="h-3.5 w-3.5" />
			</a>
		</div>
		<nav class="mt-6 flex flex-1 flex-col gap-1" aria-label="Dashboard">
			{#each nav as item (item.href)}
				<a
					href={item.href}
					class={cn(
						'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
						isActive(item.href)
							? 'bg-primary text-primary-foreground shadow-sm'
							: 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
					)}
				>
					<item.icon class="h-5 w-5" />
					{i18n.t(item.key)}
				</a>
			{/each}
		</nav>
		<div class="flex items-center gap-3 border-t pt-4">
			<Avatar name={data.user?.name ?? 'M'} />
			<div class="min-w-0 flex-1 leading-tight">
				<p class="truncate text-sm font-semibold">{data.user?.name}</p>
				<p class="truncate text-xs text-muted-foreground">{data.user?.email}</p>
			</div>
			<button onclick={logout} aria-label={i18n.t('nav_logout')} class="rounded-lg p-2 text-muted-foreground hover:bg-accent">
				<LogOut class="h-5 w-5" />
			</button>
		</div>
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<header class="glass sticky top-0 z-40 flex items-center gap-2 px-4 py-3 sm:px-6">
			<div class="lg:hidden"><Logo compact /></div>
			<p class="min-w-0 flex-1 truncate font-bold lg:hidden">{data.businessFull.name}</p>
			<div class="ms-auto flex items-center gap-1">
				<LocaleToggle />
				<ThemeToggle />
				<a
					href="/book/{data.businessFull.slug}"
					target="_blank"
					rel="noreferrer"
					class="hidden items-center gap-1 rounded-xl bg-secondary px-3 py-2 text-xs font-semibold hover:bg-accent sm:inline-flex"
				>
					{i18n.t('nav_booking_page')}
					<ExternalLink class="h-3.5 w-3.5" />
				</a>
			</div>
		</header>

		<main class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8">
			{@render children()}
		</main>
	</div>

	<!-- Bottom nav (mobile) -->
	<nav class="glass fixed inset-x-0 bottom-0 z-40 flex justify-around px-1 py-2 lg:hidden" aria-label="Dashboard mobile">
		{#each nav as item (item.href)}
			<a
				href={item.href}
				class={cn(
					'flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 text-[10px] font-medium',
					isActive(item.href) ? 'text-primary' : 'text-muted-foreground'
				)}
			>
				<item.icon class="h-5 w-5" />
				<span class="max-w-14 truncate">{i18n.t(item.key)}</span>
			</a>
		{/each}
	</nav>
</div>
