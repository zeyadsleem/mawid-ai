<script lang="ts">
	import { untrack } from 'svelte';
	import { deserialize, enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import type { SubmitFunction } from '$app/forms';
	import { createForm } from '@tanstack/svelte-form';
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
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
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const currency = $derived(data.business?.currency ?? 'EGP');

	/* Toast on enhanced form actions; keep values on failure. */
	function toastEnhance(confirmMsg?: string): SubmitFunction {
		return ({ cancel }) => {
			if (confirmMsg && !confirm(confirmMsg)) {
				cancel();
				return;
			}
			return async ({ result, update }) => {
				if (result.type === 'success') {
					const d = result.data as { message?: string } | undefined;
					if (d?.message) toast.success(d.message);
					await update();
				} else if (result.type === 'failure') {
					const d = result.data as { error?: string } | undefined;
					toast.error(d?.error ?? 'حدث خطأ، حاول مرة أخرى');
					await update({ reset: false });
				} else {
					await update();
				}
			};
		};
	}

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
	let panelOpen = $state(false);

	const serviceForm = createForm(() => ({
		defaultValues: emptyService,
		validators: { onChange: serviceSchema, onSubmit: serviceSchema },
		onSubmit: async ({ value }) => {
			const body = new FormData();
			for (const [k, v] of Object.entries(value)) body.set(k, String(v));
			if (editingId) body.set('id', editingId);
			const res = await fetch(editingId ? '?/updateService' : '?/createService', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			if (result.type === 'success') {
				const d = result.data as { message?: string } | undefined;
				toast.success(d?.message ?? 'تم الحفظ');
				panelOpen = false;
				editingId = null;
				serviceForm.reset(emptyService);
				await invalidateAll();
			} else if (result.type === 'failure') {
				const d = result.data as { error?: string } | undefined;
				toast.error(d?.error ?? 'تعذّر حفظ الخدمة');
			} else {
				toast.error('تعذّر حفظ الخدمة');
			}
		}
	}));
	const serviceState = serviceForm.useSelector((s) => ({
		isSubmitting: s.isSubmitting,
		submissionAttempts: s.submissionAttempts
	}));

	function openAddService() {
		editingId = null;
		serviceForm.reset(emptyService);
		panelOpen = true;
	}
	function openEditService(svc: (typeof data.services)[number]) {
		editingId = svc.id;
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

<div class="mx-auto w-full max-w-6xl space-y-8 p-4 sm:p-6">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="text-2xl font-bold">{i18n.t('nav_services')}</h1>
			<p class="text-sm text-muted-foreground">الخدمات التي يحجزها عملاؤك، فريق العمل، وساعات الدوام.</p>
		</div>
		<Button onclick={openAddService}><Plus /> إضافة خدمة</Button>
	</header>

	{#if form?.error}
		<p class="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
			{form.error}
		</p>
	{/if}

	<!-- Service form panel -->
	{#if panelOpen}
		<Card class="p-5">
			<div class="mb-4 flex items-center justify-between">
				<h2 class="font-bold">{editingId ? 'تعديل الخدمة' : 'خدمة جديدة'}</h2>
				<Button variant="ghost" size="icon" aria-label="إغلاق" onclick={() => (panelOpen = false)}>
					<X />
				</Button>
			</div>
			<form
				class="grid gap-4 sm:grid-cols-2"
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
									class="h-10 w-14 cursor-pointer rounded-xl border border-input bg-card p-1"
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
				<div class="flex gap-2 sm:col-span-2">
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
		<h2 class="flex items-center gap-2 font-bold"><CalendarClock class="size-5" /> الخدمات ({data.services.length})</h2>
		{#if data.services.length === 0}
			<Card class="p-10 text-center">
				<p class="font-semibold">لا توجد خدمات بعد</p>
				<p class="mt-1 text-sm text-muted-foreground">أضف أول خدمة ليتمكن عملاؤك من الحجز من صفحتك العامة.</p>
				<Button class="mt-4" onclick={openAddService}><Plus /> إضافة خدمة</Button>
			</Card>
		{:else}
			<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
				{#each data.services as svc (svc.id)}
					<Card class="flex flex-col gap-3 p-5 {svc.active ? '' : 'opacity-60'}">
						<div class="flex items-start justify-between gap-2">
							<div class="flex items-center gap-2">
								<span class="size-3 shrink-0 rounded-full" style="background: {svc.color}"></span>
								<div>
									<p class="font-bold leading-tight">{svc.name}</p>
									{#if svc.nameEn}<p class="text-xs text-muted-foreground" dir="ltr">{svc.nameEn}</p>{/if}
								</div>
							</div>
							<Badge variant={svc.active ? 'success' : 'outline'}>{svc.active ? 'مفعّلة' : 'موقوفة'}</Badge>
						</div>
						{#if svc.description}<p class="line-clamp-2 text-sm text-muted-foreground">{svc.description}</p>{/if}
						<div class="mt-auto flex items-center gap-4 text-sm">
							<span class="inline-flex items-center gap-1 text-muted-foreground">
								<Clock class="size-4" /> {svc.durationMin} دقيقة
							</span>
							<span class="font-bold">{money(svc.price, currency, i18n.locale)}</span>
						</div>
						<div class="flex flex-wrap gap-2 border-t pt-3">
							<Button variant="outline" size="sm" onclick={() => openEditService(svc)}>
								<Pencil /> {i18n.t('edit')}
							</Button>
							<form method="POST" action="?/toggleService" use:enhance={toastEnhance()}>
								<input type="hidden" name="id" value={svc.id} />
								<Button variant="secondary" size="sm" type="submit">{svc.active ? 'إيقاف' : 'تفعيل'}</Button>
							</form>
							<form
								method="POST"
								action="?/deleteService"
								use:enhance={toastEnhance('حذف هذه الخدمة؟ سيتم حذف مواعيدها المرتبطة أيضًا.')}
							>
								<input type="hidden" name="id" value={svc.id} />
								<Button variant="ghost" size="sm" type="submit" class="text-destructive">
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
		<h2 class="flex items-center gap-2 font-bold"><Users class="size-5" /> فريق العمل ({data.staff.length})</h2>
		<div class="grid gap-4 lg:grid-cols-3">
			<div class="grid gap-4 sm:grid-cols-2 lg:col-span-2">
				{#if data.staff.length === 0}
					<Card class="p-10 text-center sm:col-span-2">
						<p class="font-semibold">لا يوجد أعضاء فريق بعد</p>
						<p class="mt-1 text-sm text-muted-foreground">أضف الأطباء أو المختصين الذين يستقبلون الحجوزات.</p>
					</Card>
				{:else}
					{#each data.staff as member (member.id)}
						<Card class="flex flex-col gap-3 p-5 {member.active ? '' : 'opacity-60'}">
							<div class="flex items-center gap-3">
								<Avatar name={member.name} color={member.color} class="h-11 w-11 text-sm" />
								<div class="min-w-0">
									<p class="truncate font-bold">{member.name}</p>
									{#if member.title}<p class="truncate text-xs text-muted-foreground">{member.title}</p>{/if}
								</div>
								<Badge variant={member.active ? 'success' : 'outline'} class="ms-auto">
									{member.active ? 'متاح للحجز' : 'موقوف'}
								</Badge>
							</div>
							{#if member.bio}<p class="line-clamp-2 text-sm text-muted-foreground">{member.bio}</p>{/if}
							<div class="mt-auto flex gap-2 border-t pt-3">
								<form method="POST" action="?/toggleStaff" use:enhance={toastEnhance()}>
									<input type="hidden" name="id" value={member.id} />
									<Button variant="secondary" size="sm" type="submit">{member.active ? 'إيقاف' : 'تفعيل'}</Button>
								</form>
								<form
									method="POST"
									action="?/deleteStaff"
									use:enhance={toastEnhance('حذف هذا العضو؟ سيتم حذف مواعيده المرتبطة أيضًا.')}
								>
									<input type="hidden" name="id" value={member.id} />
									<Button variant="ghost" size="sm" type="submit" class="text-destructive">
										<Trash2 /> {i18n.t('delete')}
									</Button>
								</form>
							</div>
						</Card>
					{/each}
				{/if}
			</div>

			<Card class="h-fit p-5">
				<h3 class="mb-4 font-bold">إضافة عضو فريق</h3>
				<form method="POST" action="?/createStaff" use:enhance={toastEnhance()} class="space-y-3">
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
							class="h-10 w-14 cursor-pointer rounded-xl border border-input bg-card p-1"
						/>
					</div>
					<Button type="submit" class="w-full"><Plus /> إضافة العضو</Button>
				</form>
			</Card>
		</div>
	</section>

	<!-- Working hours -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold"><Clock class="size-5" /> ساعات العمل</h2>
		<Card class="p-5">
			<p class="mb-4 text-sm text-muted-foreground">
				ساعات العمل العامة للمنشأة. تُبنى عليها المواعيد المتاحة في صفحة الحجز والمساعد الذكي.
			</p>
			<form
				method="POST"
				action="?/saveHours"
				use:enhance={() => {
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
						} else {
							await update();
						}
					};
				}}
				class="space-y-2"
			>
				{#each dayOrder as day (day)}
					{@const row = hours[day]}
					<div class="flex flex-wrap items-center gap-3 rounded-xl border bg-muted/40 px-4 py-3">
						<label class="flex w-32 cursor-pointer items-center gap-2 font-semibold">
							<input
								type="checkbox"
								name="open_{day}"
								bind:checked={row.isOpen}
								class="size-4 accent-[var(--primary)]"
							/>
							{dayNames[day]}
						</label>
						{#if row.isOpen}
							<div class="flex items-center gap-2" dir="ltr">
								<input
									type="time"
									name="start_{day}"
									bind:value={row.start}
									required
									class="h-10 rounded-xl border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
								/>
								<span class="text-muted-foreground">–</span>
								<input
									type="time"
									name="end_{day}"
									bind:value={row.end}
									required
									class="h-10 rounded-xl border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
								/>
							</div>
							<Badge variant="success">مفتوح</Badge>
						{:else}
							<input type="hidden" name="start_{day}" value={row.start} />
							<input type="hidden" name="end_{day}" value={row.end} />
							<Badge variant="outline">إجازة</Badge>
						{/if}
					</div>
				{/each}
				<Button type="submit" disabled={savingHours} class="mt-2">
					{#if savingHours}<LoaderCircle class="animate-spin" />{/if}
					{i18n.t('save')} ساعات العمل
				</Button>
			</form>
		</Card>
	</section>
</div>
