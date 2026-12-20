<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import Briefcase from '@lucide/svelte/icons/briefcase';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import Check from '@lucide/svelte/icons/check';
	import Clock from '@lucide/svelte/icons/clock';
	import Dumbbell from '@lucide/svelte/icons/dumbbell';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import Link from '@lucide/svelte/icons/link';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Phone from '@lucide/svelte/icons/phone';
	import Rocket from '@lucide/svelte/icons/rocket';
	import Scissors from '@lucide/svelte/icons/scissors';
	import Bot from '@lucide/svelte/icons/bot';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Stethoscope from '@lucide/svelte/icons/stethoscope';
	import User from '@lucide/svelte/icons/user';
		import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import LocaleToggle from '#lib/components/LocaleToggle.svelte';
	import { cn, initials, slugify } from '#lib/utils.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Seed local state from a failed submission's values (initial render only).
	const initial = untrack(() => form?.values);
	let name = $state(initial?.name ?? '');
	let nameEn = $state(initial?.nameEn ?? '');
	let slug = $state(initial?.slug ?? '');
	let slugTouched = $state(!!initial?.slug);
	let type = $state(initial?.type ?? 'clinic');
	let city = $state(initial?.city ?? '');
	let phone = $state(initial?.phone ?? '');
	let submitting = $state(false);

	// Auto-suggest the booking slug from the English (or Arabic) name until edited.
	$effect(() => {
		if (!slugTouched) slug = slugify(nameEn || name);
	});

	const slugValid = $derived(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 3);
	const progress = $derived([
		{ done: name.trim().length >= 2, label: 'اسم المنشأة' },
		{ done: slugValid, label: 'رابط الحجز' },
		{ done: !!type, label: 'نوع المنشأة' },
		{ done: city.trim().length >= 2 && phone.trim().length >= 8, label: 'المدينة ورقم التواصل' }
	]);
	const doneCount = $derived(progress.filter((p) => p.done).length);

	const types = [
		{ value: 'clinic', label: 'عيادة طبية', hint: 'أسنان، جلدية، علاج طبيعي…', icon: Stethoscope },
		{ value: 'salon', label: 'صالون تجميل', hint: 'شعر، بشرة، عناية شخصية', icon: Scissors },
		{ value: 'consultant', label: 'مستشار', hint: 'أعمال، قانون، تسويق…', icon: Briefcase },
		{ value: 'coach', label: 'مدرب / كوتش', hint: 'لياقة، حياة، مهارات', icon: Dumbbell },
		{ value: 'other', label: 'أخرى', hint: 'أي خدمة بالحجز المسبق', icon: LayoutGrid }
	];
</script>

<svelte:head>
	<title>إعداد منشأتك — موعد | Mawid AI</title>
	<meta name="description" content="أكمل إعداد منشأتك في موعد واحصل على صفحة حجز جاهزة خلال دقيقتين." />
</svelte:head>

{#snippet fieldError(key: string)}
	{#if form?.errors?.[key]}
		<p class="flex items-center gap-1 text-xs font-medium text-destructive">
			<CircleAlert class="h-3.5 w-3.5 shrink-0" />
			{form.errors[key]}
		</p>
	{/if}
{/snippet}

{#snippet sectionHead(n: number, title: string, hint: string)}
	<div class="mb-5 flex items-start gap-3">
		<span
			class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground shadow-soft"
		>
			{n}
		</span>
		<div class="min-w-0 leading-tight">
			<h2 class="text-base font-bold sm:text-lg">{title}</h2>
			<p class="mt-0.5 text-[13px] leading-relaxed text-muted-foreground sm:text-sm">{hint}</p>
		</div>
	</div>
{/snippet}

<div class="mesh-bg min-h-dvh">
	<header
		class="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 pt-4 sm:px-6 sm:pt-5"
	>
		<Logo />
		<div class="flex shrink-0 items-center gap-1.5">
			<LocaleToggle />
			<ThemeToggle />
		</div>
	</header>

	<main class="mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-6 sm:pt-8">
		<!-- hero -->
		<section
			class="brand-panel animate-fade-up relative overflow-hidden rounded-[1.75rem] p-5 shadow-lift sm:rounded-[2rem] sm:p-8"
		>
			<div class="pattern-bg pointer-events-none absolute inset-0 opacity-50"></div>
			<div class="relative max-w-2xl">
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold ring-1 ring-white/20 backdrop-blur"
				>
					<Rocket class="h-4 w-4" />
					الخطوة الأخيرة قبل الانطلاق
				</span>
				<h1 class="mt-4 text-2xl font-bold leading-snug sm:text-4xl">
					أهلًا {data.user.name.split(' ')[0]}،<br />
					لنجهّز <span class="text-amber-300">منشأتك</span> في دقيقتين
				</h1>
				<p class="mt-2.5 text-sm leading-relaxed text-white/85 sm:mt-3 sm:text-base">
					أخبرنا عن منشأتك، وسننشئ لك فورًا صفحة حجز عامة، ساعات عمل افتراضية، وخدمات بداية يمكنك
					تعديلها في أي وقت من لوحة التحكم.
				</p>

				<!-- compact progress (mobile) -->
				<div class="mt-5 lg:hidden">
					<div class="flex items-center justify-between text-xs font-semibold">
						<span>اكتمال الإعداد</span>
						<span dir="ltr">{doneCount}/4</span>
					</div>
					<div class="mt-2 h-2 overflow-hidden rounded-full bg-white/20">
						<div
							class="h-full rounded-full bg-gradient-to-r rtl:bg-gradient-to-l from-emerald-300 to-amber-300 transition-all duration-500"
							style="width: {(doneCount / progress.length) * 100}%"
						></div>
					</div>
					<ul class="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
						{#each progress as item (item.label)}
							<li
								class={cn(
									'inline-flex items-center gap-1 rounded-full px-2.5 py-1 ring-1 backdrop-blur',
									item.done
										? 'bg-emerald-400/25 text-white ring-emerald-200/40'
										: 'bg-white/10 text-white/75 ring-white/20'
								)}
							>
								{#if item.done}<Check class="h-3 w-3" />{/if}
								{item.label}
							</li>
						{/each}
					</ul>
				</div>
			</div>
		</section>

		{#if form?.error}
			<p
				role="alert"
				class="animate-fade-up mt-5 flex items-start gap-2 rounded-3xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium leading-relaxed text-destructive sm:mt-6"
			>
				<CircleAlert class="mt-0.5 h-[18px] w-[18px] shrink-0" />
				<span class="min-w-0">{form.error}</span>
			</p>
		{/if}

		<div class="mt-6 grid items-start gap-5 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-6">
			<form
				method="POST"
				class="min-w-0 space-y-5 sm:space-y-6"
				use:enhance={() => {
					submitting = true;
					return async ({ update }) => {
						await update();
						submitting = false;
					};
				}}
			>
				<!-- 1) business identity -->
				<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
					{@render sectionHead(1, 'بيانات المنشأة', 'الاسم الذي سيظهر لعملائك في صفحة الحجز.')}
					<div class="grid gap-4 sm:grid-cols-2">
						<div class="space-y-1.5">
							<Label for="name">اسم المنشأة *</Label>
							<Input
								id="name"
								name="name"
								autocomplete="organization"
								placeholder="مثال: عيادات نور لطب الأسنان"
								bind:value={name}
								aria-invalid={!!form?.errors?.name}
								required
							/>
							{@render fieldError('name')}
						</div>
						<div class="space-y-1.5">
							<Label for="nameEn">
								الاسم بالإنجليزية <span class="text-muted-foreground">(اختياري)</span>
							</Label>
							<Input
								id="nameEn"
								name="nameEn"
								dir="ltr"
								class="text-left"
								placeholder="Noor Dental Clinics"
								bind:value={nameEn}
								aria-invalid={!!form?.errors?.nameEn}
							/>
							{@render fieldError('nameEn')}
						</div>
					</div>

					<div class="mt-6">
						<Label>نوع المنشأة *</Label>
						<div class="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
							{#each types as t (t.value)}
								{@const Icon = t.icon}
								{@const active = type === t.value}
								<label
									class={cn(
										'relative min-h-11 cursor-pointer rounded-3xl border-2 p-3.5 transition-all active:scale-[0.99] sm:p-4 sm:hover:-translate-y-0.5 sm:hover:shadow-lift',
										active ? 'border-primary bg-accent/60 shadow-soft' : 'border-border bg-card'
									)}
								>
									<input
										type="radio"
										name="type"
										value={t.value}
										bind:group={type}
										class="sr-only"
									/>
									{#if active}
										<span
											class="absolute end-2.5 top-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
										>
											<Check class="h-3 w-3" />
										</span>
									{/if}
									<span
										class={cn(
											'flex h-10 w-10 items-center justify-center rounded-2xl',
											active
												? 'bg-primary text-primary-foreground'
												: 'bg-accent text-accent-foreground'
										)}
									>
										<Icon class="h-5 w-5" />
									</span>
									<span class="mt-2.5 block font-bold leading-snug">{t.label}</span>
									<span class="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
										{t.hint}
									</span>
								</label>
							{/each}
						</div>
						{@render fieldError('type')}
					</div>
				</Card>

				<!-- 2) booking link -->
				<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
					{@render sectionHead(
						2,
						'رابط صفحة الحجز',
						'هذا الرابط الذي ستشاركه مع عملائك في واتساب وإنستجرام.'
					)}
					<div class="space-y-1.5">
						<Label for="slug">الرابط *</Label>
						<div
							class={cn(
								'flex min-h-11 items-center overflow-hidden rounded-2xl border bg-card transition focus-within:ring-2 focus-within:ring-ring',
								form?.errors?.slug ? 'border-destructive' : 'border-input'
							)}
							dir="ltr"
						>
							<span
								class="flex shrink-0 items-center gap-1.5 self-stretch bg-muted/70 px-2.5 text-xs text-muted-foreground sm:px-3 sm:text-sm"
							>
								<Link class="h-4 w-4 shrink-0" />
								mawid.app/book/
							</span>
							<input
								id="slug"
								name="slug"
								class="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground sm:text-sm"
								placeholder="noor-clinic"
								autocomplete="off"
								spellcheck="false"
								bind:value={slug}
								oninput={() => (slugTouched = true)}
								aria-invalid={!!form?.errors?.slug}
								required
							/>
							{#if slugValid}
								<span class="shrink-0 pe-3 text-emerald-600 dark:text-emerald-400">
									<Check class="h-5 w-5" />
								</span>
							{/if}
						</div>
						<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
							<p class="text-xs leading-relaxed text-muted-foreground">
								حروف إنجليزية صغيرة وأرقام وشرطات فقط.
								{#if slugTouched}
									<button
										type="button"
										class="inline-flex min-h-11 items-center gap-1 font-bold text-primary hover:underline sm:min-h-0"
										onclick={() => (slugTouched = false)}
									>
										<RefreshCw class="h-3.5 w-3.5" />
										اقتراح تلقائي من الاسم
									</button>
								{/if}
							</p>
							{@render fieldError('slug')}
						</div>
					</div>
				</Card>

				<!-- 3) contact -->
				<Card class="animate-fade-up rounded-3xl p-4 shadow-soft sm:p-6">
					{@render sectionHead(
						3,
						'التواصل والموقع',
						'سيظهر رقمك لعملائك، وسنستخدمه أيضًا لتذكيرات واتساب.'
					)}
					<div class="grid gap-4 sm:grid-cols-2">
						<div class="space-y-1.5">
							<Label for="city">المدينة *</Label>
							<div class="relative">
								<MapPin
									class="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id="city"
									name="city"
									autocomplete="address-level2"
									class="ps-11"
									placeholder="مثال: القاهرة — مدينة نصر"
									bind:value={city}
									aria-invalid={!!form?.errors?.city}
									required
								/>
							</div>
							{@render fieldError('city')}
						</div>
						<div class="space-y-1.5">
							<Label for="phone">رقم الهاتف / واتساب *</Label>
							<div class="relative">
								<Phone
									class="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id="phone"
									name="phone"
									type="tel"
									inputmode="tel"
									autocomplete="tel"
									dir="ltr"
									class="ps-11 text-left"
									placeholder="0100 123 4567"
									bind:value={phone}
									aria-invalid={!!form?.errors?.phone}
									required
								/>
							</div>
							{@render fieldError('phone')}
						</div>
					</div>
				</Card>

				<Button
					type="submit"
					size="lg"
					class="min-h-12 w-full rounded-2xl text-base shadow-lift"
					disabled={submitting}
				>
					{#if submitting}
						<LoaderCircle class="h-5 w-5 animate-spin" />
						جارٍ تجهيز منشأتك…
					{:else}
						<Rocket class="h-5 w-5" />
						إنشاء المنشأة والانطلاق
					{/if}
				</Button>
				<p class="text-center text-xs leading-relaxed text-muted-foreground">
					يمكنك تعديل كل شيء لاحقًا من الإعدادات — الاسم، الخدمات، ساعات العمل، والفريق.
				</p>
			</form>

			<!-- side: progress + preview + what we set up -->
			<aside class="space-y-5 lg:sticky lg:top-6">
				<Card class="glass hidden rounded-3xl p-5 shadow-soft lg:block">
					<div class="flex items-center justify-between">
						<p class="font-display font-bold">اكتمال الإعداد</p>
						<span class="text-sm font-black text-primary" dir="ltr">{doneCount}/4</span>
					</div>
					<div class="mt-3 h-2 overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full bg-gradient-to-r rtl:bg-gradient-to-l from-emerald-500 to-amber-400 transition-all duration-500"
							style="width: {(doneCount / progress.length) * 100}%"
						></div>
					</div>
					<ul class="mt-4 space-y-2.5 text-sm">
						{#each progress as item (item.label)}
							<li class="flex items-center gap-2.5">
								<span
									class={cn(
										'flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition',
										item.done
											? 'bg-emerald-500 text-white'
											: 'border-2 border-border text-transparent'
									)}
								>
									<Check class="h-3 w-3" />
								</span>
								<span class={item.done ? 'font-semibold' : 'text-muted-foreground'}>
									{item.label}
								</span>
							</li>
						{/each}
					</ul>
				</Card>

				<!-- live preview -->
				<Card class="overflow-hidden rounded-3xl shadow-soft">
					<div class="brand-panel relative overflow-hidden p-5">
						<div class="pattern-bg pointer-events-none absolute inset-0 opacity-50"></div>
						<p class="relative text-xs font-semibold text-white/80">معاينة صفحة الحجز</p>
						<div class="relative mt-3 flex items-center gap-3">
							<span
								class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/20 font-display text-lg font-bold ring-1 ring-white/25 backdrop-blur"
								aria-hidden="true"
							>
								{name.trim() ? initials(name) : 'م'}
							</span>
							<div class="min-w-0">
								<p class="truncate font-display font-bold">{name.trim() || 'اسم منشأتك'}</p>
								<p class="truncate text-xs text-white/80">
									{city.trim() || 'المدينة'}{phone.trim() ? ` · ${phone.trim()}` : ''}
								</p>
							</div>
						</div>
					</div>
					<div class="p-4">
						<p
							class="truncate rounded-2xl bg-muted/70 px-3 py-2.5 text-center font-mono text-xs"
							dir="ltr"
						>
							mawid.app/book/<span class="font-bold text-primary">{slug || 'your-business'}</span>
						</p>
						<p
							class="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"
						>
							<CalendarCheck class="h-4 w-4 shrink-0 text-primary" />
							عملاؤك سيحجزون من هذا الرابط مباشرة
						</p>
					</div>
				</Card>

				<Card class="rounded-3xl p-5 shadow-soft">
					<p class="flex items-center gap-2 font-display font-bold">
						<ListChecks class="h-5 w-5 text-primary" />
						ماذا سنجهّز لك تلقائيًا؟
					</p>
					<ul class="mt-4 space-y-3.5 text-sm">
						<li class="flex items-start gap-3">
							<Clock class="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" />
							<span>
								<span class="font-semibold">ساعات عمل جاهزة</span>
								<span class="block leading-relaxed text-muted-foreground">
									السبت–الخميس ١٠ صباحًا–١٠ مساءً، والجمعة إجازة.
								</span>
							</span>
						</li>
						<li class="flex items-start gap-3">
							<LayoutGrid class="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" />
							<span>
								<span class="font-semibold">خدمتا بداية</span>
								<span class="block leading-relaxed text-muted-foreground">
									مناسبتان لنوع منشأتك، عدّلهما أو احذفهما لاحقًا.
								</span>
							</span>
						</li>
						<li class="flex items-start gap-3">
							<User class="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" />
							<span>
								<span class="font-semibold">أنت أول موظف قابل للحجز</span>
								<span class="block leading-relaxed text-muted-foreground">
									وأضف باقي فريقك من لوحة التحكم متى شئت.
								</span>
							</span>
						</li>
						<li class="flex items-start gap-3">
							<Bot class="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" />
							<span>
								<span class="font-semibold">صفحة حجز + مساعد ذكي</span>
								<span class="block leading-relaxed text-muted-foreground">
									يستقبل عملاءك ويرد عليهم على مدار الساعة.
								</span>
							</span>
						</li>
					</ul>
				</Card>
			</aside>
		</div>
	</main>
</div>
