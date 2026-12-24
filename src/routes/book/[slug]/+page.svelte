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
	import Banknote from '@lucide/svelte/icons/banknote';
	import Bot from '@lucide/svelte/icons/bot';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Ticket from '@lucide/svelte/icons/ticket';
	import User from '@lucide/svelte/icons/user';
		import { Button } from '#lib/components/ui/button/index.ts';
	import { DEFAULT_BRAND_COLOR } from '#lib/shared/brand.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { Skeleton } from '#lib/components/ui/skeleton/index.ts';
	import Logo from '#lib/features/brand/Logo.svelte';
	import ThemeToggle from '#lib/features/brand/ThemeToggle.svelte';
	import LocaleToggle from '#lib/features/brand/LocaleToggle.svelte';
	import ChatWidget from '#lib/features/chat/ChatWidget.svelte';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { cn, initials } from '#lib/utils.ts';
	import { fmtDate, fmtTime, money } from '#lib/shared/format.ts';
	import { rpc } from '#lib/rpc-client.ts';
	import Seo from '#lib/features/seo/Seo.svelte';
	import { BOOKING_OG_IMAGE, SITE_URL } from '#lib/shared/seo.ts';
	import { ORPCError } from '@orpc/client';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const business = $derived(data.business);
	const brand = $derived(business.brandColor || DEFAULT_BRAND_COLOR);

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
		queryFn: async (): Promise<Slot[]> =>
			(await rpc.public.availability({ slug: business.slug, serviceId, staffId, date })).slots,
		enabled: !!serviceId && !!staffId && !!date
	}));
	const slots = $derived(slotsQuery.data ?? []);
	const availableCount = $derived(slots.filter((s) => s.available).length);

	/* ---------------- booking mutation ---------------- */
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

	// One idempotency key per attempt: retrying the exact same payload
	// (timeout, double-tap, flaky network) reuses the key so the server
	// replays the original booking; any payload change mints a new key.
	let attempt: { key: string; payloadJson: string } | null = null;

	const booking = createMutation(() => ({
		mutationFn: (payload: BookingPayload) => {
			const payloadJson = JSON.stringify(payload);
			if (!attempt || attempt.payloadJson !== payloadJson)
				attempt = { key: crypto.randomUUID(), payloadJson };
			return rpc.public.createBooking({
				slug: business.slug,
				...payload,
				idempotencyKey: attempt.key
			});
		},
		onSuccess: (result) => {
			attempt = null;
			success = result;
			toast.success('تم استلام حجزك بنجاح');
			window.scrollTo({ top: 0, behavior: 'smooth' });
		},
		onError: (err) => {
			if (err instanceof ORPCError && (err.code === 'CONFLICT' || err.status === 409)) {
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

<Seo
	title={`احجز موعدك — ${business.name} | موعد`}
	description={business.description ||
		`احجز موعدك أونلاين في ${business.name} خلال أقل من دقيقة — اختر الخدمة والوقت المتاح واحجز فورًا بدون حساب.`}
	path={`/book/${business.slug}`}
	image={BOOKING_OG_IMAGE}
	imageAlt={`صفحة حجز ${business.name} على موعد`}
	schema={{
		'@type':
			business.type === 'clinic'
				? 'MedicalClinic'
				: business.type === 'salon'
					? 'HealthAndBeautyBusiness'
					: 'LocalBusiness',
		'@id': `${SITE_URL}/book/${business.slug}#business`,
		name: business.name,
		...(business.nameEn ? { alternateName: business.nameEn } : {}),
		...(business.description ? { description: business.description } : {}),
		url: `${SITE_URL}/book/${business.slug}`,
		...(business.phone ? { telephone: business.phone } : {}),
		...(business.email ? { email: business.email } : {}),
		...(business.city || business.address
			? {
					address: {
						'@type': 'PostalAddress',
						...(business.address ? { streetAddress: business.address } : {}),
						...(business.city ? { addressLocality: business.city } : {})
					}
				}
			: {}),
		makesOffer: data.services.map((svc) => ({
			'@type': 'Offer',
			price: svc.price,
			priceCurrency: business.currency,
			itemOffered: { '@type': 'Service', name: svc.name }
		})),
		potentialAction: {
			'@type': 'ReserveAction',
			target: `${SITE_URL}/book/${business.slug}`
		}
	}}
/>

{#snippet stepHeader(n: number, title: string, hint: string, done: boolean)}
	<div class="mb-4 flex items-start gap-3">
		<span
			class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white shadow-soft"
			style="background: var(--brand)"
		>
			{#if done}<Check class="h-[18px] w-[18px]" />{:else}{n}{/if}
		</span>
		<div class="min-w-0 leading-tight">
			<h2 class="text-base font-bold sm:text-lg">{title}</h2>
			<p class="mt-0.5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">{hint}</p>
		</div>
	</div>
{/snippet}

<div class="brand-scope mesh-bg min-h-dvh" style="--brand-user: {brand}">
	<!-- top bar -->
	<header
		class="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 pt-4 sm:px-6 sm:pt-5"
	>
		<Logo />
		<div class="flex shrink-0 items-center gap-1.5">
			<LocaleToggle />
			<ThemeToggle />
		</div>
	</header>

	<main class="mx-auto w-full max-w-6xl px-4 pb-36 pt-4 sm:px-6 sm:pt-6 lg:pb-16">
		<!-- business hero: compact on mobile so services stay near the fold -->
		<section
			class="brand-panel animate-fade-up relative overflow-hidden rounded-[1.75rem] p-5 shadow-lift sm:rounded-[2rem] sm:p-8"
		>
			<div class="pattern-bg pointer-events-none absolute inset-0 opacity-40"></div>
			<div
				class="pointer-events-none absolute -end-16 -top-24 h-56 w-56 rounded-full bg-white/15 blur-2xl"
			></div>
			<div class="relative flex items-start gap-3.5 sm:items-center sm:gap-5">
				<span
					class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/20 font-display text-xl font-bold shadow-inner ring-1 ring-white/25 backdrop-blur sm:h-20 sm:w-20 sm:rounded-3xl sm:text-3xl"
					aria-hidden="true"
				>
					{initials(business.name)}
				</span>
				<div class="min-w-0 flex-1">
					<div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
						<h1 class="text-xl font-bold leading-tight sm:text-3xl">{business.name}</h1>
						<span
							class="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur sm:text-xs"
						>
							{typeLabels[business.type] ?? 'خدمات'}
						</span>
					</div>
					{#if business.nameEn}
						<p class="mt-0.5 text-[13px] text-white/80 sm:text-sm" dir="ltr" style="text-align: start">
							{business.nameEn}
						</p>
					{/if}
					{#if business.description}
						<p
							class="mt-1.5 line-clamp-2 max-w-2xl text-[13px] leading-relaxed text-white/90 sm:mt-2 sm:line-clamp-none sm:text-sm"
						>
							{business.description}
						</p>
					{/if}
				</div>
			</div>
			<div class="relative mt-4 flex flex-wrap gap-1.5 text-xs sm:mt-5 sm:gap-2 sm:text-sm">
				{#if business.city || business.address}
					<span
						class="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 backdrop-blur"
					>
						<MapPin class="h-4 w-4 shrink-0" />
						<span class="min-w-0">{[business.city, business.address].filter(Boolean).join(' — ')}</span>
					</span>
				{/if}
				{#if business.phone}
					<a
						href="tel:{business.phone}"
						class="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 backdrop-blur transition hover:bg-black/30"
					>
						<Phone class="h-4 w-4 shrink-0" />
						<span dir="ltr">{business.phone}</span>
					</a>
				{/if}
				<span
					class="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-black/20 px-3 py-1.5 backdrop-blur"
				>
					<CalendarCheck class="h-4 w-4 shrink-0" />
					حجز أونلاين في أقل من دقيقة
				</span>
			</div>
		</section>

		{#if success}
			<!-- success screen -->
			<section class="animate-fade-up mx-auto mt-6 max-w-2xl sm:mt-8">
				<Card class="overflow-hidden rounded-3xl text-center shadow-lift">
					<div class="p-6 sm:p-10">
						<span
							class="mx-auto flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-primary/15 text-primary sm:h-20 sm:w-20"
						>
							<CircleCheck class="h-10 w-10 sm:h-11 sm:w-11" />
						</span>
						<h2 class="mt-5 text-2xl font-bold sm:text-3xl">تم استلام حجزك بنجاح!</h2>
						<p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
							شكرًا لثقتك بـ{business.name}. احتفظ بكود الحجز التالي، وسنتواصل معك قريبًا لتأكيد
							الموعد.
						</p>

						<div
							class="mx-auto mt-7 max-w-sm rounded-3xl border-2 border-dashed bg-muted/40 p-5"
							style="border-color: var(--brand)"
						>
							<p
								class="flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground"
							>
								<Ticket class="h-4 w-4" /> كود الحجز
							</p>
							<p class="mt-1 break-all font-display text-3xl font-bold tracking-widest sm:text-4xl" dir="ltr">
								{success.referenceCode}
							</p>
							<Button variant="ghost" size="sm" class="mt-2 min-h-11" onclick={copyCode}>
								<Copy class="h-4 w-4" /> نسخ الكود
							</Button>
						</div>

						<dl class="mx-auto mt-7 grid max-w-md gap-2.5 text-start text-sm">
							{#if selectedService}
								<div
									class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3"
								>
									<dt class="flex items-center gap-1.5 text-muted-foreground">
										<LayoutGrid class="h-4 w-4" /> الخدمة
									</dt>
									<dd class="min-w-0 text-end font-bold">{selectedService.name}</dd>
								</div>
							{/if}
							{#if selectedStaff}
								<div
									class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3"
								>
									<dt class="flex items-center gap-1.5 text-muted-foreground">
										<User class="h-4 w-4" /> مع
									</dt>
									<dd class="min-w-0 text-end font-bold">{selectedStaff.name}</dd>
								</div>
							{/if}
							<div class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3">
								<dt class="flex items-center gap-1.5 text-muted-foreground">
									<Clock class="h-4 w-4" /> الموعد
								</dt>
								<dd class="min-w-0 text-end font-bold">
									{fmtDate(success.startsAt, i18n.locale, business.timezone)} ·
									{fmtTime(success.startsAt, i18n.locale, business.timezone)}
								</dd>
							</div>
							{#if selectedService}
								<div
									class="flex items-center justify-between gap-4 rounded-2xl bg-muted/60 px-4 py-3"
								>
									<dt class="flex items-center gap-1.5 text-muted-foreground">
										<Banknote class="h-4 w-4" /> الإجمالي
									</dt>
									<dd class="font-bold">
										{money(selectedService.price, business.currency, i18n.locale)}
									</dd>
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
									class="min-h-12 w-full bg-primary text-primary-foreground hover:brightness-110 sm:w-auto"
								>
									<MessageCircle class="h-5 w-5" />
									تأكيد عبر واتساب
								</Button>
							{/if}
							<Button variant="outline" size="lg" class="min-h-12 w-full sm:w-auto" onclick={resetAll}>
								<CalendarCheck class="h-5 w-5" />
								احجز موعدًا آخر
							</Button>
						</div>
					</div>
				</Card>
			</section>
		{:else}
			<!-- step indicator -->
			<ol class="animate-fade-up mx-auto mt-6 flex max-w-xl items-start px-1" aria-label="خطوات الحجز">
				{#each ['الخدمة', 'الموظف', 'اليوم والوقت', 'بياناتك'] as label, i (label)}
					{@const done = stepsDone[i]}
					{@const current = !done && (i === 0 || stepsDone[i - 1])}
					{#if i > 0}
						<li
							aria-hidden="true"
							class={cn(
								'mx-1 mt-[1.125rem] h-0.5 min-w-3 flex-1 rounded-full sm:mx-2',
								stepsDone[i - 1] ? 'bg-primary' : 'bg-border'
							)}
						></li>
					{/if}
					<li class="flex w-14 shrink-0 flex-col items-center gap-1.5 text-center sm:w-20">
						<span
							class={cn(
								'flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold transition',
								done
									? 'bg-primary text-primary-foreground'
									: current
										? 'text-white shadow-lift ring-4 ring-primary/15'
										: 'border-2 border-border bg-card text-muted-foreground'
							)}
							style={current ? `background: var(--brand)` : ''}
							aria-current={current ? 'step' : undefined}
						>
							{#if done}<Check class="h-[18px] w-[18px]" />{:else}{i + 1}{/if}
						</span>
						<span
							class={cn(
								'text-[11px] font-semibold leading-tight sm:text-xs',
								done || current ? 'text-foreground' : 'text-muted-foreground'
							)}
						>
							{label}
						</span>
					</li>
				{/each}
			</ol>

			<div class="mt-6 grid items-start gap-5 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
				<!-- flow -->
				<div class="min-w-0 space-y-5 sm:space-y-6">
					<!-- 1) service -->
					<section id="step-service" class="scroll-mt-6">
						<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
							{@render stepHeader(1, 'اختر الخدمة', 'اختر الخدمة', stepsDone[0])}
							{#if data.services.length === 0}
								<p
									class="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground"
								>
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
												'group relative min-h-11 rounded-3xl border-2 p-4 text-start transition-all active:scale-[0.99] sm:hover:-translate-y-0.5 sm:hover:shadow-lift',
												active ? 'bg-accent/60 shadow-soft' : 'border-border bg-card'
											)}
											style={active ? `border-color: ${service.color || brand}` : ''}
										>
											<span
												class="absolute end-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-white transition"
												style="background: {active
													? service.color || brand
													: 'transparent'}; border: 2px solid {active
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
												<span
													class="mt-1 block text-sm leading-relaxed text-muted-foreground"
												>
													{service.description}
												</span>
											{/if}
											<span class="mt-3 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
												<span
													class="inline-flex min-h-7 items-center gap-1 rounded-full bg-muted px-2.5 py-1"
												>
													<Clock class="h-3.5 w-3.5" />
													{service.durationMin} دقيقة
												</span>
												<span
													class="inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 py-1 text-white"
													style="background: color-mix(in srgb, {service.color || brand} 72%, black)"
												>
													<Banknote class="h-3.5 w-3.5" />
													{money(service.price, business.currency, i18n.locale)}
												</span>
											</span>
										</button>
									{/each}
								</div>
							{/if}
						</Card>
					</section>

					<!-- 2) staff -->
					<section id="step-staff" class="scroll-mt-6">
						<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
							{@render stepHeader(2, 'اختر الموظف', 'اختر الموظف', stepsDone[1])}
							{#if data.staff.length === 0}
								<p
									class="rounded-2xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground"
								>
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
												'relative flex min-h-11 items-center gap-3 rounded-3xl border-2 p-4 text-start transition-all active:scale-[0.99] sm:items-start sm:hover:-translate-y-0.5 sm:hover:shadow-lift',
												active ? 'bg-accent/60 shadow-soft' : 'border-border bg-card'
											)}
											style={active ? `border-color: ${member.color || brand}` : ''}
										>
											<Avatar
												name={member.name}
												color={member.color || brand}
												class="h-12 w-12 shrink-0 text-sm"
											/>
											<span class="min-w-0 flex-1">
												<span class="block font-bold leading-snug">{member.name}</span>
												{#if member.title}
													<span class="mt-0.5 block text-sm text-muted-foreground">
														{member.title}
													</span>
												{/if}
												{#if member.bio}
													<span
														class="mt-1 line-clamp-2 block text-xs leading-relaxed text-muted-foreground sm:line-clamp-none"
													>
														{member.bio}
													</span>
												{/if}
											</span>
											<span
												class="flex h-6 w-6 shrink-0 items-center justify-center self-start rounded-full text-white transition"
												style="background: {active
													? member.color || brand
													: 'transparent'}; border: 2px solid {active
													? 'transparent'
													: 'var(--border)'}"
											>
												{#if active}<Check class="h-3.5 w-3.5" />{/if}
											</span>
										</button>
									{/each}
								</div>
							{/if}
						</Card>
					</section>

					<!-- 3) date & time -->
					<section id="step-time" class="scroll-mt-6">
						<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
							{@render stepHeader(
								3,
								'اختر اليوم والوقت',
								'',
								stepsDone[2]
							)}

							<div
								class="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-1 sm:px-1"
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
											'flex min-h-[4.75rem] w-16 shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-3xl border-2 px-2 py-3 transition-all active:scale-[0.97] sm:hover:-translate-y-0.5',
											active
												? 'text-white shadow-lift'
												: 'border-border bg-card hover:border-primary/40'
										)}
										style={active ? `background: var(--brand); border-color: var(--brand)` : ''}
									>
										<span
											class={cn(
												'text-xs font-semibold',
												active ? 'text-white/85' : 'text-muted-foreground'
											)}
										>
											{day.isToday ? 'اليوم' : day.weekday}
										</span>
										<span class="font-display text-xl font-bold leading-none">{day.dayNum}</span>
										<span
											class={cn(
												'text-[11px]',
												active ? 'text-white/85' : 'text-muted-foreground'
											)}
										>
											{day.month}
										</span>
									</button>
								{/each}
							</div>

							<div class="mt-5">
								{#if !selectedService || !selectedStaff}
									<div
										class="flex flex-col items-center gap-2 rounded-3xl border border-dashed px-4 py-8 text-center"
									>
										<CalendarDays class="h-8 w-8 text-muted-foreground/60" />
										<p class="text-sm leading-relaxed text-muted-foreground">
											اختر الخدمة والموظف أولًا.
										</p>
									</div>
								{:else if slotsQuery.isPending || slotsQuery.isFetching}
									<div
										class="grid grid-cols-3 gap-2 min-[420px]:grid-cols-4 md:grid-cols-5"
										aria-busy="true"
									>
										{#each Array(10) as _, i (i)}
											<Skeleton class="h-11 rounded-2xl" />
										{/each}
									</div>
									<p class="mt-3 text-center text-xs text-muted-foreground">
										جارٍ تحميل المواعيد المتاحة…
									</p>
								{:else if slotsQuery.isError}
									<div class="rounded-3xl bg-destructive/10 px-4 py-6 text-center">
										<p class="text-sm font-semibold text-destructive">
											تعذّر تحميل المواعيد المتاحة.
										</p>
										<Button
											variant="outline"
											size="sm"
											class="mt-3 min-h-11"
											onclick={() => slotsQuery.refetch()}
										>
											حاول مرة أخرى
										</Button>
									</div>
								{:else if slots.length === 0 || availableCount === 0}
									<div
										class="flex flex-col items-center gap-2 rounded-3xl bg-muted/60 px-4 py-8 text-center"
									>
										<CalendarDays class="h-8 w-8 text-muted-foreground/60" />
										<p class="font-semibold">لا توجد مواعيد متاحة في هذا اليوم</p>
										<p class="text-sm leading-relaxed text-muted-foreground">
											جرّب يومًا آخر.
										</p>
									</div>
								{:else}
									<p class="mb-3 text-sm text-muted-foreground">
										<span class="font-bold text-foreground">{availableCount}</span> موعد متاح
										{date ? `يوم ${fmtDate(`${date}T12:00:00Z`, i18n.locale, 'UTC')}` : ''}
									</p>
									<div class="grid grid-cols-3 gap-2 min-[420px]:grid-cols-4 md:grid-cols-5">
										{#each slots as slot (slot.startMin)}
											{@const active = selectedSlot?.startMin === slot.startMin}
											<button
												type="button"
												disabled={!slot.available}
												onclick={() => (selectedSlot = slot)}
												aria-pressed={active}
												class={cn(
													'flex min-h-11 items-center justify-center gap-1 rounded-2xl border-2 px-1 text-sm font-bold transition-all active:scale-[0.97]',
													active
														? 'text-white shadow-lift'
														: slot.available
															? 'border-border bg-card hover:border-primary/50 sm:hover:-translate-y-0.5 sm:hover:shadow-soft'
															: 'cursor-not-allowed border-transparent bg-muted/60 text-muted-foreground/50 line-through'
												)}
												style={active ? `background: var(--brand); border-color: var(--brand)` : ''}
											>
												{#if active}<Check class="h-4 w-4 shrink-0" />{/if}
												{slot.label}
											</button>
										{/each}
									</div>
								{/if}
							</div>
						</Card>
					</section>

					<!-- 4) client details -->
					<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
						{@render stepHeader(4, 'بياناتك', '', false)}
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
										<Label for="clientEmail">
											البريد الإلكتروني <span class="text-muted-foreground">(اختياري)</span>
										</Label>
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
										<Label for="notes">
											ملاحظات <span class="text-muted-foreground">(اختياري)</span>
										</Label>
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

							<div class="hidden sm:col-span-2 lg:block">
								<Button
									type="submit"
									size="lg"
									class="min-h-12 w-full text-base shadow-lift"
									style="background: var(--brand)"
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
									سيصلك كود الحجز فور التأكيد.
								</p>
							</div>
						</form>
					</Card>
				</div>

				<!-- sticky summary (desktop) -->
				<aside class="hidden lg:sticky lg:top-6 lg:block">
					<Card class="glass overflow-hidden rounded-3xl shadow-lift">
						<div
							class="brand-panel relative overflow-hidden p-5"
						>
							<div class="pattern-bg pointer-events-none absolute inset-0 opacity-40"></div>
							<p class="relative flex items-center gap-2 font-display font-bold">
								<CalendarCheck class="h-5 w-5" /> ملخص الحجز
							</p>
							<p class="relative mt-1 text-sm text-white/85">{business.name}</p>
						</div>
						<div class="space-y-4 p-5 text-sm">
							<div class="flex items-start gap-3">
								<span
									class={cn(
										'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
										selectedService
											? 'bg-primary/15 text-primary'
											: 'bg-muted text-muted-foreground'
									)}
								>
									{#if selectedService}<Check class="h-[18px] w-[18px]" />{:else}<LayoutGrid
											class="h-[18px] w-[18px]"
										/>{/if}
								</span>
								<div class="min-w-0">
									<p class="text-xs text-muted-foreground">الخدمة</p>
									<p class="font-bold">{selectedService?.name ?? 'لم تُختر بعد'}</p>
									{#if selectedService}
										<p class="text-xs text-muted-foreground">
											{selectedService.durationMin} دقيقة
										</p>
									{/if}
								</div>
							</div>
							<div class="flex items-start gap-3">
								<span
									class={cn(
										'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
										selectedStaff
											? 'bg-primary/15 text-primary'
											: 'bg-muted text-muted-foreground'
									)}
								>
									{#if selectedStaff}<Check class="h-[18px] w-[18px]" />{:else}<User
											class="h-[18px] w-[18px]"
										/>{/if}
								</span>
								<div class="min-w-0">
									<p class="text-xs text-muted-foreground">الموظف</p>
									<p class="font-bold">{selectedStaff?.name ?? 'لم يُختر بعد'}</p>
									{#if selectedStaff?.title}
										<p class="text-xs text-muted-foreground">{selectedStaff.title}</p>
									{/if}
								</div>
							</div>
							<div class="flex items-start gap-3">
								<span
									class={cn(
										'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
										selectedSlot
											? 'bg-primary/15 text-primary'
											: 'bg-muted text-muted-foreground'
									)}
								>
									{#if selectedSlot}<Check class="h-[18px] w-[18px]" />{:else}<Clock
											class="h-[18px] w-[18px]"
										/>{/if}
								</span>
								<div class="min-w-0">
									<p class="text-xs text-muted-foreground">اليوم والوقت</p>
									<p class="font-bold">
										{#if date}{fmtDate(`${date}T12:00:00Z`, i18n.locale, 'UTC')}{/if}
										{#if selectedSlot}· {selectedSlot.label}{:else}<span
												class="font-medium text-muted-foreground"
											>
												— اختر وقتًا</span
											>{/if}
									</p>
								</div>
							</div>

							<div class="border-t border-dashed pt-4">
								<div class="flex items-center justify-between gap-3">
									<span class="flex items-center gap-1.5 text-muted-foreground">
										<Banknote class="h-[18px] w-[18px]" /> الإجمالي
									</span>
									<span class="font-display text-xl font-bold" style="color: var(--brand)">
										{selectedService
											? money(selectedService.price, business.currency, i18n.locale)
											: '—'}
									</span>
								</div>
								{#if business.phone}
									<a
										href="tel:{business.phone}"
										class="mt-3 flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-muted/70 px-3 py-2.5 font-semibold transition hover:bg-muted"
									>
										<Phone class="h-[18px] w-[18px]" />
										<span dir="ltr">{business.phone}</span>
									</a>
								{/if}
								<p
									class="mt-3 flex items-start justify-center gap-1.5 text-center text-xs leading-relaxed text-muted-foreground"
								>
									<Bot class="mt-0.5 h-4 w-4 shrink-0" />
									تحتاج مساعدة؟ اسأل المساعد الذكي أسفل الشاشة، يرد فورًا على مدار الساعة.
								</p>
							</div>
						</div>
					</Card>
				</aside>
			</div>

			<!-- sticky confirm bar (mobile / tablet) -->
			<div
				class="glass fixed inset-x-0 bottom-0 z-40 border-t shadow-lift lg:hidden"
				style="padding-bottom: env(safe-area-inset-bottom)"
			>
				<div class="mx-auto flex w-full max-w-6xl items-center gap-3 px-4 py-3 sm:px-6">
					<div class="min-w-0 flex-1 leading-tight">
						<p class="truncate text-sm font-bold">
							{selectedService?.name ?? 'ابدأ باختيار الخدمة'}
						</p>
						<p class="mt-0.5 truncate text-xs text-muted-foreground">
							{#if selectedStaff}{selectedStaff.name}{/if}
							{#if selectedSlot}· {fmtDate(`${date}T12:00:00Z`, i18n.locale, 'UTC')} · {selectedSlot.label}{:else if selectedStaff}· اختر اليوم والوقت{:else if selectedService}· اختر الموظف{/if}
						</p>
						{#if selectedService}
							<p class="mt-0.5 font-display text-sm font-bold" style="color: var(--brand)">
								{money(selectedService.price, business.currency, i18n.locale)}
							</p>
						{/if}
					</div>
					<Button
						type="button"
						size="lg"
						class="min-h-12 shrink-0 rounded-2xl px-5 text-base shadow-lift"
						style="background: var(--brand)"
						disabled={booking.isPending}
						onclick={submitBooking}
					>
						{#if booking.isPending}
							<LoaderCircle class="h-5 w-5 animate-spin" />
							جارٍ التأكيد…
						{:else}
							<CalendarCheck class="h-5 w-5" />
							{!selectedService
								? 'اختر الخدمة'
								: !selectedStaff
									? 'اختر الموظف'
									: !selectedSlot
										? 'اختر الوقت'
										: 'تأكيد الحجز'}
						{/if}
					</Button>
				</div>
			</div>
		{/if}

		<footer class="mt-10 text-center text-xs text-muted-foreground">
			صفحة حجز مدعومة بـ <a href="/" class="font-bold text-primary hover:underline">موعد — Mawid AI</a>
		</footer>
	</main>

	<ChatWidget slug={business.slug} businessName={business.name} />
</div>
