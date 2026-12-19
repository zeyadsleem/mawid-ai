<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { createQuery } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { fmtDateTime } from '#lib/shared/format.ts';
	import Bell from '@lucide/svelte/icons/bell';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Webhook from '@lucide/svelte/icons/webhook';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Mail from '@lucide/svelte/icons/mail';
	import FlaskConical from '@lucide/svelte/icons/flask-conical';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Play from '@lucide/svelte/icons/play';
	import Zap from '@lucide/svelte/icons/zap';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const timezone = $derived(data.business?.timezone ?? 'Africa/Cairo');
	const selectCls =
		'flex h-10 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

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

	/* ---------------- Outbox (TanStack Query) ---------------- */
	type OutboxRow = (typeof data.outbox)[number];
	const outboxQuery = createQuery(() => ({
		queryKey: ['dashboard', 'outbox'],
		queryFn: async (): Promise<OutboxRow[]> => {
			const res = await fetch('/api/dashboard/outbox');
			if (!res.ok) throw new Error('تعذّر جلب سجل الإرسال');
			const json = (await res.json()) as { outbox: OutboxRow[] };
			return json.outbox;
		},
		initialData: data.outbox
	}));

	const triggerLabel: Record<string, string> = {
		before_appointment: 'قبل الموعد',
		booking_created: 'عند إنشاء الحجز',
		after_visit: 'بعد الزيارة'
	};
	const channelLabel: Record<string, string> = { whatsapp: 'واتساب', email: 'بريد إلكتروني', sms: 'رسالة SMS' };
	const outboxStatus: Record<string, { label: string; variant: 'success' | 'gold' | 'outline' | 'danger' }> = {
		simulated: { label: 'محاكاة (تجريبي)', variant: 'gold' },
		queued: { label: 'في الانتظار', variant: 'outline' },
		sent: { label: 'أُرسلت', variant: 'success' },
		failed: { label: 'فشلت', variant: 'danger' }
	};

	/* ---------------- Webhook test ---------------- */
	let testingId = $state<string | null>(null);
	async function testWebhook(id: string, url: string) {
		testingId = id;
		try {
			const res = await fetch('/api/dashboard/webhooks/test', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ url })
			});
			const json = (await res.json().catch(() => ({}))) as { ok?: boolean; status?: number; error?: string };
			if (json.ok) toast.success(`نجح اختبار الـ Webhook — رد الخادم ${json.status}`);
			else toast.error(`فشل الاختبار${json.status ? ` — رد الخادم ${json.status}` : ''}${json.error ? `: ${json.error}` : ''}`);
		} catch {
			toast.error('تعذّر الوصول إلى رابط الـ Webhook');
		} finally {
			testingId = null;
		}
	}

	const integrations = [
		{
			icon: MessageCircle,
			name: 'WhatsApp Business API',
			desc: 'تذكيرات وتأكيدات الحجز عبر واتساب الرسمي.',
			env: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_ID']
		},
		{
			icon: Mail,
			name: 'البريد الإلكتروني — Resend',
			desc: 'رسائل تأكيد وتذكير بالبريد الإلكتروني.',
			env: ['RESEND_API_KEY']
		},
		{
			icon: Webhook,
			name: 'Webhooks',
			desc: 'إشعارات فورية لأنظمتك عند إنشاء أو تغيير حجز.',
			env: [] as string[]
		}
	];
</script>

<div class="mx-auto w-full max-w-6xl space-y-8 p-4 sm:p-6">
	<header>
		<h1 class="flex items-center gap-2 text-2xl font-bold"><Zap class="size-6" /> {i18n.t('nav_automations')}</h1>
		<p class="text-sm text-muted-foreground">قواعد تذكير تلقائية، سجل الإرسال، وربط أنظمتك الخارجية.</p>
	</header>

	{#if form?.error}
		<p class="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
			{form.error}
		</p>
	{/if}

	<!-- Integrations -->
	<section class="grid gap-4 md:grid-cols-3">
		{#each integrations as item (item.name)}
			<Card class="flex flex-col gap-2 p-5">
				<div class="flex items-center gap-2">
					<item.icon class="size-5 text-primary" />
					<p class="font-bold">{item.name}</p>
				</div>
				<p class="text-sm text-muted-foreground">{item.desc}</p>
				{#if item.env.length}
					<div class="flex flex-wrap gap-1.5">
						{#each item.env as name (name)}
							<code dir="ltr" class="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.65rem]">{name}</code>
						{/each}
					</div>
				{/if}
				<Badge variant="gold" class="mt-auto w-fit"><FlaskConical class="size-3" /> وضع تجريبي — الإرسال محاكاة</Badge>
			</Card>
		{/each}
	</section>
	<p class="-mt-4 text-xs text-muted-foreground">
		عند ضبط متغيرات البيئة أعلاه في Cloudflare يتحول الإرسال من المحاكاة إلى إرسال فعلي دون تغيير في الكود.
	</p>

	<!-- Reminder rules -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold"><Bell class="size-5" /> قواعد التذكير ({data.rules.length})</h2>
		<div class="grid gap-4 lg:grid-cols-3">
			<div class="space-y-4 lg:col-span-2">
				{#if data.rules.length === 0}
					<Card class="p-10 text-center">
						<p class="font-semibold">لا توجد قواعد تذكير بعد</p>
						<p class="mt-1 text-sm text-muted-foreground">أنشئ قاعدة ليصل عملاءك تذكير قبل مواعيدهم تلقائيًا.</p>
					</Card>
				{:else}
					{#each data.rules as rule (rule.id)}
						<Card class="space-y-3 p-5 {rule.active ? '' : 'opacity-60'}">
							<div class="flex flex-wrap items-center gap-2">
								<p class="font-bold">{rule.name}</p>
								<Badge variant={rule.active ? 'success' : 'outline'}>{rule.active ? 'مفعّلة' : 'موقوفة'}</Badge>
								<Badge variant="secondary">{triggerLabel[rule.trigger] ?? rule.trigger}</Badge>
								{#if rule.trigger === 'before_appointment'}
									<Badge variant="outline">قبل {rule.offsetHours} ساعة</Badge>
								{/if}
								<Badge variant="outline">{channelLabel[rule.channel] ?? rule.channel}</Badge>
							</div>
							<p class="rounded-xl bg-muted/60 px-4 py-3 text-sm leading-relaxed">{rule.template}</p>
							<div class="flex gap-2">
								<form method="POST" action="?/toggleRule" use:enhance={toastEnhance()}>
									<input type="hidden" name="id" value={rule.id} />
									<Button variant="secondary" size="sm" type="submit">{rule.active ? 'إيقاف' : 'تفعيل'}</Button>
								</form>
								<form method="POST" action="?/deleteRule" use:enhance={toastEnhance('حذف قاعدة التذكير هذه؟')}>
									<input type="hidden" name="id" value={rule.id} />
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
				<h3 class="mb-4 font-bold">قاعدة تذكير جديدة</h3>
				<form method="POST" action="?/createRule" use:enhance={toastEnhance()} class="space-y-3">
					<div class="space-y-1.5">
						<Label for="rule-name">اسم القاعدة *</Label>
						<Input id="rule-name" name="name" required placeholder="تذكير قبل يوم" />
					</div>
					<div class="grid grid-cols-2 gap-3">
						<div class="space-y-1.5">
							<Label for="rule-trigger">المشغّل</Label>
							<select id="rule-trigger" name="trigger" class={selectCls}>
								<option value="before_appointment">قبل الموعد</option>
								<option value="booking_created">عند إنشاء الحجز</option>
								<option value="after_visit">بعد الزيارة</option>
							</select>
						</div>
						<div class="space-y-1.5">
							<Label for="rule-offset">قبل الموعد (ساعة)</Label>
							<Input id="rule-offset" name="offsetHours" type="number" min="0" max="720" value="24" />
						</div>
					</div>
					<div class="space-y-1.5">
						<Label for="rule-channel">القناة</Label>
						<select id="rule-channel" name="channel" class={selectCls}>
							<option value="whatsapp">واتساب</option>
							<option value="email">بريد إلكتروني</option>
							<option value="sms">رسالة SMS</option>
						</select>
					</div>
					<div class="space-y-1.5">
						<Label for="rule-template">نص الرسالة *</Label>
						<Textarea
							id="rule-template"
							name="template"
							required
							placeholder="مرحبًا {'{name}'}، نذكّرك بموعد {'{service}'} في {'{business}'} — {'{when}'}. كود الحجز {'{code}'}"
						/>
						<p class="text-xs leading-relaxed text-muted-foreground">
							متغيرات متاحة:
							<code dir="ltr" class="rounded bg-muted px-1 font-mono">{'{name}'}</code>
							<code dir="ltr" class="rounded bg-muted px-1 font-mono">{'{service}'}</code>
							<code dir="ltr" class="rounded bg-muted px-1 font-mono">{'{when}'}</code>
							<code dir="ltr" class="rounded bg-muted px-1 font-mono">{'{code}'}</code>
							<code dir="ltr" class="rounded bg-muted px-1 font-mono">{'{business}'}</code>
						</p>
					</div>
					<Button type="submit" class="w-full"><Plus /> إضافة القاعدة</Button>
				</form>
			</Card>
		</div>
	</section>

	<!-- Outbox -->
	<section class="space-y-3">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<h2 class="font-bold">سجل الإرسال (Outbox)</h2>
			<Button variant="outline" size="sm" onclick={() => outboxQuery.refetch()} disabled={outboxQuery.isFetching}>
				<RefreshCw class={outboxQuery.isFetching ? 'animate-spin' : ''} /> تحديث
			</Button>
		</div>
		<Card class="overflow-hidden">
			{#if outboxQuery.isError}
				<p class="p-6 text-center text-sm text-destructive">تعذّر جلب سجل الإرسال. جرّب التحديث مرة أخرى.</p>
			{:else if !outboxQuery.data || outboxQuery.data.length === 0}
				<p class="p-10 text-center text-sm text-muted-foreground">
					لا توجد رسائل في السجل بعد — ستظهر هنا التذكيرات والتأكيدات فور إنشاء أول حجز.
				</p>
			{:else}
				<div class="overflow-x-auto">
					<table class="w-full min-w-[44rem] text-sm">
						<thead>
							<tr class="border-b bg-muted/50 text-start text-xs text-muted-foreground">
								<th class="px-4 py-3 font-semibold">القناة</th>
								<th class="px-4 py-3 font-semibold">المستلم</th>
								<th class="px-4 py-3 font-semibold">الرسالة</th>
								<th class="px-4 py-3 font-semibold">الحالة</th>
								<th class="px-4 py-3 font-semibold">موعد الإرسال</th>
							</tr>
						</thead>
						<tbody class="divide-y">
							{#each outboxQuery.data as row (row.id)}
								<tr class="align-top">
									<td class="whitespace-nowrap px-4 py-3">{channelLabel[row.channel] ?? row.channel}</td>
									<td class="whitespace-nowrap px-4 py-3" dir="ltr">{row.recipient}</td>
									<td class="max-w-xs px-4 py-3">
										<span class="line-clamp-2 text-muted-foreground" title={row.body}>{row.body}</span>
									</td>
									<td class="whitespace-nowrap px-4 py-3">
										<Badge variant={outboxStatus[row.status]?.variant ?? 'outline'}>
											{outboxStatus[row.status]?.label ?? row.status}
										</Badge>
									</td>
									<td class="whitespace-nowrap px-4 py-3 text-muted-foreground">
										{fmtDateTime(row.scheduledFor, i18n.locale, timezone)}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</Card>
	</section>

	<!-- Webhooks -->
	<section class="space-y-3">
		<h2 class="flex items-center gap-2 font-bold"><Webhook class="size-5" /> Webhooks ({data.webhooks.length})</h2>
		<div class="grid gap-4 lg:grid-cols-3">
			<div class="space-y-4 lg:col-span-2">
				{#if data.webhooks.length === 0}
					<Card class="p-10 text-center">
						<p class="font-semibold">لا توجد Webhooks بعد</p>
						<p class="mt-1 text-sm text-muted-foreground">
							أضف رابطًا ليصلك إشعار فوري (POST) عند كل حجز جديد.
						</p>
					</Card>
				{:else}
					{#each data.webhooks as hook (hook.id)}
						<Card class="space-y-3 p-5 {hook.active ? '' : 'opacity-60'}">
							<div class="flex flex-wrap items-center gap-2">
								<code dir="ltr" class="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 font-mono text-xs">{hook.url}</code>
								<Badge variant={hook.active ? 'success' : 'outline'}>{hook.active ? 'مفعّل' : 'موقوف'}</Badge>
							</div>
							<p class="text-xs text-muted-foreground">
								الأحداث: <code dir="ltr" class="font-mono">{hook.events}</code>
							</p>
							<div class="flex flex-wrap gap-2">
								<Button
									variant="outline"
									size="sm"
									disabled={testingId === hook.id}
									onclick={() => testWebhook(hook.id, hook.url)}
								>
									{#if testingId === hook.id}<LoaderCircle class="animate-spin" />{:else}<Play />{/if}
									إرسال حدث تجريبي
								</Button>
								<form method="POST" action="?/toggleWebhook" use:enhance={toastEnhance()}>
									<input type="hidden" name="id" value={hook.id} />
									<Button variant="secondary" size="sm" type="submit">{hook.active ? 'إيقاف' : 'تفعيل'}</Button>
								</form>
								<form method="POST" action="?/deleteWebhook" use:enhance={toastEnhance('حذف هذا الـ Webhook؟')}>
									<input type="hidden" name="id" value={hook.id} />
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
				<h3 class="mb-4 font-bold">إضافة Webhook</h3>
				<form method="POST" action="?/createWebhook" use:enhance={toastEnhance()} class="space-y-3">
					<div class="space-y-1.5">
						<Label for="hook-url">الرابط *</Label>
						<Input id="hook-url" name="url" type="url" required dir="ltr" placeholder="https://example.com/hooks/mawid" />
					</div>
					<div class="space-y-1.5">
						<Label for="hook-events">الأحداث (مفصولة بفاصلة)</Label>
						<Input id="hook-events" name="events" dir="ltr" value="booking.created" />
					</div>
					<Button type="submit" class="w-full"><Plus /> إضافة الـ Webhook</Button>
				</form>
			</Card>
		</div>
	</section>
</div>
