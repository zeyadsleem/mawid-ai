<script lang="ts">
	import { createMutation, createQuery } from '@tanstack/svelte-query';
	import { createForm } from '@tanstack/svelte-form';
	import { toast } from 'svelte-sonner';
	import { z } from 'zod';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Check from '@lucide/svelte/icons/check';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Clock from '@lucide/svelte/icons/clock';
	import Copy from '@lucide/svelte/icons/copy';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Phone from '@lucide/svelte/icons/phone';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Ticket from '@lucide/svelte/icons/ticket';
	import User from '@lucide/svelte/icons/user';
	import Wallet from '@lucide/svelte/icons/wallet';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { Skeleton } from '#lib/components/ui/skeleton/index.ts';
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import LocaleToggle from '#lib/components/LocaleToggle.svelte';
	import ChatWidget from '#lib/components/ChatWidget.svelte';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { cn, initials } from '#lib/utils.ts';
	import { fmtDate, fmtTime, money } from '#lib/shared/format.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const business = $derived(data.business);
	const brand = $derived(business.brandColor || '#0d9488');

	const typeLabels: Record<string, string> = {
		clinic: 'عيادة طبية',
		salon: 'صالون تجميل',
		consultant: 'استشارات',
		coach: 'تدريب وكوتشينج',
		other: 'خدمات'
	};

	/* ---------------- selection state ---------------- */
	let serviceId = $state('');
	let staffId = $state('');
	let selectedSlot = $state<{ startMin: number; label: string; startsAt: string } | null>(null);
	let success = $state<{ referenceCode: string; startsAt: string; status: string } | null>(null);

	const selectedService = $derived(data.services.find((s) => s.id === serviceId) ?? null);
	const selectedStaff = $derived(data.staff.find((m) => m.id === staffId) ?? null);

	/* ---------------- next 14 days (business timezone) ---------------- */
	function todayInTz(timeZone: string): string {
		return new Intl.DateTimeFormat('en-CA', {
			timeZone,
			year: 'numeric',
			month: '2-digit',
			day: '2-digit'
		}).format(new Date());
	}

	const days = $derived.by(() => {
		const today = todayInTz(business.timezone);
		return Array.from({ length: 14 }, (_, i) => {
			const d = new Date(`${today}T12:00:00Z`);
			d.setUTCDate(d.getUTCDate() + i);
			const value = d.toISOString().slice(0, 10);
			return {
				value,
				weekday: new Intl.DateTimeFormat('ar-EG', { weekday: 'short', timeZone: 'UTC' }).format(d),
				dayNum: new Intl.DateTimeFormat('ar-EG', { day: 'numeric', timeZone: 'UTC' }).format(d),
				month: new Intl.DateTimeFormat('ar-EG', { month: 'short', timeZone: 'UTC' }).format(d),
				isToday: i === 0
			};
		});
	});
	let date = $state('');
	$effect(() => {
		if (!date && days.length) date = days[0].value;
	});

	function pickService(id: string) {
		serviceId = id;
		selectedSlot = null;
	}
	function pickStaff(id: string) {
		staffId = id;
		selectedSlot = null;
	}
	function pickDate(value: string) {
		date = value;
		selectedSlot = null;
	}

	/* ---------------- availability (TanStack Query) ---------------- */
	type Slot = { startMin: number; label: string; available: boolean; startsAt: string };
	const slotsQuery = createQuery(() => ({
		queryKey: ['slots', serviceId, staffId, date],
		queryFn: async (): Promise<Slot[]> => {
			const qs = new URLSearchParams({ serviceId, staffId, date });
			const res = await fetch(`/api/public/${business.slug}/availability?${qs}`);
			if (!res.ok) throw new Error('تعذّر تحميل المواعيد المتاحة');
			const json = (await res.json()) as { slots: Slot[] };
			return json.slots;
		},
		enabled: !!serviceId && !!staffId && !!date
	}));
	const slots = $derived(slotsQuery.data ?? []);
	const availableCount = $derived(slots.filter((s) => s.available).length);

	/* ---------------- booking mutation ---------------- */
	class BookingError extends Error {
		status: number;
		constructor(status: number, message: string) {
			super(message);
			this.status = status;
		}
	}

	type BookingPayload = {
		serviceId: string;
		staffId: string;
		date: string;
		startMin: number;
		clientName: string;
		clientPhone: string;
		clientEmail?: string;
		notes?: string;
	};

	const booking = createMutation(() => ({
		mutationFn: async (payload: BookingPayload) => {
			const res = await fetch(`/api/public/${business.slug}/bookings`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const json = (await res.json().catch(() => ({}))) as {
				referenceCode?: string;
				startsAt?: string;
				status?: string;
				message?: string;
			};
			if (!res.ok) {
				throw new BookingError(
					res.status,
					json.message ?? 'حدث خطأ أثناء الحجز، حاول مرة أخرى.'
				);
			}
			return {
				referenceCode: json.referenceCode ?? '',
				startsAt: json.startsAt ?? '',
				status: json.status ?? 'pending'
			};
		},
		onSuccess: (result) => {
			success = result;
			toast.success('تم استلام حجزك بنجاح 🎉');
			window.scrollTo({ top: 0, behavior: 'smooth' });
		},
		onError: (err) => {
			if (err instanceof BookingError && err.status === 409) {
				toast.error(err.message || 'هذا الموعد لم يعد متاحًا، اختر وقتًا آخر.');
				selectedSlot = null;
				slotsQuery.refetch();
			} else {
				toast.error(err instanceof Error ? err.message : 'حدث خطأ أثناء الحجز، حاول مرة أخرى.');
			}
		}
	}));

	/* ---------------- client form (TanStack Form + zod) ---------------- */
	const clientSchema = z.object({
		clientName: z
			.string()
			.trim()
			.min(2, 'اكتب اسمك الكامل (حرفان على الأقل)')
			.max(80, 'الاسم طويل جدًا'),
		clientPhone: z
			.string()
			.trim()
			.regex(/^[+\d][\d\s-]{7,19}$/, 'اكتب رقم هاتف صحيحًا، مثال: 01001234567'),
		clientEmail: z.union([z.literal(''), z.email('اكتب بريدًا إلكترونيًا صحيحًا')]),
		notes: z.string().max(500, 'الملاحظات طويلة جدًا (٥٠٠ حرف كحد أقصى)')
	});

	const form = createForm(() => ({
		defaultValues: { clientName: '', clientPhone: '', clientEmail: '', notes: '' },
		validators: { onSubmit: clientSchema },
		onSubmit: async ({ value }) => {
			if (!selectedService || !selectedStaff || !selectedSlot) {
				toast.error('اختر الخدمة والموظف والوقت أولًا');
				return;
			}
			booking.mutate({
				serviceId: selectedService.id,
				staffId: selectedStaff.id,
				date,
				startMin: selectedSlot.startMin,
				clientName: value.clientName.trim(),
				clientPhone: value.clientPhone.trim(),
				clientEmail: value.clientEmail.trim() || undefined,
				notes: value.notes.trim() || undefined
			});
		}
	}));

	function submitBooking(e: Event) {
		e.preventDefault();
		e.stopPropagation();
		if (!selectedService || !selectedStaff || !selectedSlot) {
			toast.error('أكمل الخطوات أولًا: الخدمة، الموظف، ثم الوقت');
			document
				.getElementById(!selectedService ? 'step-service' : !selectedStaff ? 'step-staff' : 'step-time')
				?.scrollIntoView({ behavior: 'smooth', block: 'center' });
			return;
		}
		form.handleSubmit();
	}

	function resetAll() {
		success = null;
		selectedSlot = null;
		form.reset();
		slotsQuery.refetch();
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	async function copyCode() {
		if (!success) return;
		try {
			await navigator.clipboard.writeText(success.referenceCode);
			toast.success('تم نسخ كود الحجز');
		} catch {
			toast.error('تعذّر النسخ، اكتب الكود يدويًا');
		}
	}

	const whatsappLink = $derived.by(() => {
		if (!success || !business.whatsapp) return '';
		let digits = business.whatsapp.replace(/\D/g, '');
		if (digits.startsWith('00')) digits = digits.slice(2);
		else if (digits.startsWith('0')) digits = `20${digits.slice(1)}`;
		const when = `${fmtDate(success.startsAt, i18n.locale, business.timezone)} · ${fmtTime(success.startsAt, i18n.locale, business.timezone)}`;
		const text = `أهلًا ${business.name}، حجزت موعدًا عبر موعد.\nالكود: ${success.referenceCode}\nالخدمة: ${selectedService?.name ?? ''}\nمع: ${selectedStaff?.name ?? ''}\nالموعد: ${when}`;
		return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
	});

	const stepsDone = $derived([
		!!selectedService,
		!!selectedStaff,
		!!date && !!selectedSlot,
		false
	]);
</script>

<svelte:head>
	<title>احجز موعدك — {business.name} | موعد</title>
	<meta
		name="description"
		content={business.description || `احجز موعدك أونلاين في ${business.name} خلال أقل من دقيقة.`}
	/>
</svelte:head>

{#snippet stepHeader(n: number, title: string, hint: string, done: boolean)}
	<div class="mb-4 flex items-start gap-3">
		<span
			class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm"
			style="background: {done ? '#059669' : brand}"
		>
			{#if done}<Check class="h-4 w-4" />{:else}{n}{/if}
		</span>
		<div class="leading-tight">
			<h2 class="text-lg font-bold">{title}</h2>
			<p class="mt-0.5 text-sm text-muted-foreground">{hint}</p>
		</div>
	</div>
{/snippet}

<div class="mesh-bg min-h-screen">
	<!-- top bar -->
	<header class="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-5 sm:px-6">
		<Logo />
		<div class="flex items-center gap-1">
			<LocaleToggle />
			<ThemeToggle />
		</div>
	</header>

	<main class="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6">
		<!-- business hero -->
		<section
			class="animate-fade-up relative overflow-hidden rounded-3xl p-6 text-white shadow-xl sm:p-8"
			style="background: linear-gradient(135deg, {brand}, color-mix(in oklab, {brand} 55%, #0f172a))"
		>
			<div
				class="pointer-events-none absolute -end-16 -top-24 h-64 w-64 rounded-full bg-white/15 blur-2xl"
			></div>
			<div
				class="pointer-events-none absolute -bottom-28 start-1/3 h-56 w-56 rounded-full bg-white/10 blur-2xl"
			></div>
			<div class="relative flex flex-col gap-5 sm:flex-row sm:items-center">
				<span
					class="flex h-20 w-20 shrink-0 items-center justify-center rounded-3xl bg-white/20 text-3xl font-black shadow-inner backdrop-blur"
					aria-hidden="true"
				>
					{initials(business.name)}
				</span>
				<div class="min-w-0 flex-1">
					<div class="flex flex-wrap items-center gap-2">
						<h1 class="text-2xl font-black leading-tight sm:text-3xl">{business.name}</h1>
						<span class="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur">
							{typeLabels[business.type] ?? 'خدمات'}
						</span>
					</div>
					{#if business.nameEn}
						<p class="mt-1 text-sm text-white/80" dir="ltr" style="text-align: start">{business.nameEn}</p>
					{/if}
					{#if business.description}
						<p class="mt-2 max-w-2xl text-sm leading-relaxed text-white/90">{business.description}</p>
					{/if}
					<div class="mt-4 flex flex-wrap gap-2 text-sm">
						{#if business.city || business.address}
							<span class="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 backdrop-blur">
								<MapPin class="h-4 w-4" />
								{[business.city, business.address].filter(Boolean).join(' — ')}
							</span>
						{/if}
						{#if business.phone}
							<a
								href="tel:{business.phone}"
								class="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 backdrop-blur transition hover:bg-black/30"
							>
								<Phone class="h-4 w-4" />
								<span dir="ltr">{business.phone}</span>
							</a>
						{/if}
						<span class="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 backdrop-blur">
							<Sparkles class="h-4 w-4" />
							حجز أونلاين في أقل من دقيقة
						</span>
					</div>
				</div>
			</div>
		</section>

		{#if success}
			<!-- success screen -->
			<section class="animate-fade-up mx-auto mt-8 max-w-2xl">
				<Card class="overflow-hidden text-center shadow-xl">
					<div class="p-8 sm:p-10">
						<span
							class="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
						>
							<CircleCheck class="h-11 w-11" />
						</span>
						<h2 class="mt-5 text-2xl font-black sm:text-3xl">تم استلام حجزك بنجاح!</h2>
						<p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
							شكرًا لثقتك بـ{business.name}. احتفظ بكود الحجز التالي، وسنتواصل معك قريبًا لتأكيد
							الموعد.
						</p>

						<div class="mx-auto mt-7 max-w-sm rounded-3xl border-2 border-dashed p-5" style="border-color: {brand}">
							<p class="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
								<Ticket class="h-4 w-4" /> كود الحجز
							</p>
							<p class="mt-1 text-4xl font-black tracking-widest" dir="ltr">{success.referenceCode}</p>
							<Button variant="ghost" size="sm" class="mt-2" onclick={copyCode}>
								<Copy class="h-4 w-4" /> نسخ الكود
							</Button>
						</div>

						<dl class="mx-auto mt-7 grid max-w-md gap-3 text-start text-sm">
							{#if selectedService}
								<div class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3">
									<dt class="text-muted-foreground">الخدمة</dt>
									<dd class="font-bold">{selectedService.name}</dd>
								</div>
							{/if}
							{#if selectedStaff}
								<div class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3">
									<dt class="text-muted-foreground">مع</dt>
									<dd class="font-bold">{selectedStaff.name}</dd>
								</div>
							{/if}
							<div class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3">
								<dt class="text-muted-foreground">الموعد</dt>
								<dd class="font-bold">
									{fmtDate(success.startsAt, i18n.locale, business.timezone)} ·
									{fmtTime(success.startsAt, i18n.locale, business.timezone)}
								</dd>
							</div>
							{#if selectedService}
								<div class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3">
									<dt class="text-muted-foreground">الإجمالي</dt>
									<dd class="font-bold">{money(selectedService.price, business.currency, i18n.locale)}</dd>
								</div>
							{/if}
							<div class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3">
								<dt class="text-muted-foreground">الحالة</dt>
								<dd>
									<Badge variant="gold">
										{success.status === 'confirmed' ? 'مؤكد' : 'قيد التأكيد'}
									</Badge>
								</dd>
							</div>
						</dl>

						<div class="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
							{#if whatsappLink}
								<Button
									href={whatsappLink}
									target="_blank"
									rel="noopener noreferrer"
									size="lg"
									class="bg-emerald-600 text-white hover:bg-emerald-500"
								>
									<MessageCircle class="h-5 w-5" />
									تأكيد عبر واتساب
								</Button>
							{/if}
							<Button variant="outline" size="lg" onclick={resetAll}>
								<CalendarCheck class="h-5 w-5" />
								احجز موعدًا آخر
							</Button>
						</div>
					</div>
				</Card>
			</section>
		{:else}
			<div class="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
				<!-- flow -->
				<div class="min-w-0 space-y-6">
					<!-- 1) service -->
					<section id="step-service" class="scroll-mt-6"><Card class="animate-fade-up p-5 sm:p-6">
						{@render stepHeader(1, 'اختر الخدمة', 'ما الخدمة التي تحتاجها اليوم؟', stepsDone[0])}
						{#if data.services.length === 0}
							<p class="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">
								لا توجد خدمات متاحة للحجز حاليًا. تواصل معنا هاتفيًا وسنساعدك.
							</p>
						{:else}
							<div class="grid gap-3 sm:grid-cols-2">
								{#each data.services as service (service.id)}
									{@const active = serviceId === service.id}
									<button
										type="button"
										onclick={() => pickService(service.id)}
										aria-pressed={active}
										class={cn(
											'group relative rounded-2xl border-2 p-4 text-start transition-all hover:-translate-y-0.5 hover:shadow-md',
											active ? 'bg-accent/50 shadow-md' : 'border-border bg-card'
										)}
										style={active ? `border-color: ${service.color || brand}` : ''}
									>
										<span
											class="absolute end-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-white transition"
											style="background: {active ? service.color || brand : 'transparent'}; border: 2px solid {active
												? 'transparent'
												: 'var(--border)'}"
										>
											{#if active}<Check class="h-3.5 w-3.5" />{/if}
										</span>
										<span
											class="mb-3 block h-1.5 w-10 rounded-full"
											style="background: {service.color || brand}"
										></span>
										<span class="block pe-8 font-bold leading-snug">{service.name}</span>
										{#if service.description}
											<span class="mt-1 block text-sm leading-relaxed text-muted-foreground">
												{service.description}
											</span>
										{/if}
										<span class="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
											<span class="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
												<Clock class="h-3.5 w-3.5" />
												{service.durationMin} دقيقة
											</span>
											<span
												class="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-white"
												style="background: {service.color || brand}"
											>
												<Wallet class="h-3.5 w-3.5" />
												{money(service.price, business.currency, i18n.locale)}
											</span>
										</span>
									</button>
								{/each}
							</div>
						{/if}
					</Card></section>

					<!-- 2) staff -->
					<section id="step-staff" class="scroll-mt-6"><Card class="animate-fade-up p-5 sm:p-6">
						{@render stepHeader(2, 'اختر الموظف', 'مع من تفضّل أن يكون موعدك؟', stepsDone[1])}
						{#if data.staff.length === 0}
							<p class="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">
								لا يوجد موظفون متاحون للحجز حاليًا.
							</p>
						{:else}
							<div class="grid gap-3 sm:grid-cols-2">
								{#each data.staff as member (member.id)}
									{@const active = staffId === member.id}
									<button
										type="button"
										onclick={() => pickStaff(member.id)}
										aria-pressed={active}
										class={cn(
											'relative flex items-start gap-3 rounded-2xl border-2 p-4 text-start transition-all hover:-translate-y-0.5 hover:shadow-md',
											active ? 'bg-accent/50 shadow-md' : 'border-border bg-card'
										)}
										style={active ? `border-color: ${member.color || brand}` : ''}
									>
										<Avatar name={member.name} color={member.color || brand} class="h-12 w-12 text-sm" />
										<span class="min-w-0 flex-1">
											<span class="block font-bold leading-snug">{member.name}</span>
											{#if member.title}
												<span class="mt-0.5 block text-sm text-muted-foreground">{member.title}</span>
											{/if}
											{#if member.bio}
												<span class="mt-1 block text-xs leading-relaxed text-muted-foreground">
													{member.bio}
												</span>
											{/if}
										</span>
										{#if active}
											<span
												class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
												style="background: {member.color || brand}"
											>
												<Check class="h-3.5 w-3.5" />
											</span>
										{/if}
									</button>
								{/each}
							</div>
						{/if}
					</Card></section>

					<!-- 3+4) date & time -->
					<section id="step-time" class="scroll-mt-6"><Card class="animate-fade-up p-5 sm:p-6">
						{@render stepHeader(
							3,
							'اختر اليوم والوقت',
							'المواعيد المعروضة محدّثة لحظيًا حسب التوافر الفعلي.',
							stepsDone[2]
						)}

						<div
							class="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]"
							role="listbox"
							aria-label="اختر اليوم"
						>
							{#each days as day (day.value)}
								{@const active = date === day.value}
								<button
									type="button"
									role="option"
									aria-selected={active}
									onclick={() => pickDate(day.value)}
									class={cn(
										'flex w-16 shrink-0 flex-col items-center gap-0.5 rounded-2xl border-2 px-2 py-3 transition-all hover:-translate-y-0.5',
										active ? 'text-white shadow-md' : 'border-border bg-card hover:border-primary/40'
									)}
									style={active ? `background: ${brand}; border-color: ${brand}` : ''}
								>
									<span class={cn('text-xs font-semibold', active ? 'text-white/85' : 'text-muted-foreground')}>
										{day.isToday ? 'اليوم' : day.weekday}
									</span>
									<span class="text-xl font-black leading-none">{day.dayNum}</span>
									<span class={cn('text-[11px]', active ? 'text-white/85' : 'text-muted-foreground')}>
										{day.month}
									</span>
								</button>
							{/each}
						</div>

						<div class="mt-5">
							{#if !selectedService || !selectedStaff}
								<div
									class="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center"
								>
									<CalendarDays class="h-8 w-8 text-muted-foreground/60" />
									<p class="text-sm text-muted-foreground">
										اختر الخدمة والموظف أولًا، وسنعرض لك الأوقات المتاحة فورًا.
									</p>
								</div>
							{:else if slotsQuery.isPending || slotsQuery.isFetching}
								<div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5" aria-busy="true">
									{#each Array(10) as _, i (i)}
										<Skeleton class="h-11 rounded-xl" />
									{/each}
								</div>
								<p class="mt-3 text-center text-xs text-muted-foreground">جارٍ تحميل المواعيد المتاحة…</p>
							{:else if slotsQuery.isError}
								<div class="rounded-2xl bg-destructive/10 px-4 py-6 text-center">
									<p class="text-sm font-semibold text-destructive">تعذّر تحميل المواعيد المتاحة.</p>
									<Button variant="outline" size="sm" class="mt-3" onclick={() => slotsQuery.refetch()}>
										حاول مرة أخرى
									</Button>
								</div>
							{:else if slots.length === 0 || availableCount === 0}
								<div class="flex flex-col items-center gap-2 rounded-2xl bg-muted/60 px-4 py-8 text-center">
									<CalendarDays class="h-8 w-8 text-muted-foreground/60" />
									<p class="font-semibold">لا توجد مواعيد متاحة في هذا اليوم</p>
									<p class="text-sm text-muted-foreground">
										قد يكون يوم إجازة أو اكتملت جميع المواعيد — جرّب يومًا آخر من الأعلى.
									</p>
								</div>
							{:else}
								<p class="mb-3 text-sm text-muted-foreground">
									<span class="font-bold text-foreground">{availableCount}</span> موعد متاح
									{date ? `يوم ${fmtDate(`${date}T12:00:00Z`, i18n.locale, 'UTC')}` : ''}
								</p>
								<div class="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
									{#each slots as slot (slot.startMin)}
										{@const active = selectedSlot?.startMin === slot.startMin}
										<button
											type="button"
											disabled={!slot.available}
											onclick={() => (selectedSlot = slot)}
											aria-pressed={active}
											class={cn(
												'h-11 rounded-xl border-2 text-sm font-bold transition-all',
												active
													? 'text-white shadow-md'
													: slot.available
														? 'border-border bg-card hover:-translate-y-0.5 hover:border-primary/50 hover:shadow'
														: 'cursor-not-allowed border-transparent bg-muted/60 text-muted-foreground/50 line-through'
											)}
											style={active ? `background: ${brand}; border-color: ${brand}` : ''}
										>
											{slot.label}
										</button>
									{/each}
								</div>
							{/if}
						</div>
					</Card></section>

					<!-- 5) client details -->
					<Card class="animate-fade-up p-5 sm:p-6">
						{@render stepHeader(4, 'بياناتك', 'سنستخدمها فقط لتأكيد الموعد وتذكيرك به.', false)}
						<form onsubmit={submitBooking} novalidate class="grid gap-4 sm:grid-cols-2">
							<form.Field name="clientName">
								{#snippet children(field)}
									<div class="space-y-1.5">
										<Label for="clientName">الاسم الكامل *</Label>
										<Input
											id="clientName"
											name="clientName"
											autocomplete="name"
											placeholder="مثال: أحمد محمود"
											value={field.state.value}
											oninput={(e) => field.handleChange(e.currentTarget.value)}
											onblur={field.handleBlur}
											aria-invalid={field.state.meta.errors.length > 0}
										/>
										{#each field.state.meta.errors as error, i (i)}
											<p class="text-xs font-medium text-destructive">{error?.message}</p>
										{/each}
									</div>
								{/snippet}
							</form.Field>

							<form.Field name="clientPhone">
								{#snippet children(field)}
									<div class="space-y-1.5">
										<Label for="clientPhone">رقم الهاتف (واتساب) *</Label>
										<Input
											id="clientPhone"
											name="clientPhone"
											type="tel"
											inputmode="tel"
											autocomplete="tel"
											dir="ltr"
											class="text-left"
											placeholder="0100 123 4567"
											value={field.state.value}
											oninput={(e) => field.handleChange(e.currentTarget.value)}
											onblur={field.handleBlur}
											aria-invalid={field.state.meta.errors.length > 0}
										/>
										{#each field.state.meta.errors as error, i (i)}
											<p class="text-xs font-medium text-destructive">{error?.message}</p>
										{/each}
									</div>
								{/snippet}
							</form.Field>

							<form.Field name="clientEmail">
								{#snippet children(field)}
									<div class="space-y-1.5 sm:col-span-2">
										<Label for="clientEmail">البريد الإلكتروني <span class="text-muted-foreground">(اختياري)</span></Label>
										<Input
											id="clientEmail"
											name="clientEmail"
											type="email"
											autocomplete="email"
											dir="ltr"
											class="text-left"
											placeholder="you@example.com"
											value={field.state.value}
											oninput={(e) => field.handleChange(e.currentTarget.value)}
											onblur={field.handleBlur}
											aria-invalid={field.state.meta.errors.length > 0}
										/>
										{#each field.state.meta.errors as error, i (i)}
											<p class="text-xs font-medium text-destructive">{error?.message}</p>
										{/each}
									</div>
								{/snippet}
							</form.Field>

							<form.Field name="notes">
								{#snippet children(field)}
									<div class="space-y-1.5 sm:col-span-2">
										<Label for="notes">ملاحظات <span class="text-muted-foreground">(اختياري)</span></Label>
										<Textarea
											id="notes"
											name="notes"
											placeholder="أي شيء تريد أن نعرفه قبل موعدك؟"
											value={field.state.value}
											oninput={(e) => field.handleChange(e.currentTarget.value)}
											onblur={field.handleBlur}
											aria-invalid={field.state.meta.errors.length > 0}
										/>
										{#each field.state.meta.errors as error, i (i)}
											<p class="text-xs font-medium text-destructive">{error?.message}</p>
										{/each}
									</div>
								{/snippet}
							</form.Field>

							<div class="sm:col-span-2">
								<Button
									type="submit"
									size="lg"
									class="w-full text-base shadow-lg"
									style="background: {brand}"
									disabled={booking.isPending}
								>
									{#if booking.isPending}
										<LoaderCircle class="h-5 w-5 animate-spin" />
										جارٍ تأكيد الحجز…
									{:else}
										<CalendarCheck class="h-5 w-5" />
										تأكيد الحجز
										{#if selectedService}
											· {money(selectedService.price, business.currency, i18n.locale)}
										{/if}
									{/if}
								</Button>
								<p class="mt-2.5 text-center text-xs text-muted-foreground">
									بالضغط على «تأكيد الحجز» سيصلك كود حجز فوري، وسنتواصل معك للتأكيد النهائي.
								</p>
							</div>
						</form>
					</Card>
				</div>

				<!-- sticky summary -->
				<aside class="lg:sticky lg:top-6">
					<Card class="glass overflow-hidden shadow-lg">
						<div class="p-5 text-white" style="background: linear-gradient(135deg, {brand}, color-mix(in oklab, {brand} 60%, #0f172a))">
							<p class="flex items-center gap-2 font-bold">
								<CalendarCheck class="h-5 w-5" /> ملخص الحجز
							</p>
							<p class="mt-1 text-sm text-white/85">{business.name}</p>
						</div>
						<div class="space-y-4 p-5 text-sm">
							<div class="flex items-start gap-3">
								<span class={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', selectedService ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground')}>
									{#if selectedService}<Check class="h-3.5 w-3.5" />{:else}<Sparkles class="h-3.5 w-3.5" />{/if}
								</span>
								<div>
									<p class="text-xs text-muted-foreground">الخدمة</p>
									<p class="font-bold">{selectedService?.name ?? 'لم تُختر بعد'}</p>
									{#if selectedService}
										<p class="text-xs text-muted-foreground">{selectedService.durationMin} دقيقة</p>
									{/if}
								</div>
							</div>
							<div class="flex items-start gap-3">
								<span class={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', selectedStaff ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground')}>
									{#if selectedStaff}<Check class="h-3.5 w-3.5" />{:else}<User class="h-3.5 w-3.5" />{/if}
								</span>
								<div>
									<p class="text-xs text-muted-foreground">الموظف</p>
									<p class="font-bold">{selectedStaff?.name ?? 'لم يُختر بعد'}</p>
									{#if selectedStaff?.title}
										<p class="text-xs text-muted-foreground">{selectedStaff.title}</p>
									{/if}
								</div>
							</div>
							<div class="flex items-start gap-3">
								<span class={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full', selectedSlot ? 'bg-emerald-500/15 text-emerald-600' : 'bg-muted text-muted-foreground')}>
									{#if selectedSlot}<Check class="h-3.5 w-3.5" />{:else}<Clock class="h-3.5 w-3.5" />{/if}
								</span>
								<div>
									<p class="text-xs text-muted-foreground">اليوم والوقت</p>
									<p class="font-bold">
										{#if date}{fmtDate(`${date}T12:00:00Z`, i18n.locale, 'UTC')}{/if}
										{#if selectedSlot}· {selectedSlot.label}{:else}<span class="text-muted-foreground"> — اختر وقتًا</span>{/if}
									</p>
								</div>
							</div>

							<div class="border-t border-dashed pt-4">
								<div class="flex items-center justify-between">
									<span class="text-muted-foreground">الإجمالي</span>
									<span class="text-xl font-black" style="color: {brand}">
										{selectedService
											? money(selectedService.price, business.currency, i18n.locale)
											: '—'}
									</span>
								</div>
								{#if business.phone}
									<a
										href="tel:{business.phone}"
										class="mt-3 flex items-center justify-center gap-2 rounded-xl bg-muted/70 px-3 py-2.5 font-semibold transition hover:bg-muted"
									>
										<Phone class="h-4 w-4" />
										<span dir="ltr">{business.phone}</span>
									</a>
								{/if}
								<p class="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
									تحتاج مساعدة؟ اسأل المساعد الذكي أسفل الشاشة، يرد فورًا على مدار الساعة.
								</p>
							</div>
						</div>
					</Card>
				</aside>
			</div>
		{/if}

		<footer class="mt-10 text-center text-xs text-muted-foreground">
			صفحة حجز مدعومة بـ <a href="/" class="font-bold text-primary hover:underline">موعد — Mawid AI</a>
		</footer>
	</main>

	<ChatWidget slug={business.slug} businessName={business.name} />
</div>
