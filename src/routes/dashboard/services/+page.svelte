<script lang="ts">
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { rpc } from '#lib/rpc-client.ts';
	import { invalidateAll } from '$app/navigation';
	import { createForm } from '@tanstack/svelte-form';
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import { toastEnhance } from '#lib/features/forms/toast-enhance.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { money } from '#lib/shared/format.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Clock from '@lucide/svelte/icons/clock';
	import Users from '@lucide/svelte/icons/users';
	import CalendarClock from '@lucide/svelte/icons/calendar-clock';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/x';
	import Scissors from '@lucide/svelte/icons/scissors';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Wallet from '@lucide/svelte/icons/wallet';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import Power from '@lucide/svelte/icons/power';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const currency = $derived(data.business?.currency ?? 'EGP');

	/* Toast on enhanced form actions; keep values on failure. */

	/* ---------------- Service create / edit (TanStack Form) ---------------- */
	const serviceSchema = z.object({
		name: z.string().trim().min(2, 'اسم الخدمة قصير جدًا').max(80),
		nameEn: z.string().trim().max(80),
		description: z.string().trim().max(500),
		durationMin: z.number().int().min(5, 'المدة لا تقل عن 5 دقائق').max(480, 'المدة طويلة جدًا'),
		price: z.number().min(0, 'السعر لا يكون سالبًا').max(1_000_000),
		color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'لون غير صالح')
	});
	type ServiceValues = z.infer<typeof serviceSchema>;
	const emptyService: ServiceValues = {
		name: '',
		nameEn: '',
		description: '',
		durationMin: 30,
		price: 0,
		color: '#0d9488'
	};

	let editingId = $state<string | null>(null);
	let editingVersion = $state<number | undefined>(undefined);
	// Per-intent idempotency key: rotated on any edit, kept across a
	// lost-response retry so the server replays instead of duplicating.
	let serviceKey = $state(crypto.randomUUID());
	let panelOpen = $state(false);

	const serviceForm = createForm(() => ({
		defaultValues: emptyService,
		validators: { onChange: serviceSchema, onSubmit: serviceSchema },
		onSubmit: async ({ value }) => {
			try {
				const { message } = await rpc.dashboard.saveService({
					...value,
					id: editingId ?? undefined,
					idempotencyKey: serviceKey,
					expectedVersion: editingVersion
				});
				toast.success(message);
				panelOpen = false;
				editingId = null;
				serviceForm.reset(emptyService);
				await invalidateAll();
			} catch (err) {
				toast.error(err instanceof Error ? err.message : 'تعذّر حفظ الخدمة');
			}
		}
	}));
	const serviceState = serviceForm.useSelector((s) => ({
		isSubmitting: s.isSubmitting,
		submissionAttempts: s.submissionAttempts
	}));

	function openAddService() {
		editingId = null;
		editingVersion = undefined;
		serviceKey = crypto.randomUUID();
		serviceForm.reset(emptyService);
		panelOpen = true;
	}
	function openEditService(svc: (typeof data.services)[number]) {
		editingId = svc.id;
		editingVersion = svc.version;
		serviceKey = crypto.randomUUID();
		serviceForm.reset({
			name: svc.name,
			nameEn: svc.nameEn,
			description: svc.description,
			durationMin: svc.durationMin,
			price: svc.price,
			color: svc.color
		});
		panelOpen = true;
	}
	function errText(e: unknown): string {
		if (typeof e === 'string') return e;
		if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
		return '';
	}

	/* ---------------- Working hours editor ---------------- */
	// Display order Saturday → Friday; dayOfWeek 0=Sunday … 6=Saturday.
	const dayOrder = [6, 0, 1, 2, 3, 4, 5];
	const dayNames: Record<number, string> = {
		0: 'الأحد',
		1: 'الاثنين',
		2: 'الثلاثاء',
		3: 'الأربعاء',
		4: 'الخميس',
		5: 'الجمعة',
		6: 'السبت'
	};
	const toTime = (min: number) =>
		`${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
	let hours = $state(
		untrack(() =>
			data.hours.map((h) => ({ ...h, start: toTime(h.startMin), end: toTime(h.endMin) }))
		)
	);
	let savingHours = $state(false);
</script>

<div class="space-y-6 sm:space-y-8">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div class="flex min-w-0 items-start gap-3">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/10">
				<Scissors class="size-6" strokeWidth={2} />
			</span>
			<div class="min-w-0">
				<h1 class="text-[26px] font-extrabold leading-tight sm:text-[32px]">{i18n.t('nav_services')}</h1>
			</div>
		</div>
		<Button class="w-full sm:w-auto" onclick={openAddService}><Plus /> إضافة خدمة</Button>
	</header>

	{#if form?.error}
		<p class="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive" role="alert">
			<TriangleAlert class="mt-0.5 size-5 shrink-0" strokeWidth={2.1} />
			{form.error}
		</p>
	{/if}

	<!-- Service form panel -->
	{#if panelOpen}
		<Card class="glass p-4 sm:p-6">
			<div class="mb-4 flex items-center justify-between gap-3">
				<h2 class="flex items-center gap-2.5 text-base font-bold sm:text-lg">
					<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
						{#if editingId}<Pencil class="size-5" strokeWidth={2.1} />{:else}<Sparkles class="size-5" strokeWidth={2.1} />{/if}
					</span>
					{editingId ? 'تعديل الخدمة' : 'خدمة جديدة'}
				</h2>
				<Button variant="ghost" size="icon" aria-label="إغلاق" onclick={() => (panelOpen = false)}>
					<X />
				</Button>
			</div>
			<form
				class="grid gap-4 sm:grid-cols-2"
				oninput={() => (serviceKey = crypto.randomUUID())}
				onsubmit={(e) => {
					e.preventDefault();
					e.stopPropagation();
					serviceForm.handleSubmit();
				}}
			>
				<serviceForm.Field name="name">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="svc-name">اسم الخدمة *</Label>
							<Input
								id="svc-name"
								value={field.state.value}
								oninput={(e) => field.handleChange(e.currentTarget.value)}
								onblur={field.handleBlur}
								placeholder="مثال: كشف عام"
							/>
							{#if field.state.meta.isTouched || serviceState.current.submissionAttempts > 0}
								{#each field.state.meta.errors as e}<p class="text-xs text-destructive">{errText(e)}</p>{/each}
							{/if}
						</div>
					{/snippet}
				</serviceForm.Field>
				<serviceForm.Field name="nameEn">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="svc-name-en">الاسم بالإنجليزية</Label>
							<Input
								id="svc-name-en"
								dir="ltr"
								value={field.state.value}
								oninput={(e) => field.handleChange(e.currentTarget.value)}
								onblur={field.handleBlur}
								placeholder="General checkup"
							/>
						</div>
					{/snippet}
				</serviceForm.Field>
				<serviceForm.Field name="durationMin">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="svc-duration">المدة (دقيقة) *</Label>
							<Input
								id="svc-duration"
								type="number"
								dir="ltr"
								min="5"
								max="480"
								step="5"
								value={field.state.value}
								oninput={(e) => field.handleChange(e.currentTarget.valueAsNumber || 0)}
								onblur={field.handleBlur}
							/>
							{#if field.state.meta.isTouched || serviceState.current.submissionAttempts > 0}
								{#each field.state.meta.errors as e}<p class="text-xs text-destructive">{errText(e)}</p>{/each}
							{/if}
						</div>
					{/snippet}
				</serviceForm.Field>
				<serviceForm.Field name="price">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="svc-price">السعر ({currency})</Label>
							<Input
								id="svc-price"
								type="number"
								dir="ltr"
								min="0"
								step="any"
								value={field.state.value}
								oninput={(e) => field.handleChange(e.currentTarget.valueAsNumber || 0)}
								onblur={field.handleBlur}
							/>
							{#if field.state.meta.isTouched || serviceState.current.submissionAttempts > 0}
								{#each field.state.meta.errors as e}<p class="text-xs text-destructive">{errText(e)}</p>{/each}
							{/if}
						</div>
					{/snippet}
				</serviceForm.Field>
				<serviceForm.Field name="color">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="svc-color">لون الخدمة في التقويم</Label>
							<div class="flex items-center gap-2">
								<input
									id="svc-color"
									type="color"
									class="h-11 w-16 shrink-0 cursor-pointer rounded-xl border border-input bg-card p-1"
									value={field.state.value}
									oninput={(e) => field.handleChange(e.currentTarget.value)}
									onblur={field.handleBlur}
								/>
								<span class="text-sm text-muted-foreground" dir="ltr">{field.state.value}</span>
							</div>
						</div>
					{/snippet}
				</serviceForm.Field>
				<serviceForm.Field name="description">
					{#snippet children(field)}
						<div class="space-y-1.5 sm:col-span-2">
							<Label for="svc-desc">وصف مختصر</Label>
							<Textarea
								id="svc-desc"
								value={field.state.value}
								oninput={(e) => field.handleChange(e.currentTarget.value)}
								onblur={field.handleBlur}
								placeholder="يظهر للعميل في صفحة الحجز…"
							/>
						</div>
					{/snippet}
				</serviceForm.Field>
				<div class="flex flex-wrap gap-2 sm:col-span-2 [&>*]:grow sm:[&>*]:grow-0">
					<Button type="submit" disabled={serviceState.current.isSubmitting}>
						{#if serviceState.current.isSubmitting}<LoaderCircle class="animate-spin" />{/if}
						{editingId ? 'حفظ التعديلات' : 'إضافة الخدمة'}
					</Button>
					<Button variant="outline" onclick={() => (panelOpen = false)}>{i18n.t('cancel')}</Button>
				</div>
			</form>
		</Card>
	{/if}

	<!-- Services grid -->
	<section class="space-y-3">
		<h2 class="flex flex-wrap items-center gap-2.5 text-base font-bold sm:text-lg">
			<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Sparkles class="size-5" strokeWidth={2.1} /></span>
			الخدمات <Badge variant="secondary">{data.services.length}</Badge>
		</h2>
		{#if data.services.length === 0}
			<Card class="px-4 py-10 text-center sm:p-10">
				<span class="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/70 text-primary"><Scissors class="size-7" strokeWidth={2} /></span>
				<p class="mt-3 font-bold">لا توجد خدمات بعد</p>
				<p class="mt-1 text-sm text-muted-foreground">لا خدمات بعد.</p>
				<Button class="mt-4 w-full sm:w-auto" onclick={openAddService}><Plus /> إضافة خدمة</Button>
			</Card>
		{:else}
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each data.services as svc (svc.id)}
					<Card class="flex min-w-0 flex-col gap-3 p-4 transition hover:shadow-lift sm:p-5 {svc.active ? '' : 'opacity-60'}">
						<div class="flex items-start justify-between gap-2">
							<div class="flex min-w-0 items-center gap-2.5">
								<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-soft" style="background: {svc.color}">
									<Scissors class="size-5" strokeWidth={2.1} />
								</span>
								<div class="min-w-0">
									<p class="truncate font-bold leading-tight">{svc.name}</p>
									{#if svc.nameEn}<p class="text-xs text-muted-foreground" dir="ltr">{svc.nameEn}</p>{/if}
								</div>
							</div>
							<Badge variant={svc.active ? 'success' : 'outline'}>{svc.active ? 'مفعّلة' : 'موقوفة'}</Badge>
						</div>
						{#if svc.description}<p class="line-clamp-2 text-sm text-muted-foreground">{svc.description}</p>{/if}
						<div class="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
							<span class="inline-flex items-center gap-1.5 rounded-full bg-muted/70 px-2.5 py-1 text-xs font-semibold text-muted-foreground">
								<Clock class="size-4 text-primary" strokeWidth={2.1} /> {svc.durationMin} دقيقة
							</span>
							<span class="font-display inline-flex items-center gap-1.5 font-bold">
								<Wallet class="size-[18px] text-primary" strokeWidth={2.1} />{money(svc.price, currency, i18n.locale)}
							</span>
						</div>
						<div class="flex flex-wrap gap-2 border-t pt-3 [&>*]:grow">
							<Button variant="outline" onclick={() => openEditService(svc)}>
								<Pencil /> {i18n.t('edit')}
							</Button>
							<form method="POST" action="?/toggleService" use:enhance={toastEnhance()}>
								<input type="hidden" name="id" value={svc.id} />
								<input type="hidden" name="active" value={String(!svc.active)} />
								<input type="hidden" name="version" value={svc.version} />
								<input type="hidden" name="idempotencyKey" value={svc.toggleKey} />
								<Button variant="secondary" class="w-full" type="submit"><Power /> {svc.active ? 'إيقاف' : 'تفعيل'}</Button>
							</form>
							<form
								method="POST"
								action="?/deleteService"
								use:enhance={toastEnhance('حذف هذه الخدمة؟ سيتم حذف مواعيدها المرتبطة أيضًا.')}
							>
								<input type="hidden" name="id" value={svc.id} />
								<input type="hidden" name="idempotencyKey" value={svc.deleteKey} />
								<Button variant="ghost" type="submit" class="w-full text-destructive hover:bg-destructive/10">
									<Trash2 /> {i18n.t('delete')}
								</Button>
							</form>
						</div>
					</Card>
				{/each}
			</div>
		{/if}
	</section>

	<!-- Staff -->
	<section class="space-y-3">
		<h2 class="flex flex-wrap items-center gap-2.5 text-base font-bold sm:text-lg">
			<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-sand text-amber-800 dark:text-amber-200"><Users class="size-5" strokeWidth={2.1} /></span>
			فريق العمل <Badge variant="secondary">{data.staff.length}</Badge>
		</h2>
		<div class="grid gap-4 lg:grid-cols-3">
			<div class="grid gap-4 sm:grid-cols-2 lg:col-span-2">
				{#if data.staff.length === 0}
					<Card class="px-4 py-10 text-center sm:col-span-2 sm:p-10">
						<span class="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/70 text-primary"><Users class="size-7" strokeWidth={2} /></span>
						<p class="mt-3 font-bold">لا يوجد أعضاء فريق بعد</p>
					</Card>
				{:else}
					{#each data.staff as member (member.id)}
						<Card class="flex min-w-0 flex-col gap-3 p-4 transition hover:shadow-lift sm:p-5 {member.active ? '' : 'opacity-60'}">
							<div class="flex flex-wrap items-center gap-3">
								<Avatar name={member.name} color={member.color} class="h-12 w-12 text-sm ring-2 ring-primary/10" />
								<div class="min-w-0">
									<p class="truncate font-bold">{member.name}</p>
									{#if member.title}<p class="truncate text-xs text-muted-foreground">{member.title}</p>{/if}
								</div>
								<Badge variant={member.active ? 'success' : 'outline'} class="ms-auto">
									{member.active ? 'متاح للحجز' : 'موقوف'}
								</Badge>
							</div>
							{#if member.bio}<p class="line-clamp-2 text-sm text-muted-foreground">{member.bio}</p>{/if}
							<div class="mt-auto flex flex-wrap gap-2 border-t pt-3 [&>*]:grow">
								<form method="POST" action="?/toggleStaff" use:enhance={toastEnhance()}>
									<input type="hidden" name="id" value={member.id} />
									<input type="hidden" name="active" value={String(!member.active)} />
									<input type="hidden" name="version" value={member.version} />
									<input type="hidden" name="idempotencyKey" value={member.toggleKey} />
									<Button variant="secondary" class="w-full" type="submit"><Power /> {member.active ? 'إيقاف' : 'تفعيل'}</Button>
								</form>
								<form
									method="POST"
									action="?/deleteStaff"
									use:enhance={toastEnhance('حذف هذا العضو؟ سيتم حذف مواعيده المرتبطة أيضًا.')}
								>
									<input type="hidden" name="id" value={member.id} />
									<input type="hidden" name="idempotencyKey" value={member.deleteKey} />
									<Button variant="ghost" type="submit" class="w-full text-destructive hover:bg-destructive/10">
										<Trash2 /> {i18n.t('delete')}
									</Button>
								</form>
							</div>
						</Card>
					{/each}
				{/if}
			</div>

			<Card class="glass h-fit min-w-0 p-4 sm:p-5">
				<h3 class="mb-4 flex items-center gap-2.5 font-bold">
					<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UserPlus class="size-5" strokeWidth={2.1} /></span>
					إضافة عضو فريق
				</h3>
				<form method="POST" action="?/createStaff" use:enhance={toastEnhance()} class="space-y-3">
					<input type="hidden" name="idempotencyKey" value={data.createStaffKey} />
					<div class="space-y-1.5">
						<Label for="staff-name">الاسم *</Label>
						<Input id="staff-name" name="name" required placeholder="د. سارة أحمد" />
					</div>
					<div class="space-y-1.5">
						<Label for="staff-title">المسمى الوظيفي</Label>
						<Input id="staff-title" name="title" placeholder="استشارية جلدية" />
					</div>
					<div class="space-y-1.5">
						<Label for="staff-bio">نبذة قصيرة</Label>
						<Textarea id="staff-bio" name="bio" placeholder="تظهر في صفحة الحجز…" />
					</div>
					<div class="space-y-1.5">
						<Label for="staff-color">اللون</Label>
						<input
							id="staff-color"
							name="color"
							type="color"
							value="#0f766e"
							class="h-11 w-16 shrink-0 cursor-pointer rounded-xl border border-input bg-card p-1"
						/>
					</div>
					<Button type="submit" class="w-full"><UserPlus /> إضافة العضو</Button>
				</form>
			</Card>
		</div>
	</section>

	<!-- Working hours -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2.5 text-base font-bold sm:text-lg">
			<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><CalendarClock class="size-5" strokeWidth={2.1} /></span>
			ساعات العمل
		</h2>
		<Card class="min-w-0 p-4 sm:p-5">
			<p class="mb-4 text-sm text-muted-foreground">
				
			</p>
			<form
				method="POST"
				action="?/saveHours"
				oninput={(e) => {
					const key = e.currentTarget.querySelector<HTMLInputElement>(
						'input[name="idempotencyKey"]'
					);
					if (key) key.value = crypto.randomUUID();
				}}
				use:enhance={({ cancel }) => {
					if (savingHours) {
						cancel();
						return;
					}
					savingHours = true;
					return async ({ result, update }) => {
						savingHours = false;
						if (result.type === 'success') {
							const d = result.data as { message?: string } | undefined;
							toast.success(d?.message ?? 'تم حفظ ساعات العمل');
							await update({ reset: false });
						} else if (result.type === 'failure') {
							const d = result.data as { error?: string } | undefined;
							toast.error(d?.error ?? 'تعذّر حفظ ساعات العمل');
							await update({ reset: false });
						} else if (result.type === 'error') {
							toast.error('تعذّر الاتصال، حاول مرة أخرى — لن يتكرر الطلب');
						} else {
							await update();
						}
					};
				}}
				class="space-y-2"
			>
				<input type="hidden" name="idempotencyKey" value={data.hoursKey} />
				<input type="hidden" name="version" value={data.hoursVersion} />
				{#each dayOrder as day (day)}
					{@const row = hours[day]}
					<div class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border bg-muted/40 px-3.5 py-2.5 sm:px-4">
						<label class="flex min-h-11 w-full cursor-pointer items-center gap-2.5 font-bold min-[480px]:w-32">
							<Switch name="open_{day}" bind:checked={row.isOpen} aria-label={dayNames[day]} />
							{dayNames[day]}
							<span class="ms-auto min-[480px]:hidden">
								{#if row.isOpen}<Badge variant="success"><CircleCheck /> مفتوح</Badge>{:else}<Badge variant="outline">إجازة</Badge>{/if}
							</span>
						</label>
						{#if row.isOpen}
							<div class="flex min-w-0 flex-1 items-center gap-2" dir="ltr">
								<input
									type="time"
									name="start_{day}"
									bind:value={row.start}
									required
									class="min-h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-36 sm:text-sm"
								/>
								<span class="shrink-0 text-muted-foreground">–</span>
								<input
									type="time"
									name="end_{day}"
									bind:value={row.end}
									required
									class="min-h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-2.5 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:max-w-36 sm:text-sm"
								/>
							</div>
							<Badge variant="success" class="hidden min-[480px]:inline-flex"><CircleCheck /> مفتوح</Badge>
						{:else}
							<input type="hidden" name="start_{day}" value={row.start} />
							<input type="hidden" name="end_{day}" value={row.end} />
							<Badge variant="outline" class="hidden min-[480px]:inline-flex">إجازة</Badge>
						{/if}
					</div>
				{/each}
				<Button type="submit" disabled={savingHours} class="mt-2 w-full sm:w-auto">
					{#if savingHours}<LoaderCircle class="animate-spin" />{/if}
					{i18n.t('save')} ساعات العمل
				</Button>
			</form>
		</Card>
	</section>
</div>
