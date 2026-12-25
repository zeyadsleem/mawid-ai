<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import StatusBadge from '#lib/features/appointments/StatusBadge.svelte';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { money, fmtDate, fmtTime, fmtDateTime } from '#lib/shared/format.ts';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Phone from '@lucide/svelte/icons/phone';
	import Mail from '@lucide/svelte/icons/mail';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import CalendarX from '@lucide/svelte/icons/calendar-x';
	import Wallet from '@lucide/svelte/icons/wallet';
	import UserX from '@lucide/svelte/icons/user-x';
	import History from '@lucide/svelte/icons/history';
	import NotebookPen from '@lucide/svelte/icons/notebook-pen';
	import Tag from '@lucide/svelte/icons/tag';
	import Star from '@lucide/svelte/icons/star';
	import HeartHandshake from '@lucide/svelte/icons/heart-handshake';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const L = (ar: string, en: string) => (i18n.locale === 'ar' ? ar : en);
	const client = $derived(data.client);
	const stats = $derived(data.stats);
	const currency = $derived(data.business.currency);
	const tz = $derived(data.business.timezone);
	const whatsappHref = $derived(`https://wa.me/${client.phone.replace(/\D/g, '')}`);

	const statCards = $derived([
		{ label: L('زيارات مكتملة', 'Completed visits'), value: String(stats.visits), icon: CalendarCheck, tone: 'bg-primary/10 text-primary' },
		{ label: L('إجمالي الحجوزات', 'Total bookings'), value: String(stats.totalBookings), icon: CalendarDays, tone: 'bg-accent text-accent-foreground' },
		{ label: L('إجمالي الإنفاق', 'Total spent'), value: money(stats.spent, currency, i18n.locale), icon: Wallet, tone: 'bg-gold/25 text-amber-700 dark:text-amber-300' },
		{
			label: L('مواعيد قادمة', 'Upcoming'),
			value: String(stats.upcoming),
			icon: History,
			tone: 'bg-sand text-amber-800 dark:text-amber-200',
			sub: stats.noShows
				? L(`لم يحضر ${stats.noShows} مرة`, `${stats.noShows} no-show(s)`)
				: L('سجل حضور ممتاز', 'Great attendance')
		}
	]);

	/* One enhance handler for notes / tags / contact forms. */
	let saving = $state<string | null>(null);
	function formEnhance(key: string): SubmitFunction {
		return ({ formElement, cancel }) => {
			if (saving) {
				cancel();
				return;
			}
			if (!formElement.dataset.keyRotation) {
				formElement.dataset.keyRotation = '1';
				formElement.addEventListener('input', () => {
					const k = formElement.querySelector<HTMLInputElement>(
						'input[name="idempotencyKey"]'
					);
					if (k) k.value = crypto.randomUUID();
				});
			}
			saving = key;
			return async ({ result, update }) => {
				saving = null;
				if (result.type === 'success') {
					const d = result.data as { message?: string } | undefined;
					toast.success(d?.message ?? L('تم الحفظ', 'Saved'));
					await update();
				} else if (result.type === 'failure') {
					const d = result.data as { error?: string } | undefined;
					toast.error(d?.error ?? L('تعذّر الحفظ', 'Could not save'));
					await update({ reset: false });
				} else if (result.type === 'error') {
					toast.error(L('تعذّر الاتصال، حاول مرة أخرى — لن يتكرر الطلب', 'Connection lost, retry — it will not duplicate'));
				} else {
					await update();
				}
			};
		};
	}
</script>

<div class="space-y-5 sm:space-y-6">
	<a href="/dashboard/clients" class="inline-flex min-h-11 items-center gap-2 rounded-full border bg-card px-4 text-sm font-bold text-muted-foreground shadow-soft transition hover:border-primary/40 hover:text-primary">
		<ArrowRight class="size-5 ltr:rotate-180" strokeWidth={2.1} />
		{L('عودة إلى العملاء', 'Back to clients')}
	</a>

	<!-- Profile header -->
	<Card class="glass relative overflow-hidden p-4 sm:p-6">
		<div class="pattern-bg pointer-events-none absolute inset-0 opacity-50" aria-hidden="true"></div>
		<div class="relative flex flex-wrap items-start gap-4">
			<Avatar name={client.name} class="h-16 w-16 text-xl ring-4 ring-primary/15 sm:h-[4.5rem] sm:w-[4.5rem]" />
			<div class="min-w-52 flex-1">
				<div class="flex flex-wrap items-center gap-2">
					<h1 class="text-[26px] font-extrabold leading-tight sm:text-3xl">{client.name}</h1>
					{#if stats.visits >= 3}
						<Badge variant="gold"><Star class="fill-current" /> {L('عميل مميز', 'VIP')}</Badge>
					{/if}
					{#each client.tags as tag (tag)}
						<Badge variant="secondary">{tag}</Badge>
					{/each}
				</div>
				<div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
					<a href="tel:{client.phone}" class="inline-flex min-h-11 items-center gap-1.5 font-semibold hover:text-primary">
						<Phone class="size-[18px] text-primary" strokeWidth={2.1} /><span dir="ltr">{client.phone}</span>
					</a>
					{#if client.email}
						<a href="mailto:{client.email}" class="inline-flex min-h-11 max-w-full items-center gap-1.5 hover:text-primary">
							<Mail class="size-[18px] shrink-0 text-primary" strokeWidth={2.1} /><span class="truncate" dir="ltr">{client.email}</span>
						</a>
					{/if}
					<span class="inline-flex items-center gap-1.5">
						<CalendarCheck class="size-[18px] text-primary" strokeWidth={2.1} />
						{L('عميل منذ', 'Client since')} {fmtDate(client.createdAt, i18n.locale, tz)}
					</span>
					{#if client.lastVisitAt}
						<span class="inline-flex items-center gap-1.5">
							<History class="size-[18px] text-primary" strokeWidth={2.1} />
							{L('آخر زيارة', 'Last visit')} {fmtDate(client.lastVisitAt, i18n.locale, tz)}
						</span>
					{/if}
				</div>
			</div>
			<div class="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:grow sm:[&>*]:grow-0">
				<Button href={whatsappHref} target="_blank" rel="noreferrer" variant="secondary">
					<MessageCircle /> {L('واتساب', 'WhatsApp')}
				</Button>
				<Button href="/dashboard/appointments"><CalendarDays /> {i18n.t('nav_appointments')}</Button>
			</div>
		</div>
	</Card>

	<!-- Stats -->
	<section class="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
		{#each statCards as card (card.label)}
			<Card class="min-w-0 p-4 sm:p-5">
				<div class="flex items-start justify-between gap-2">
					<p class="min-w-0 text-xs font-semibold leading-snug text-muted-foreground">{card.label}</p>
					<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl {card.tone}"><card.icon class="size-5" strokeWidth={2.1} /></span>
				</div>
				<p class="font-display mt-2 break-words text-2xl font-bold leading-tight sm:text-[28px]">{card.value}</p>
				{#if card.sub}<p class="mt-1 text-[11px] text-muted-foreground sm:text-xs">{card.sub}</p>{/if}
			</Card>
		{/each}
	</section>

	{#if stats.favouriteService || stats.avgSpend}
		<Card class="flex flex-wrap items-center gap-x-6 gap-y-2.5 p-4 text-sm sm:p-5">
			<span class="inline-flex items-center gap-2.5 font-bold">
				<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><HeartHandshake class="size-5" strokeWidth={2.1} /></span>
				{L('ملخص العميل', 'Client summary')}
			</span>
			{#if stats.favouriteService}
				<span class="text-muted-foreground">
					{L('الخدمة المفضلة:', 'Favourite service:')}
					<strong class="text-foreground">{stats.favouriteService}</strong>
				</span>
			{/if}
			{#if stats.favouriteStaff}
				<span class="text-muted-foreground">
					{L('يفضّل مع:', 'Prefers:')} <strong class="text-foreground">{stats.favouriteStaff}</strong>
				</span>
			{/if}
			{#if stats.avgSpend}
				<span class="text-muted-foreground">
					{L('متوسط الحجز:', 'Avg booking:')}
					<strong class="text-foreground">{money(stats.avgSpend, currency, i18n.locale)}</strong>
				</span>
			{/if}
			{#if stats.cancelled}
				<span class="inline-flex items-center gap-1.5 text-muted-foreground">
					<UserX class="size-[18px] text-destructive" strokeWidth={2.1} />{L(`ألغى ${stats.cancelled} حجز`, `${stats.cancelled} cancellation(s)`)}
				</span>
			{/if}
		</Card>
	{/if}

	<div class="grid grid-cols-1 gap-4 lg:grid-cols-5">
		<!-- Appointment history -->
		<Card class="min-w-0 p-4 sm:p-5 lg:col-span-3">
			<h2 class="mb-2 flex flex-wrap items-center gap-2.5 text-base font-bold sm:text-lg">
				<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><History class="size-5" strokeWidth={2.1} /></span>
				{L('سجل المواعيد', 'Appointment history')}
				<Badge variant="secondary">{data.history.length}</Badge>
			</h2>
			{#if data.history.length}
				<ul class="divide-y">
					{#each data.history as appt (appt.id)}
						<li class="flex flex-wrap items-center gap-x-3 gap-y-2 py-3.5">
							<div class="w-28 shrink-0 rounded-2xl bg-muted/70 px-2.5 py-2">
								<p class="text-sm font-bold">{fmtDate(appt.startsAt, i18n.locale, tz)}</p>
								<p class="text-[11px] text-muted-foreground">{fmtTime(appt.startsAt, i18n.locale, tz)}</p>
							</div>
							<div class="min-w-32 flex-1">
								<p class="font-semibold">{appt.serviceName}</p>
								<p class="flex items-center gap-1.5 text-xs text-muted-foreground">
									<Avatar name={appt.staffName} color={appt.staffColor} class="h-5 w-5 text-[9px]" />
									{appt.staffName} · <span dir="ltr">{appt.referenceCode}</span>
								</p>
								{#if appt.notes}
									<p class="mt-1 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
										<NotebookPen class="size-4 shrink-0 text-primary/70" strokeWidth={2.1} />
										<span class="truncate">{appt.notes}</span>
									</p>
								{/if}
							</div>
							<p class="font-display ms-auto font-bold sm:ms-0">{money(appt.price, currency, i18n.locale)}</p>
							<StatusBadge status={appt.status} />
						</li>
					{/each}
				</ul>
			{:else}
				<div class="flex flex-col items-center gap-2 px-2 py-10 text-center">
					<span class="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/70 text-primary"><CalendarX class="size-7" strokeWidth={2} /></span>
					<p class="font-bold">{L('لا مواعيد لهذا العميل بعد', 'No appointments yet')}</p>
					<p class="max-w-sm text-sm text-muted-foreground">
						{L(
							`شارك رابط الحجز /book/${data.business.slug} معه وسيظهر أول حجز هنا.`,
							`Share the booking link /book/${data.business.slug} and the first booking will appear here.`
						)}
					</p>
				</div>
			{/if}
		</Card>

		<!-- Edit panels -->
		<div class="space-y-4 lg:col-span-2">
			<Card class="min-w-0 p-4 sm:p-5">
				<h2 class="mb-3 flex items-center gap-2.5 text-base font-bold">
					<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><NotebookPen class="size-5" strokeWidth={2.1} /></span>
					{L('ملاحظات العميل', 'Client notes')}
				</h2>
				<form method="POST" action="?/updateNotes" use:enhance={formEnhance('notes')} class="space-y-3">
					<input type="hidden" name="idempotencyKey" value={data.notesKey} />
					<input type="hidden" name="version" value={data.client.version} />
					<Textarea
						name="notes"
						rows={4}
						placeholder={L('تفضيلات، حساسية، ملاحظات مهمة…', 'Preferences, allergies, important notes…')}
						value={client.notes}
					/>
					<Button type="submit" class="w-full sm:w-auto" disabled={saving === 'notes'}>
						{#if saving === 'notes'}<LoaderCircle class="animate-spin" />{/if}
						{i18n.t('save')} {L('الملاحظات', 'notes')}
					</Button>
				</form>
			</Card>

			<Card class="min-w-0 p-4 sm:p-5">
				<h2 class="mb-3 flex items-center gap-2.5 text-base font-bold">
					<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Tag class="size-5" strokeWidth={2.1} /></span>
					{L('الوسوم', 'Tags')}
				</h2>
				<form method="POST" action="?/updateTags" use:enhance={formEnhance('tags')} class="space-y-3">
					<input type="hidden" name="idempotencyKey" value={data.tagsKey} />
					<input type="hidden" name="version" value={data.client.version} />
					<div class="space-y-1.5">
						<Label for="profile-tags">{L('وسوم مفصولة بفاصلة (حتى ١٠)', 'Comma-separated tags (up to 10)')}</Label>
						<Input id="profile-tags" name="tags" value={client.tags.join('، ')} placeholder={L('VIP، يفضّل الصباح', 'VIP, mornings')} />
					</div>
					<Button type="submit" class="w-full sm:w-auto" disabled={saving === 'tags'}>
						{#if saving === 'tags'}<LoaderCircle class="animate-spin" />{/if}
						{i18n.t('save')} {L('الوسوم', 'tags')}
					</Button>
				</form>
			</Card>

			<Card class="min-w-0 p-4 sm:p-5">
				<h2 class="mb-3 flex items-center gap-2.5 text-base font-bold">
					<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Phone class="size-5" strokeWidth={2.1} /></span>
					{L('بيانات التواصل', 'Contact details')}
				</h2>
				<form method="POST" action="?/updateContact" use:enhance={formEnhance('contact')} class="space-y-3">
					<input type="hidden" name="idempotencyKey" value={data.contactKey} />
					<input type="hidden" name="version" value={data.client.version} />
					<div class="space-y-1.5">
						<Label for="profile-name">{L('الاسم', 'Name')}</Label>
						<Input id="profile-name" name="name" required value={client.name} />
					</div>
					<div class="space-y-1.5">
						<Label for="profile-phone">{L('رقم الهاتف', 'Phone')}</Label>
						<Input id="profile-phone" name="phone" required dir="ltr" value={client.phone} />
					</div>
					<div class="space-y-1.5">
						<Label for="profile-email">{L('البريد الإلكتروني', 'Email')}</Label>
						<Input id="profile-email" name="email" type="email" dir="ltr" value={client.email} />
					</div>
					<Button type="submit" class="w-full sm:w-auto" disabled={saving === 'contact'}>
						{#if saving === 'contact'}<LoaderCircle class="animate-spin" />{/if}
						{i18n.t('save')} {L('بيانات التواصل', 'contact')}
					</Button>
				</form>
				{#if form?.error}
					<p class="mt-3 text-sm font-medium text-destructive">{form.error}</p>
				{/if}
				<p class="mt-4 text-[11px] text-muted-foreground">
					{L('آخر تحديث للملف', 'Profile created')} {fmtDateTime(client.createdAt, i18n.locale, tz)}
				</p>
			</Card>
		</div>
	</div>
</div>
