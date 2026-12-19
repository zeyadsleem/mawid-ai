<script lang="ts">
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import { i18n, type DictKey } from '#lib/i18n.svelte.ts';
	import { money, fmtDate, fmtTime } from '#lib/shared/format.ts';
	import { addDays, localDateStr } from '#lib/shared/slots.ts';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import CalendarX from '@lucide/svelte/icons/calendar-x';
	import Search from '@lucide/svelte/icons/search';
	import Check from '@lucide/svelte/icons/check';
	import X from '@lucide/svelte/icons/x';
	import UserX from '@lucide/svelte/icons/user-x';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Phone from '@lucide/svelte/icons/phone';
	import Bot from '@lucide/svelte/icons/bot';
	import Globe from '@lucide/svelte/icons/globe';
	import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Appt = (typeof data.appointments)[number];
	type Status = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';
	type Filter = 'all' | 'today' | Status;

	const L = (ar: string, en: string) => (i18n.locale === 'ar' ? ar : en);
	const currency = $derived(data.business.currency);
	const tz = $derived(data.business.timezone);
	const todayStr = $derived(localDateStr(new Date(), tz));

	/* ---------- TanStack Query: SSR initial data, API refetch ---------- */
	const queryClient = useQueryClient();
	const appointmentsQuery = createQuery(() => ({
		queryKey: ['dashboard', 'appointments'],
		initialData: data.appointments,
		// The API returns upcoming appointments only; keep the richer SSR set
		// (incl. completed/cancelled history for the tabs) fresh for a while.
		staleTime: 5 * 60_000,
		queryFn: async (): Promise<Appt[]> => {
			const res = await fetch('/api/dashboard/appointments');
			if (!res.ok) throw new Error('failed to load appointments');
			const json = (await res.json()) as { appointments: Omit<Appt, 'clientId' | 'notes'>[] };
			return json.appointments.map((a) => ({ ...a, clientId: '', notes: '' }));
		}
	}));
	const appointments = $derived(appointmentsQuery.data ?? data.appointments);

	// Keep the query cache in sync when the server load re-runs (reschedule).
	let lastServerSig = '';
	$effect(() => {
		const sig = data.appointments.map((a) => `${a.id}:${a.startsAt}:${a.status}`).join('|');
		if (sig !== lastServerSig) {
			lastServerSig = sig;
			queryClient.setQueryData(['dashboard', 'appointments'], data.appointments);
		}
	});

	const statusMutation = createMutation(() => ({
		mutationFn: async ({ id, status }: { id: string; status: Status }) => {
			const res = await fetch(`/api/dashboard/appointments/${id}/status`, {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ status })
			});
			if (!res.ok) throw new Error('status update failed');
			return { id, status };
		},
		onSuccess: ({ id, status }) => {
			// Patch the cache in place so completed/cancelled rows stay visible
			// under their tabs (the list API only returns upcoming rows).
			queryClient.setQueryData<Appt[]>(['dashboard', 'appointments'], (old) =>
				(old ?? []).map((a) => (a.id === id ? { ...a, status } : a))
			);
			queryClient.invalidateQueries({ queryKey: ['dashboard', 'appointments'], refetchType: 'none' });
			toast.success(
				L(`تم تحديث حالة الموعد إلى «${i18n.t(`status_${status}` as DictKey)}»`, 'Appointment updated')
			);
		},
		onError: () => toast.error(L('تعذّر تحديث حالة الموعد، حاول مرة أخرى', 'Could not update the appointment'))
	}));

	function isMutating(id: string) {
		return statusMutation.isPending && statusMutation.variables?.id === id;
	}

	/* ---------- Filters, search, week strip ---------- */
	const initialFilter = page.url.searchParams.get('filter');
	let filter = $state<Filter>(
		initialFilter &&
			['all', 'today', 'pending', 'confirmed', 'completed', 'cancelled', 'no_show'].includes(initialFilter)
			? (initialFilter as Filter)
			: 'all'
	);
	let search = $state('');
	let selectedDay = $state<string | null>(null);

	const dayOf = (a: Appt) => localDateStr(new Date(a.startsAt), tz);

	const counts = $derived.by(() => {
		const c: Record<Filter, number> = {
			all: 0,
			today: 0,
			pending: 0,
			confirmed: 0,
			completed: 0,
			cancelled: 0,
			no_show: 0
		};
		for (const a of appointments) {
			if (dayOf(a) >= todayStr) c.all += 1;
			if (dayOf(a) === todayStr) c.today += 1;
			if (a.status in c) c[a.status as Status] += 1;
		}
		return c;
	});

	const tabs = $derived<{ key: Filter; label: string }[]>([
		{ key: 'all', label: L('الكل', 'All') },
		{ key: 'today', label: i18n.t('today') },
		{ key: 'pending', label: i18n.t('status_pending') },
		{ key: 'confirmed', label: i18n.t('status_confirmed') },
		{ key: 'completed', label: i18n.t('status_completed') },
		{ key: 'cancelled', label: i18n.t('status_cancelled') },
		{ key: 'no_show', label: i18n.t('status_no_show') }
	]);

	const weekDays = $derived(
		Array.from({ length: 7 }, (_, i) => {
			const date = addDays(todayStr, i);
			const noon = new Date(`${date}T12:00:00Z`);
			return {
				date,
				weekday: new Intl.DateTimeFormat(i18n.locale === 'ar' ? 'ar-EG' : 'en-GB', {
					timeZone: 'UTC',
					weekday: 'short'
				}).format(noon),
				dayNum: new Intl.DateTimeFormat(i18n.locale === 'ar' ? 'ar-EG' : 'en-GB', {
					timeZone: 'UTC',
					day: 'numeric'
				}).format(noon),
				count: appointments.filter((a) => dayOf(a) === date && a.status !== 'cancelled').length
			};
		})
	);

	const historyFilter = $derived(['completed', 'cancelled', 'no_show'].includes(filter));

	const filtered = $derived.by(() => {
		const q = search.trim().toLowerCase();
		const rows = appointments.filter((a) => {
			const day = dayOf(a);
			if (selectedDay && day !== selectedDay) return false;
			switch (filter) {
				case 'all':
					if (!selectedDay && day < todayStr) return false;
					break;
				case 'today':
					if (day !== todayStr) return false;
					break;
				case 'pending':
				case 'confirmed':
					if (a.status !== filter || day < addDays(todayStr, -7)) return false;
					break;
				default:
					if (a.status !== filter) return false;
			}
			if (!q) return true;
			return [a.clientName, a.clientPhone, a.serviceName, a.staffName, a.referenceCode]
				.join(' ')
				.toLowerCase()
				.includes(q);
		});
		return rows.sort((x, y) =>
			historyFilter
				? +new Date(y.startsAt) - +new Date(x.startsAt)
				: +new Date(x.startsAt) - +new Date(y.startsAt)
		);
	});

	const groups = $derived.by(() => {
		const map = new Map<string, Appt[]>();
		for (const a of filtered) {
			const day = dayOf(a);
			map.set(day, [...(map.get(day) ?? []), a]);
		}
		return [...map.entries()].map(([date, rows]) => ({ date, rows }));
	});

	/* ---------- Reschedule inline form ---------- */
	let reschedulingId = $state<string | null>(null);
	let reschedulePending = $state(false);

	const timeOptions = $derived(
		Array.from({ length: 48 }, (_, i) => {
			const h = Math.floor(i / 2);
			const m = i % 2 ? 30 : 0;
			const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
			const label = new Intl.DateTimeFormat(i18n.locale === 'ar' ? 'ar-EG' : 'en-GB', {
				timeZone: 'UTC',
				hour: 'numeric',
				minute: '2-digit'
			}).format(new Date(Date.UTC(2026, 0, 1, h, m)));
			return { value, label };
		})
	);

	function localTimeValue(iso: string) {
		const raw = new Intl.DateTimeFormat('en-GB', {
			timeZone: tz,
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		}).format(new Date(iso));
		const [h, m] = raw.split(':').map(Number);
		const rounded = Math.round(m / 30) * 30;
		const hh = rounded === 60 ? (h + 1) % 24 : h;
		return `${String(hh).padStart(2, '0')}:${rounded === 60 ? '00' : String(rounded).padStart(2, '0')}`;
	}

	const rescheduleEnhance: SubmitFunction = () => {
		reschedulePending = true;
		return async ({ result, update }) => {
			reschedulePending = false;
			if (result.type === 'success') {
				const d = result.data as { message?: string } | undefined;
				toast.success(d?.message ?? L('تمت إعادة الجدولة', 'Rescheduled'));
				reschedulingId = null;
				await update(); // reloads server data → sync effect refreshes the query cache
			} else if (result.type === 'failure') {
				const d = result.data as { error?: string } | undefined;
				toast.error(d?.error ?? L('تعذّرت إعادة الجدولة', 'Could not reschedule'));
				await update({ reset: false });
			} else {
				await update();
			}
		};
	};

	const sourceMeta = $derived<Record<string, { label: string; icon: typeof Globe }>>({
		public: { label: L('صفحة الحجز', 'Booking page'), icon: Globe },
		ai: { label: L('المساعد الذكي', 'AI assistant'), icon: Bot },
		dashboard: { label: L('لوحة التحكم', 'Dashboard'), icon: LayoutDashboard },
		api: { label: 'API', icon: Globe }
	});

	const selectCls =
		'flex h-10 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';
</script>

<div class="mx-auto w-full max-w-6xl space-y-5 p-4 sm:p-6">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="text-2xl font-extrabold sm:text-3xl">{i18n.t('nav_appointments')}</h1>
			<p class="mt-1 text-sm text-muted-foreground">
				{L(
					`${counts.today} موعد اليوم · ${counts.pending} بانتظار التأكيد`,
					`${counts.today} today · ${counts.pending} pending`
				)}
			</p>
		</div>
		<div class="relative w-full sm:w-72">
			<Search class="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
			<Input class="ps-9" placeholder={L('ابحث باسم العميل أو الخدمة أو الكود…', 'Search client, service, code…')} bind:value={search} />
		</div>
	</header>

	<!-- Week strip: next 7 days -->
	<Card class="p-3">
		<div class="grid grid-cols-7 gap-1.5" role="group" aria-label={L('أيام الأسبوع القادمة', 'Next 7 days')}>
			{#each weekDays as day (day.date)}
				<button
					type="button"
					onclick={() => {
						selectedDay = selectedDay === day.date ? null : day.date;
						if (selectedDay) filter = 'all';
					}}
					class="rounded-xl px-1 py-2 text-center transition-colors {selectedDay === day.date
						? 'bg-primary text-primary-foreground'
						: day.date === todayStr
							? 'bg-accent text-accent-foreground'
							: 'hover:bg-muted'}"
					aria-pressed={selectedDay === day.date}
				>
					<span class="block text-[11px] opacity-80">{day.date === todayStr ? i18n.t('today') : day.weekday}</span>
					<span class="block text-base font-extrabold leading-tight">{day.dayNum}</span>
					<span class="block text-[11px] opacity-80">
						{day.count ? L(`${day.count} موعد`, `${day.count}`) : L('لا مواعيد', '—')}
					</span>
				</button>
			{/each}
		</div>
	</Card>

	<!-- Filter tabs -->
	<div class="flex flex-wrap items-center gap-2" role="tablist" aria-label={L('تصفية المواعيد', 'Filter appointments')}>
		{#each tabs as tab (tab.key)}
			<button
				type="button"
				role="tab"
				aria-selected={filter === tab.key}
				onclick={() => (filter = tab.key)}
				class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors {filter ===
				tab.key
					? 'border-primary bg-primary text-primary-foreground'
					: 'bg-card hover:bg-accent'}"
			>
				{tab.label}
				<span class="rounded-full {filter === tab.key ? 'bg-primary-foreground/20' : 'bg-muted'} px-1.5 text-[11px]">
					{counts[tab.key]}
				</span>
			</button>
		{/each}
		{#if selectedDay}
			<Badge variant="gold" class="ms-1">
				{fmtDate(`${selectedDay}T12:00:00Z`, i18n.locale, 'UTC')}
				<button type="button" class="ms-1" aria-label={L('إلغاء اختيار اليوم', 'Clear day')} onclick={() => (selectedDay = null)}>
					<X class="size-3.5" />
				</button>
			</Badge>
		{/if}
	</div>

	<!-- Grouped list -->
	{#if groups.length}
		{#each groups as group (group.date)}
			<section>
				<h2 class="mb-2 flex items-center gap-2 text-sm font-bold text-muted-foreground">
					<CalendarDays class="size-4" />
					{group.date === todayStr
						? `${i18n.t('today')} · ${fmtDate(group.rows[0].startsAt, i18n.locale, tz)}`
						: fmtDate(group.rows[0].startsAt, i18n.locale, tz)}
					<span class="font-normal">({group.rows.length})</span>
				</h2>
				<Card class="divide-y">
					{#each group.rows as appt (appt.id)}
						{@const mutating = isMutating(appt.id)}
						{@const source = sourceMeta[appt.source] ?? sourceMeta.public}
						<div class="p-4">
							<div class="flex flex-wrap items-center gap-3">
								<div class="w-[4.5rem] shrink-0 text-center">
									<p class="font-extrabold">{fmtTime(appt.startsAt, i18n.locale, tz)}</p>
									<p class="text-[11px] text-muted-foreground">
										{Math.round((+new Date(appt.endsAt) - +new Date(appt.startsAt)) / 60000)}
										{L('دقيقة', 'min')}
									</p>
								</div>
								<Avatar name={appt.clientName} color={appt.staffColor} />
								<div class="min-w-40 flex-1">
									{#if appt.clientId}
										<a href="/dashboard/clients/{appt.clientId}" class="font-bold hover:text-primary">{appt.clientName}</a>
									{:else}
										<span class="font-bold">{appt.clientName}</span>
									{/if}
									<p class="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
										<span>{appt.serviceName}</span>
										<span class="inline-flex items-center gap-1">
											<Avatar name={appt.staffName} color={appt.staffColor} class="h-5 w-5 text-[9px]" />
											{appt.staffName}
										</span>
										<a href="tel:{appt.clientPhone}" class="inline-flex items-center gap-1 hover:text-primary" dir="ltr">
											<Phone class="size-3" />{appt.clientPhone}
										</a>
									</p>
									{#if appt.notes}<p class="mt-0.5 truncate text-xs text-muted-foreground">📝 {appt.notes}</p>{/if}
								</div>
								<div class="flex flex-col items-end gap-1">
									<StatusBadge status={appt.status} />
									<span class="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
										<source.icon class="size-3" />{source.label} · <span dir="ltr">{appt.referenceCode}</span>
									</span>
								</div>
								<p class="w-24 text-end font-extrabold">{money(appt.price, currency, i18n.locale)}</p>
							</div>

							{#if appt.status === 'pending' || appt.status === 'confirmed'}
								<div class="mt-3 flex flex-wrap gap-2 ps-[5.25rem]">
									{#if appt.status === 'pending'}
										<Button
											size="sm"
											disabled={mutating}
											onclick={() => statusMutation.mutate({ id: appt.id, status: 'confirmed' })}
										>
											{#if mutating}<LoaderCircle class="animate-spin" />{:else}<Check />{/if}
											{L('تأكيد', 'Confirm')}
										</Button>
									{/if}
									<Button
										size="sm"
										variant="secondary"
										disabled={mutating}
										onclick={() => statusMutation.mutate({ id: appt.id, status: 'completed' })}
									>
										<CircleCheck /> {L('إكمال', 'Complete')}
									</Button>
									<Button
										size="sm"
										variant="outline"
										disabled={mutating}
										onclick={() => (reschedulingId = reschedulingId === appt.id ? null : appt.id)}
									>
										<CalendarClock /> {L('إعادة جدولة', 'Reschedule')}
									</Button>
									<Button
										size="sm"
										variant="ghost"
										disabled={mutating}
										onclick={() => statusMutation.mutate({ id: appt.id, status: 'no_show' })}
									>
										<UserX /> {i18n.t('status_no_show')}
									</Button>
									<Button
										size="sm"
										variant="ghost"
										class="text-destructive hover:bg-destructive/10"
										disabled={mutating}
										onclick={() => statusMutation.mutate({ id: appt.id, status: 'cancelled' })}
									>
										<X /> {L('إلغاء الموعد', 'Cancel')}
									</Button>
								</div>

								{#if reschedulingId === appt.id}
									<form
										method="POST"
										action="?/reschedule"
										use:enhance={rescheduleEnhance}
										class="mt-3 flex flex-wrap items-end gap-3 rounded-2xl bg-muted/60 p-4 ps-[5.25rem]"
									>
										<input type="hidden" name="id" value={appt.id} />
										<div class="space-y-1.5">
											<Label for="date-{appt.id}">{L('التاريخ الجديد', 'New date')}</Label>
											<Input id="date-{appt.id}" type="date" name="date" required value={dayOf(appt)} min={todayStr} class="w-44" />
										</div>
										<div class="space-y-1.5">
											<Label for="time-{appt.id}">{L('الوقت الجديد', 'New time')}</Label>
											<select id="time-{appt.id}" name="time" class="{selectCls} w-36" value={localTimeValue(appt.startsAt)}>
												{#each timeOptions as opt (opt.value)}
													<option value={opt.value}>{opt.label}</option>
												{/each}
											</select>
										</div>
										<Button type="submit" disabled={reschedulePending}>
											{#if reschedulePending}<LoaderCircle class="animate-spin" />{/if}
											{L('حفظ الموعد الجديد', 'Save new time')}
										</Button>
										<Button type="button" variant="ghost" onclick={() => (reschedulingId = null)}>
											{i18n.t('cancel')}
										</Button>
										<p class="w-full text-xs text-muted-foreground">
											{L(
												'سيتم التحقق تلقائيًا من عدم تعارض الوقت الجديد مع مواعيد نفس الموظف.',
												'The new time is checked against the same staff member’s other appointments.'
											)}
										</p>
										{#if form?.error && form.rescheduleId === appt.id}
											<p class="w-full text-sm font-medium text-destructive">{form.error}</p>
										{/if}
									</form>
								{/if}
							{/if}
						</div>
					{/each}
				</Card>
			</section>
		{/each}
	{:else}
		<Card class="flex flex-col items-center gap-2 p-12 text-center">
			<span class="rounded-2xl bg-muted p-3 text-muted-foreground"><CalendarX class="size-7" /></span>
			<p class="text-lg font-bold">{L('لا توجد مواعيد مطابقة', 'No matching appointments')}</p>
			<p class="max-w-sm text-sm text-muted-foreground">
				{search || selectedDay
					? L('جرّب تغيير البحث أو اليوم المحدد.', 'Try a different search or day.')
					: L('عندما يحجز عملاؤك من صفحة الحجز أو المساعد الذكي ستظهر مواعيدهم هنا.', 'Bookings from your booking page or AI assistant will appear here.')}
			</p>
			{#if search || selectedDay}
				<Button
					variant="outline"
					class="mt-2"
					onclick={() => {
						search = '';
						selectedDay = null;
						filter = 'all';
					}}
				>
					{L('مسح عوامل التصفية', 'Clear filters')}
				</Button>
			{/if}
		</Card>
	{/if}
</div>
