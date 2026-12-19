<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import BarChart from '#lib/components/BarChart.svelte';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { money, fmtDate, fmtTime } from '#lib/shared/format.ts';
	import { localDateStr } from '#lib/shared/slots.ts';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarRange from '@lucide/svelte/icons/calendar-range';
	import Wallet from '@lucide/svelte/icons/wallet';
	import Users from '@lucide/svelte/icons/users';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Bot from '@lucide/svelte/icons/bot';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Copy from '@lucide/svelte/icons/copy';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import CalendarX from '@lucide/svelte/icons/calendar-x';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Repeat from '@lucide/svelte/icons/repeat';
	import TrendingUp from '@lucide/svelte/icons/trending-up';
	import Clock from '@lucide/svelte/icons/clock';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const L = (ar: string, en: string) => (i18n.locale === 'ar' ? ar : en);
	const stats = $derived(data.stats);
	const currency = $derived(data.business.currency);
	const tz = $derived(data.business.timezone);
	const bookingPath = $derived(`/book/${data.business.slug}`);
	const todayStr = $derived(localDateStr(new Date(), tz));

	const greeting = $derived.by(() => {
		const hour = Number(
			new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date())
		);
		return hour < 12 ? L('صباح الخير', 'Good morning') : L('مساء الخير', 'Good evening');
	});

	const kpis = $derived([
		{
			label: L('حجوزات اليوم', "Today's bookings"),
			value: String(stats.todayCount),
			sub:
				stats.pending > 0
					? L(`${stats.pending} بانتظار التأكيد`, `${stats.pending} awaiting confirmation`)
					: L('لا حجوزات معلّقة', 'Nothing pending'),
			icon: CalendarCheck,
			href: '/dashboard/appointments?filter=today'
		},
		{
			label: L('حجوزات آخر ٧ أيام', 'Bookings · last 7 days'),
			value: String(stats.weekBookings),
			sub: L(
				`متوسط ${(stats.weekBookings / 7).toFixed(1)} حجز يوميًا`,
				`${(stats.weekBookings / 7).toFixed(1)} bookings / day`
			),
			icon: CalendarRange,
			href: '/dashboard/appointments'
		},
		{
			label: L('إيرادات آخر ٣٠ يومًا', 'Revenue · last 30 days'),
			value: money(stats.monthRevenue, currency, i18n.locale),
			sub: L('من الحجوزات غير الملغية', 'From non-cancelled bookings'),
			icon: Wallet,
			href: '/dashboard/appointments?filter=completed'
		},
		{
			label: L('إجمالي العملاء', 'Total clients'),
			value: String(stats.clients),
			sub: L(
				`${stats.repeatClients} عميل متكرر · نسبة عدم الحضور ${stats.noShowRate}٪`,
				`${stats.repeatClients} repeat · ${stats.noShowRate}% no-show`
			),
			icon: Users,
			href: '/dashboard/clients'
		}
	]);

	const chartData = $derived(
		stats.last7.map((d) => ({
			label: new Intl.DateTimeFormat(i18n.locale === 'ar' ? 'ar-EG' : 'en-GB', {
				timeZone: 'UTC',
				weekday: 'short'
			}).format(new Date(`${d.date}T12:00:00Z`)),
			value: d.bookings,
			sub: money(d.revenue, currency, i18n.locale)
		}))
	);

	/* Computed "AI insights" from the same stats the API exposes. */
	const insights = $derived.by(() => {
		const list: { icon: typeof Sparkles; text: string; href?: string; tone: string }[] = [];
		if (stats.pending > 0) {
			list.push({
				icon: Clock,
				tone: 'bg-amber-500/10 text-amber-600 dark:text-amber-300',
				text: L(
					`لديك ${stats.pending} حجز بانتظار التأكيد. تأكيدها مبكرًا يقلّل الإلغاء وعدم الحضور.`,
					`You have ${stats.pending} booking(s) awaiting confirmation. Confirming early reduces cancellations.`
				),
				href: '/dashboard/appointments?filter=pending'
			});
		}
		const busiest = [...stats.last7].sort((a, b) => b.bookings - a.bookings)[0];
		if (busiest && busiest.bookings > 0) {
			const dayName = new Intl.DateTimeFormat(i18n.locale === 'ar' ? 'ar-EG' : 'en-GB', {
				timeZone: 'UTC',
				weekday: 'long'
			}).format(new Date(`${busiest.date}T12:00:00Z`));
			list.push({
				icon: TrendingUp,
				tone: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
				text: L(
					`أكثر أيام الأسبوع ازدحامًا كان ${dayName} بـ ${busiest.bookings} حجز — فكّر في زيادة الطاقة الاستيعابية في هذا اليوم.`,
					`Your busiest day was ${dayName} with ${busiest.bookings} bookings — consider adding capacity that day.`
				)
			});
		}
		if (stats.noShowRate >= 15) {
			list.push({
				icon: TriangleAlert,
				tone: 'bg-destructive/10 text-destructive',
				text: L(
					`نسبة عدم الحضور ${stats.noShowRate}٪ مرتفعة. فعّل تذكير واتساب قبل الموعد بـ ٢٤ ساعة من صفحة الأتمتة.`,
					`No-show rate is ${stats.noShowRate}%. Enable a WhatsApp reminder 24h before appointments.`
				),
				href: '/dashboard/automations'
			});
		} else if (stats.clients > 0) {
			list.push({
				icon: Repeat,
				tone: 'bg-teal-500/10 text-teal-600 dark:text-teal-300',
				text: L(
					`نسبة عدم الحضور ${stats.noShowRate}٪ فقط، و${stats.repeatClients} عميل حجز أكثر من مرة — قاعدة عملاء وفية تتكوّن.`,
					`Only ${stats.noShowRate}% no-shows and ${stats.repeatClients} repeat clients — loyalty is building.`
				),
				href: '/dashboard/clients'
			});
		}
		const weekRevenue = stats.last7.reduce((sum, d) => sum + d.revenue, 0);
		if (weekRevenue > 0) {
			list.push({
				icon: Wallet,
				tone: 'bg-gold/20 text-amber-700 dark:text-amber-300',
				text: L(
					`إيرادات آخر ٧ أيام ${money(weekRevenue, currency, i18n.locale)}. شارك رابط الحجز على واتساب وإنستغرام لرفع الحجوزات المباشرة.`,
					`Last 7 days brought ${money(weekRevenue, currency, i18n.locale)}. Share your booking link to grow direct bookings.`
				)
			});
		}
		if (!list.length) {
			list.push({
				icon: Sparkles,
				tone: 'bg-teal-500/10 text-teal-600 dark:text-teal-300',
				text: L(
					'ابدأ بمشاركة رابط صفحة الحجز العامة مع عملائك، وستظهر هنا رؤى ذكية عن حجوزاتك.',
					'Share your public booking link and smart insights about your bookings will appear here.'
				)
			});
		}
		return list;
	});

	async function copyBookingLink() {
		try {
			await navigator.clipboard.writeText(`${location.origin}${bookingPath}`);
			toast.success(L('تم نسخ رابط الحجز', 'Booking link copied'));
		} catch {
			toast.error(L('تعذّر النسخ، انسخه يدويًا من شريط العنوان', 'Copy failed'));
		}
	}
</script>

<div class="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
	<!-- Greeting header -->
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div>
			<p class="text-sm text-muted-foreground">{fmtDate(new Date(), i18n.locale, tz)}</p>
			<h1 class="mt-1 text-2xl font-extrabold sm:text-3xl">
				{greeting}{data.userName ? `، ${data.userName.split(' ')[0]}` : ''} 👋
			</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				{L('نظرة سريعة على نشاط', 'A quick look at')}
				<span class="font-bold text-gradient">{data.business.name}</span>
				{L('اليوم', 'today')}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			<Button variant="outline" onclick={copyBookingLink}>
				<Copy /> {L('نسخ رابط الحجز', 'Copy booking link')}
			</Button>
			<Button href={bookingPath} target="_blank" rel="noreferrer">
				<ExternalLink /> {i18n.t('nav_booking_page')}
			</Button>
		</div>
	</header>

	<!-- KPI cards -->
	<section class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label={i18n.t('nav_dashboard')}>
		{#each kpis as kpi (kpi.label)}
			<a href={kpi.href} class="group block">
				<Card class="h-full p-5 transition-shadow group-hover:shadow-md">
					<div class="flex items-start justify-between gap-3">
						<p class="text-sm font-medium text-muted-foreground">{kpi.label}</p>
						<span class="rounded-xl bg-primary/10 p-2 text-primary"><kpi.icon class="size-5" /></span>
					</div>
					<p class="mt-2 text-3xl font-extrabold tracking-tight">{kpi.value}</p>
					<p class="mt-1 text-xs text-muted-foreground">{kpi.sub}</p>
				</Card>
			</a>
		{/each}
	</section>

	<div class="grid grid-cols-1 gap-4 lg:grid-cols-5">
		<!-- Last 7 days chart -->
		<Card class="p-5 lg:col-span-3">
			<div class="mb-4 flex items-center justify-between gap-3">
				<h2 class="font-bold">{L('الحجوزات — آخر ٧ أيام', 'Bookings — last 7 days')}</h2>
				<Badge variant="secondary">{stats.weekBookings} {L('حجز', 'bookings')}</Badge>
			</div>
			<BarChart data={chartData} height={190} label={L('رسم بياني لحجوزات آخر سبعة أيام', 'Bookings in the last seven days')} />
		</Card>

		<!-- AI insights -->
		<Card class="glass p-5 lg:col-span-2">
			<div class="mb-4 flex items-center gap-2">
				<span class="rounded-xl bg-primary/10 p-2 text-primary"><Sparkles class="size-5" /></span>
				<h2 class="font-bold">{L('رؤى المساعد الذكي', 'AI insights')}</h2>
			</div>
			<ul class="space-y-3">
				{#each insights as insight (insight.text)}
					<li class="flex gap-3 text-sm leading-relaxed">
						<span class="mt-0.5 h-fit rounded-lg p-1.5 {insight.tone}"><insight.icon class="size-4" /></span>
						<span>
							{insight.text}
							{#if insight.href}
								<a href={insight.href} class="ms-1 inline-flex items-center gap-0.5 font-semibold text-primary hover:underline">
									{L('عرض', 'View')} <ArrowUpRight class="size-3.5 rtl:-scale-x-100" />
								</a>
							{/if}
						</span>
					</li>
				{/each}
			</ul>
		</Card>
	</div>

	<div class="grid grid-cols-1 gap-4 lg:grid-cols-5">
		<!-- Upcoming appointments -->
		<Card class="p-5 lg:col-span-3">
			<div class="mb-4 flex items-center justify-between gap-3">
				<h2 class="font-bold">{L('المواعيد القادمة', 'Upcoming appointments')}</h2>
				<Button variant="ghost" size="sm" href="/dashboard/appointments">
					{i18n.t('nav_appointments')} <ArrowUpRight class="rtl:-scale-x-100" />
				</Button>
			</div>
			{#if data.upcoming.length}
				<ul class="divide-y">
					{#each data.upcoming as appt (appt.id)}
						<li class="flex items-center gap-3 py-3">
							<div class="w-20 shrink-0 text-center">
								<p class="text-sm font-bold">{fmtTime(appt.startsAt, i18n.locale, tz)}</p>
								<p class="text-[11px] text-muted-foreground">
									{localDateStr(new Date(appt.startsAt), tz) === todayStr
										? i18n.t('today')
										: fmtDate(appt.startsAt, i18n.locale, tz)}
								</p>
							</div>
							<Avatar name={appt.clientName} color={appt.staffColor} />
							<div class="min-w-0 flex-1">
								<a href="/dashboard/clients/{appt.clientId}" class="block truncate font-semibold hover:text-primary">
									{appt.clientName}
								</a>
								<p class="truncate text-xs text-muted-foreground">{appt.serviceName} · {appt.staffName}</p>
							</div>
							<div class="hidden text-end sm:block">
								<p class="text-sm font-bold">{money(appt.price, currency, i18n.locale)}</p>
								<p class="text-[11px] text-muted-foreground" dir="ltr">{appt.referenceCode}</p>
							</div>
							<StatusBadge status={appt.status} />
						</li>
					{/each}
				</ul>
			{:else}
				<div class="flex flex-col items-center gap-2 py-10 text-center">
					<span class="rounded-2xl bg-muted p-3 text-muted-foreground"><CalendarX class="size-6" /></span>
					<p class="font-semibold">{L('لا مواعيد قادمة بعد', 'No upcoming appointments yet')}</p>
					<p class="max-w-sm text-sm text-muted-foreground">
						{L('شارك رابط صفحة الحجز مع عملائك وستظهر حجوزاتهم هنا فورًا.', 'Share your booking page link and new bookings will appear here instantly.')}
					</p>
					<Button class="mt-2" onclick={copyBookingLink}><Copy /> {L('نسخ رابط الحجز', 'Copy booking link')}</Button>
				</div>
			{/if}
		</Card>

		<!-- Quick actions -->
		<Card class="p-5 lg:col-span-2">
			<h2 class="mb-4 font-bold">{L('إجراءات سريعة', 'Quick actions')}</h2>
			<div class="grid grid-cols-1 gap-2">
				<Button variant="outline" class="justify-start" href="/dashboard/appointments?filter=pending">
					<Clock /> {L('تأكيد الحجوزات المعلّقة', 'Confirm pending bookings')}
					{#if stats.pending > 0}<Badge variant="gold" class="ms-auto">{stats.pending}</Badge>{/if}
				</Button>
				<Button variant="outline" class="justify-start" href="/dashboard/clients?add=1">
					<UserPlus /> {L('إضافة عميل جديد', 'Add a new client')}
				</Button>
				<Button variant="outline" class="justify-start" href="/dashboard/appointments">
					<CalendarDays /> {L('إدارة المواعيد', 'Manage appointments')}
				</Button>
				<Button variant="outline" class="justify-start" href="/dashboard/inbox">
					<Bot /> {i18n.t('nav_inbox')}
				</Button>
				<Button variant="outline" class="justify-start" href={bookingPath} target="_blank" rel="noreferrer">
					<ExternalLink /> {i18n.t('nav_booking_page')}
					<span class="ms-auto text-xs text-muted-foreground" dir="ltr">{bookingPath}</span>
				</Button>
			</div>
			<div class="mt-4 grid grid-cols-3 gap-2 text-center">
				<div class="rounded-xl bg-muted p-3">
					<p class="text-lg font-extrabold">{stats.pending}</p>
					<p class="text-[11px] text-muted-foreground">{i18n.t('status_pending')}</p>
				</div>
				<div class="rounded-xl bg-muted p-3">
					<p class="text-lg font-extrabold">{stats.noShowRate}٪</p>
					<p class="text-[11px] text-muted-foreground">{i18n.t('status_no_show')}</p>
				</div>
				<div class="rounded-xl bg-muted p-3">
					<p class="text-lg font-extrabold">{stats.repeatClients}</p>
					<p class="text-[11px] text-muted-foreground">{L('عميل متكرر', 'Repeat clients')}</p>
				</div>
			</div>
		</Card>
	</div>
</div>
