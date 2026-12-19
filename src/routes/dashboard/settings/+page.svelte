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
	import { fmtDateTime } from '#lib/shared/format.ts';
	import Settings from '@lucide/svelte/icons/settings';
	import Copy from '@lucide/svelte/icons/copy';
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Users from '@lucide/svelte/icons/users';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import History from '@lucide/svelte/icons/history';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Link from '@lucide/svelte/icons/link';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const timezone = $derived(data.profile.timezone);
	const bookingPath = $derived(`/book/${data.profile.slug}`);
	const selectCls =
		'flex h-10 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

	const timezones = [
		{ value: 'Africa/Cairo', label: 'القاهرة (Africa/Cairo)' },
		{ value: 'Asia/Riyadh', label: 'الرياض (Asia/Riyadh)' },
		{ value: 'Asia/Dubai', label: 'دبي (Asia/Dubai)' },
		{ value: 'Asia/Kuwait', label: 'الكويت (Asia/Kuwait)' },
		{ value: 'Asia/Qatar', label: 'الدوحة (Asia/Qatar)' },
		{ value: 'Asia/Baghdad', label: 'بغداد (Asia/Baghdad)' },
		{ value: 'Asia/Amman', label: 'عمّان (Asia/Amman)' },
		{ value: 'Asia/Beirut', label: 'بيروت (Asia/Beirut)' },
		{ value: 'Africa/Casablanca', label: 'الدار البيضاء (Africa/Casablanca)' },
		{ value: 'Africa/Algiers', label: 'الجزائر (Africa/Algiers)' }
	];
	const currencies = [
		{ value: 'EGP', label: 'جنيه مصري (EGP)' },
		{ value: 'SAR', label: 'ريال سعودي (SAR)' },
		{ value: 'AED', label: 'درهم إماراتي (AED)' },
		{ value: 'KWD', label: 'دينار كويتي (KWD)' },
		{ value: 'USD', label: 'دولار أمريكي (USD)' }
	];
	const roleLabel: Record<string, string> = { owner: 'المالك', admin: 'مدير', staff: 'موظف' };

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

	async function copyText(text: string, label: string) {
		try {
			await navigator.clipboard.writeText(text);
			toast.success(`تم نسخ ${label}`);
		} catch {
			toast.error('تعذّر النسخ — انسخه يدويًا');
		}
	}

	/* ---------------- Business profile (TanStack Form) ---------------- */
	const profileSchema = z.object({
		name: z.string().trim().min(2, 'اسم المنشأة قصير جدًا').max(100),
		nameEn: z.string().trim().max(100),
		description: z.string().trim().max(1000),
		phone: z.string().trim().max(20),
		whatsapp: z.string().trim().max(20),
		email: z.union([z.email('بريد إلكتروني غير صالح'), z.literal('')]),
		city: z.string().trim().max(80),
		address: z.string().trim().max(200),
		brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'لون غير صالح'),
		currency: z.enum(['EGP', 'SAR', 'AED', 'KWD', 'USD']),
		timezone: z.enum([
			'Africa/Cairo',
			'Asia/Riyadh',
			'Asia/Dubai',
			'Asia/Kuwait',
			'Asia/Qatar',
			'Asia/Baghdad',
			'Asia/Amman',
			'Asia/Beirut',
			'Africa/Casablanca',
			'Africa/Algiers'
		]),
		slotStepMin: z.number().int().refine((v) => [15, 30, 45, 60].includes(v), 'فاصل المواعيد غير صالح')
	});
	type ProfileValues = z.infer<typeof profileSchema>;

	const initialProfile = untrack(
		(): ProfileValues => ({
			name: data.profile.name,
			nameEn: data.profile.nameEn,
			description: data.profile.description,
			phone: data.profile.phone,
			whatsapp: data.profile.whatsapp,
			email: data.profile.email,
			city: data.profile.city,
			address: data.profile.address,
			brandColor: data.profile.brandColor,
			currency: (currencies.some((c) => c.value === data.profile.currency)
				? data.profile.currency
				: 'EGP') as ProfileValues['currency'],
			timezone: (timezones.some((t) => t.value === data.profile.timezone)
				? data.profile.timezone
				: 'Africa/Cairo') as ProfileValues['timezone'],
			slotStepMin: [15, 30, 45, 60].includes(data.profile.slotStepMin) ? data.profile.slotStepMin : 30
		})
	);

	const profileForm = createForm(() => ({
		defaultValues: initialProfile,
		validators: { onChange: profileSchema, onSubmit: profileSchema },
		onSubmit: async ({ value }) => {
			const body = new FormData();
			for (const [k, v] of Object.entries(value)) body.set(k, String(v));
			const res = await fetch('?/updateProfile', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());
			if (result.type === 'success') {
				const d = result.data as { message?: string } | undefined;
				toast.success(d?.message ?? 'تم حفظ بيانات المنشأة');
				await invalidateAll();
			} else if (result.type === 'failure') {
				const d = result.data as { error?: string } | undefined;
				toast.error(d?.error ?? 'تعذّر حفظ البيانات');
			} else {
				toast.error('تعذّر حفظ البيانات');
			}
		}
	}));
	const profileState = profileForm.useSelector((s) => ({
		isSubmitting: s.isSubmitting,
		submissionAttempts: s.submissionAttempts
	}));

	function errText(e: unknown): string {
		if (typeof e === 'string') return e;
		if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
		return '';
	}

	/* ---------------- API keys / danger zone ---------------- */
	let newKey = $state<string | null>(null);
	let keyDismissed = $state(false);
	const shownKey = $derived(keyDismissed ? null : (newKey ?? form?.apiKey ?? null));
	let copiedLink = $state(false);
	let resetting = $state(false);

	async function resetDemo() {
		if (!confirm('إعادة تعيين بيانات الديمو؟ سيتم استبدال بيانات المنشأة الحالية ببيانات تجريبية جديدة.')) return;
		resetting = true;
		try {
			const res = await fetch('/api/dashboard/reset-demo', { method: 'POST' });
			if (!res.ok) throw new Error();
			toast.success('تمت إعادة تعيين بيانات الديمو');
			newKey = null;
			await invalidateAll();
		} catch {
			toast.error('تعذّرت إعادة تعيين بيانات الديمو');
		} finally {
			resetting = false;
		}
	}
</script>

{#snippet fieldErrors(field: { state: { meta: { errors: unknown[]; isTouched: boolean } } })}
	{#if field.state.meta.isTouched || profileState.current.submissionAttempts > 0}
		{#each field.state.meta.errors as e}<p class="text-xs text-destructive">{errText(e)}</p>{/each}
	{/if}
{/snippet}

<div class="mx-auto w-full max-w-6xl space-y-8 p-4 sm:p-6">
	<header>
		<h1 class="flex items-center gap-2 text-2xl font-bold"><Settings class="size-6" /> {i18n.t('nav_settings')}</h1>
		<p class="text-sm text-muted-foreground">بيانات المنشأة، رابط الحجز، الفريق، ومفاتيح API.</p>
	</header>

	{#if form?.error}
		<p class="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
			{form.error}
		</p>
	{/if}

	<!-- Public booking link -->
	<Card class="flex flex-wrap items-center gap-3 p-5">
		<Link class="size-5 shrink-0 text-primary" />
		<div class="min-w-0 flex-1">
			<p class="font-bold">رابط صفحة الحجز العامة</p>
			<p class="truncate text-sm text-muted-foreground" dir="ltr">{bookingPath}</p>
		</div>
		<Button
			variant="outline"
			onclick={async () => {
				await copyText(`${location.origin}${bookingPath}`, 'رابط الحجز');
				copiedLink = true;
				setTimeout(() => (copiedLink = false), 2000);
			}}
		>
			{#if copiedLink}<Check />{:else}<Copy />{/if} نسخ الرابط
		</Button>
		<Button variant="secondary" href={bookingPath} target="_blank" rel="noreferrer">
			<ExternalLink /> معاينة
		</Button>
	</Card>

	<!-- Profile -->
	<section class="space-y-3">
		<h2 class="font-bold">بيانات المنشأة</h2>
		<Card class="p-5">
			<form
				class="grid gap-4 sm:grid-cols-2"
				onsubmit={(e) => {
					e.preventDefault();
					e.stopPropagation();
					profileForm.handleSubmit();
				}}
			>
				<profileForm.Field name="name">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-name">اسم المنشأة *</Label>
							<Input id="biz-name" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="nameEn">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-name-en">الاسم بالإنجليزية</Label>
							<Input id="biz-name-en" dir="ltr" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="description">
					{#snippet children(field)}
						<div class="space-y-1.5 sm:col-span-2">
							<Label for="biz-desc">وصف المنشأة</Label>
							<Textarea id="biz-desc" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} placeholder="يظهر في صفحة الحجز العامة…" />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="phone">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-phone">رقم الهاتف</Label>
							<Input id="biz-phone" dir="ltr" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} placeholder="+20 100 000 0000" />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="whatsapp">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-whatsapp">رقم واتساب</Label>
							<Input id="biz-whatsapp" dir="ltr" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} placeholder="+20 100 000 0000" />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="email">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-email">البريد الإلكتروني</Label>
							<Input id="biz-email" type="email" dir="ltr" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} placeholder="hello@example.com" />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="city">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-city">المدينة</Label>
							<Input id="biz-city" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="address">
					{#snippet children(field)}
						<div class="space-y-1.5 sm:col-span-2">
							<Label for="biz-address">العنوان</Label>
							<Input id="biz-address" value={field.state.value} oninput={(e) => field.handleChange(e.currentTarget.value)} onblur={field.handleBlur} />
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="brandColor">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-color">لون الهوية</Label>
							<div class="flex items-center gap-2">
								<input
									id="biz-color"
									type="color"
									class="h-10 w-14 cursor-pointer rounded-xl border border-input bg-card p-1"
									value={field.state.value}
									oninput={(e) => field.handleChange(e.currentTarget.value)}
									onblur={field.handleBlur}
								/>
								<span class="text-sm text-muted-foreground" dir="ltr">{field.state.value}</span>
							</div>
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="currency">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-currency">العملة</Label>
							<select
								id="biz-currency"
								class={selectCls}
								value={field.state.value}
								onchange={(e) => field.handleChange(e.currentTarget.value as ProfileValues['currency'])}
								onblur={field.handleBlur}
							>
								{#each currencies as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
							</select>
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="timezone">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-tz">المنطقة الزمنية</Label>
							<select
								id="biz-tz"
								class={selectCls}
								value={field.state.value}
								onchange={(e) => field.handleChange(e.currentTarget.value as ProfileValues['timezone'])}
								onblur={field.handleBlur}
							>
								{#each timezones as t (t.value)}<option value={t.value}>{t.label}</option>{/each}
							</select>
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<profileForm.Field name="slotStepMin">
					{#snippet children(field)}
						<div class="space-y-1.5">
							<Label for="biz-slot">فاصل المواعيد المتاحة</Label>
							<select
								id="biz-slot"
								class={selectCls}
								value={String(field.state.value)}
								onchange={(e) => field.handleChange(Number(e.currentTarget.value))}
								onblur={field.handleBlur}
							>
								<option value="15">كل 15 دقيقة</option>
								<option value="30">كل 30 دقيقة</option>
								<option value="45">كل 45 دقيقة</option>
								<option value="60">كل ساعة</option>
							</select>
							{@render fieldErrors(field)}
						</div>
					{/snippet}
				</profileForm.Field>
				<div class="sm:col-span-2">
					<Button type="submit" disabled={profileState.current.isSubmitting}>
						{#if profileState.current.isSubmitting}<LoaderCircle class="animate-spin" />{/if}
						{i18n.t('save')} بيانات المنشأة
					</Button>
				</div>
			</form>
		</Card>
	</section>

	<!-- Members -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold"><Users class="size-5" /> أعضاء الحساب ({data.members.length})</h2>
		<Card class="overflow-hidden">
			{#if data.members.length === 0}
				<p class="p-8 text-center text-sm text-muted-foreground">لا يوجد أعضاء بعد.</p>
			{:else}
				<ul class="divide-y">
					{#each data.members as member (member.id)}
						<li class="flex flex-wrap items-center gap-3 px-5 py-3.5">
							<Avatar name={member.name} />
							<div class="min-w-0 flex-1">
								<p class="truncate font-semibold">{member.name}</p>
								<p class="truncate text-xs text-muted-foreground" dir="ltr">{member.email}</p>
							</div>
							<span class="text-xs text-muted-foreground">
								انضم {fmtDateTime(member.joinedAt, i18n.locale, timezone)}
							</span>
							<Badge variant={member.role === 'owner' ? 'default' : 'secondary'}>
								{roleLabel[member.role] ?? member.role}
							</Badge>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>
	</section>

	<!-- API keys -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold"><KeyRound class="size-5" /> مفاتيح API ({data.apiKeys.length})</h2>

		{#if shownKey}
			<Card class="space-y-3 border-gold/50 bg-gold/10 p-5">
				<p class="flex items-center gap-2 font-bold">
					<TriangleAlert class="size-5 text-amber-600 dark:text-amber-300" />
					انسخ مفتاحك الآن — لن يظهر مرة أخرى
				</p>
				<p class="text-sm text-muted-foreground">
					نخزّن بصمة SHA-256 للمفتاح فقط، ولا يمكننا استرجاعه لاحقًا. احفظه في مكان آمن ولا تشاركه.
				</p>
				<div class="flex flex-wrap items-center gap-2">
					<code dir="ltr" class="min-w-0 flex-1 truncate rounded-xl bg-card px-3 py-2.5 font-mono text-sm">{shownKey}</code>
					<Button variant="outline" onclick={() => shownKey && copyText(shownKey, 'مفتاح API')}>
						<Copy /> نسخ المفتاح
					</Button>
					<Button variant="ghost" onclick={() => { newKey = null; keyDismissed = true; }}>إخفاء</Button>
				</div>
			</Card>
		{/if}

		<div class="grid gap-4 lg:grid-cols-3">
			<Card class="overflow-hidden lg:col-span-2">
				{#if data.apiKeys.length === 0}
					<p class="p-10 text-center text-sm text-muted-foreground">
						لا توجد مفاتيح API بعد — أنشئ مفتاحًا لربط أنظمتك بموعد برمجيًا.
					</p>
				{:else}
					<ul class="divide-y">
						{#each data.apiKeys as key (key.id)}
							<li class="flex flex-wrap items-center gap-3 px-5 py-3.5">
								<KeyRound class="size-4 shrink-0 text-muted-foreground" />
								<div class="min-w-0 flex-1">
									<p class="truncate font-semibold">{key.name}</p>
									<p class="text-xs text-muted-foreground">
										<code dir="ltr" class="font-mono">{key.prefix}…</code>
										· أُنشئ {fmtDateTime(key.createdAt, i18n.locale, timezone)}
										· آخر استخدام {key.lastUsedAt ? fmtDateTime(key.lastUsedAt, i18n.locale, timezone) : 'لم يُستخدم بعد'}
									</p>
								</div>
								<form
									method="POST"
									action="?/deleteKey"
									use:enhance={toastEnhance('حذف مفتاح API هذا؟ ستتوقف أي أنظمة تستخدمه فورًا.')}
								>
									<input type="hidden" name="id" value={key.id} />
									<Button variant="ghost" size="sm" type="submit" class="text-destructive">
										<Trash2 /> {i18n.t('delete')}
									</Button>
								</form>
							</li>
						{/each}
					</ul>
				{/if}
			</Card>

			<Card class="h-fit p-5">
				<h3 class="mb-4 font-bold">مفتاح جديد</h3>
				<form
					method="POST"
					action="?/createKey"
					class="space-y-3"
					use:enhance={() => async ({ result, update }) => {
						if (result.type === 'success') {
							const d = result.data as { message?: string; apiKey?: string | null } | undefined;
							if (d?.apiKey) { newKey = d.apiKey; keyDismissed = false; }
							toast.success(d?.message ?? 'تم إنشاء المفتاح');
							await update();
						} else if (result.type === 'failure') {
							const d = result.data as { error?: string } | undefined;
							toast.error(d?.error ?? 'تعذّر إنشاء المفتاح');
							await update({ reset: false });
						} else {
							await update();
						}
					}}
				>
					<div class="space-y-1.5">
						<Label for="key-name">اسم المفتاح *</Label>
						<Input id="key-name" name="name" required placeholder="مثال: موقع المنشأة" />
					</div>
					<Button type="submit" class="w-full"><Plus /> إنشاء المفتاح</Button>
				</form>
			</Card>
		</div>
	</section>

	<!-- Audit log -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold"><History class="size-5" /> سجل النشاط الأخير</h2>
		<Card class="overflow-hidden">
			{#if data.audit.length === 0}
				<p class="p-8 text-center text-sm text-muted-foreground">لا يوجد نشاط مسجل بعد.</p>
			{:else}
				<ul class="divide-y">
					{#each data.audit as entry (entry.id)}
						<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
							<code dir="ltr" class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{entry.action}</code>
							<span class="min-w-0 flex-1 truncate text-muted-foreground">
								{entry.details || entry.entity}
								{#if entry.actor}· <span dir="ltr">{entry.actor}</span>{/if}
							</span>
							<span class="text-xs text-muted-foreground">{fmtDateTime(entry.createdAt, i18n.locale, timezone)}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</Card>
	</section>

	<!-- Danger zone -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold text-destructive">
			<TriangleAlert class="size-5" /> منطقة الخطر
		</h2>
		<Card class="flex flex-wrap items-center gap-4 border-destructive/40 p-5">
			<div class="min-w-0 flex-1">
				<p class="font-bold">إعادة تعيين بيانات الديمو</p>
				<p class="text-sm text-muted-foreground">
					يستبدل بيانات المنشأة الحالية (خدمات، فريق، مواعيد، محادثات) ببيانات تجريبية جديدة. لا يمكن التراجع.
				</p>
			</div>
			<Button variant="destructive" disabled={resetting} onclick={resetDemo}>
				{#if resetting}<LoaderCircle class="animate-spin" />{:else}<RotateCcw />{/if}
				إعادة تعيين الديمو
			</Button>
		</Card>
	</section>
</div>
