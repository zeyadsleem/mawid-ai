<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { get } from 'svelte/store';
	import { createVirtualizer } from '@tanstack/svelte-virtual';
	import { toast } from 'svelte-sonner';
	import { toastEnhance } from '#lib/features/forms/toast-enhance.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { fmtDateTime, fmtTime } from '#lib/shared/format.ts';
	import Bot from '@lucide/svelte/icons/bot';
	import Send from '@lucide/svelte/icons/send';
	import Inbox from '@lucide/svelte/icons/inbox';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Globe from '@lucide/svelte/icons/globe';
	import MessagesSquare from '@lucide/svelte/icons/messages-square';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Archive from '@lucide/svelte/icons/archive';
	import UserRound from '@lucide/svelte/icons/user-round';
	import Users from '@lucide/svelte/icons/users';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const timezone = $derived(data.business?.timezone ?? 'Africa/Cairo');
	const selected = $derived(data.conversations.find((c) => c.id === data.selectedId) ?? null);
	let replying = $state(false);

	/* TanStack Virtual: conversation list is unbounded — render only the
	   visible window inside a scrollable column (dynamic row measurement). */
	let convScrollEl = $state<HTMLDivElement | null>(null);
	const convVirtualizer = createVirtualizer({
		count: untrack(() => data.conversations.length),
		getScrollElement: () => convScrollEl,
		estimateSize: () => 124,
		overscan: 6,
		// SSR/first paint: render the first window before the scroll element measures.
		initialRect: { width: 352, height: 608 }
	});
	$effect(() => {
		const count = data.conversations.length;
		untrack(() => get(convVirtualizer).setOptions({ count }));
	});


	const statusMeta: Record<string, { label: string; variant: 'success' | 'danger' | 'outline' }> = {
		open: { label: 'مفتوحة', variant: 'success' },
		escalated: { label: 'مصعّدة — تحتاج تدخّلك', variant: 'danger' },
		closed: { label: 'مغلقة', variant: 'outline' }
	};
	const channelLabel = (ch: string) => (ch === 'whatsapp' ? 'واتساب' : 'صفحة الحجز');
	const roleLabel = (role: string) =>
		role === 'user' ? 'العميل' : role === 'staff' ? 'فريقك' : role === 'system' ? 'النظام' : 'المساعد الذكي';
</script>

<div class="space-y-5 sm:space-y-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div class="flex min-w-0 items-start gap-3">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/10">
				<Bot class="size-6" strokeWidth={2} />
			</span>
			<div class="min-w-0">
				<h1 class="text-[26px] font-extrabold leading-tight sm:text-[32px]">{i18n.t('nav_inbox')}</h1>
			</div>
		</div>
		<Button variant="outline" class="w-full sm:w-auto" href="/book/{data.slug}" target="_blank" rel="noreferrer">
			<ExternalLink class="rtl:-scale-x-100" /> جرّب محادثة صفحة الحجز
		</Button>
	</header>

	{#if form?.error}
		<p class="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive" role="alert">
			<TriangleAlert class="mt-0.5 size-5 shrink-0" strokeWidth={2.1} />
			{form.error}
		</p>
	{/if}

	<!-- Stats -->
	<div class="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
		<Card class="min-w-0 p-4 sm:p-5">
			<div class="flex items-start justify-between gap-2">
				<p class="text-xs font-semibold text-muted-foreground">إجمالي المحادثات</p>
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MessagesSquare class="size-5" strokeWidth={2.1} /></span>
			</div>
			<p class="font-display mt-1 text-[28px] font-bold leading-tight">{data.stats.total}</p>
		</Card>
		<Card class="min-w-0 p-4 sm:p-5">
			<div class="flex items-start justify-between gap-2">
				<p class="text-xs font-semibold text-muted-foreground">مفتوحة</p>
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><CircleCheck class="size-5" strokeWidth={2.1} /></span>
			</div>
			<p class="font-display mt-1 text-[28px] font-bold leading-tight">{data.stats.open}</p>
		</Card>
		<Card class="min-w-0 p-4 sm:p-5 {data.stats.escalated > 0 ? 'border-destructive/40 bg-destructive/5' : ''}">
			<div class="flex items-start justify-between gap-2">
				<p class="text-xs font-semibold text-muted-foreground">مصعّدة</p>
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl {data.stats.escalated > 0 ? 'bg-destructive/10 text-destructive' : 'bg-gold/25 text-amber-700 dark:text-amber-300'}"><TriangleAlert class="size-5" strokeWidth={2.1} /></span>
			</div>
			<p class="font-display mt-1 text-[28px] font-bold leading-tight {data.stats.escalated > 0 ? 'text-destructive' : ''}">{data.stats.escalated}</p>
		</Card>
		<Card class="min-w-0 p-4 sm:p-5">
			<div class="flex items-start justify-between gap-2">
				<p class="text-xs font-semibold text-muted-foreground">مغلقة</p>
				<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sand text-amber-800 dark:text-amber-200"><Archive class="size-5" strokeWidth={2.1} /></span>
			</div>
			<p class="font-display mt-1 text-[28px] font-bold leading-tight">{data.stats.closed}</p>
		</Card>
	</div>

	<!-- AI mode note -->
	<Card class="glass flex gap-3 p-4 sm:p-5">
		<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gold/25 text-amber-700 dark:text-amber-300"><Sparkles class="size-5" strokeWidth={2.1} /></span>
		<div class="min-w-0 text-sm">
			<p class="text-muted-foreground">الوضع التجريبي: يرد من بياناتك ويحجز فعليًا. اضبط <code dir="ltr" class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">AI_API_KEY</code> لتفعيل مزوّد ذكاء اصطناعي.</p>
		</div>
	</Card>

	{#if data.conversations.length === 0}
		<Card class="px-4 py-12 text-center sm:p-12">
			<span class="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/70 text-primary"><Inbox class="size-7" strokeWidth={2} /></span>
			<p class="mt-3 text-lg font-bold">لا توجد محادثات بعد</p>
			<p class="mt-1 text-sm text-muted-foreground">
				لا محادثات بعد.
			</p>
			<Button class="mt-4 w-full sm:w-auto" href="/book/{data.slug}" target="_blank" rel="noreferrer">
				<ExternalLink class="rtl:-scale-x-100" /> فتح صفحة الحجز
			</Button>
		</Card>
	{:else}
		<div class="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
			<!-- Conversation list -->
			<Card class="h-fit min-w-0 overflow-hidden">
				<div bind:this={convScrollEl} class="max-h-[38rem] overflow-y-auto">
				<ul class="relative w-full" style="height: {$convVirtualizer.getTotalSize()}px">
					{#each $convVirtualizer.getVirtualItems() as vRow (vRow.index)}
						{@const conv = data.conversations[vRow.index]}
						<li
							data-index={vRow.index}
							use:$convVirtualizer.measureElement
							class="absolute start-0 top-0 w-full border-b"
							style="transform: translateY({vRow.start}px)"
						>
							<a
								href="?c={conv.id}"
								class="block min-h-11 px-4 py-3.5 transition hover:bg-muted/60 active:bg-muted {conv.id === data.selectedId
									? 'bg-primary/8'
									: ''} {conv.status === 'escalated' ? 'border-s-4 border-s-destructive' : 'border-s-4 border-s-transparent'}"
								aria-current={conv.id === data.selectedId ? 'true' : undefined}
							>
								<div class="flex items-center gap-2">
									<Avatar name={conv.clientName} class="h-10 w-10 text-xs ring-2 ring-primary/10" />
									<p class="min-w-0 flex-1 truncate font-semibold">{conv.clientName}</p>
									<span class="shrink-0 text-xs text-muted-foreground">
										{fmtTime(conv.lastAt, i18n.locale, timezone)}
									</span>
								</div>
								<p class="mt-1 line-clamp-1 ps-[3.25rem] text-sm text-muted-foreground">
									{conv.lastMessage || '—'}
								</p>
								<div class="mt-2 flex flex-wrap items-center gap-1.5 ps-[3.25rem]">
									<Badge variant={statusMeta[conv.status]?.variant ?? 'outline'}>
										{statusMeta[conv.status]?.label ?? conv.status}
									</Badge>
									<Badge variant="outline">
										{#if conv.channel === 'whatsapp'}<MessageCircle />{:else}<Globe />{/if}
										{channelLabel(conv.channel)}
									</Badge>
									<span class="inline-flex items-center gap-1 text-xs text-muted-foreground"><MessagesSquare class="size-4" strokeWidth={2.1} />{conv.messageCount} رسالة</span>
								</div>
							</a>
						</li>
					{/each}
				</ul>
				</div>
			</Card>

			<!-- Thread -->
			{#if selected}
				<Card class="flex min-h-[28rem] min-w-0 flex-col overflow-hidden">
					<div class="flex flex-wrap items-center gap-3 border-b bg-muted/30 px-4 py-3.5 sm:px-5 sm:py-4">
						<Avatar name={selected.clientName} class="h-11 w-11 text-sm ring-2 ring-primary/10" />
						<div class="min-w-0 flex-1">
							<p class="truncate font-bold">{selected.clientName}</p>
							<p class="text-xs text-muted-foreground">
								{channelLabel(selected.channel)} · بدأت {fmtDateTime(selected.createdAt, i18n.locale, timezone)}
							</p>
						</div>
						<Badge variant={statusMeta[selected.status]?.variant ?? 'outline'}>
							{statusMeta[selected.status]?.label ?? selected.status}
						</Badge>
						<div class="flex flex-wrap gap-2 [&>*]:grow sm:[&>*]:grow-0">
							{#if selected.status !== 'escalated'}
								<form method="POST" action="?/setStatus" use:enhance={toastEnhance()}>
									<input type="hidden" name="conversationId" value={selected.id} />
									<input type="hidden" name="status" value="escalated" />
									<input type="hidden" name="version" value={selected.version} />
									<input
										type="hidden"
										name="idempotencyKey"
										value={`${selected.statusKey}-escalated`}
									/>
									<Button variant="outline" class="w-full" type="submit"><TriangleAlert /> تصعيد</Button>
								</form>
							{/if}
							{#if selected.status !== 'closed'}
								<form method="POST" action="?/setStatus" use:enhance={toastEnhance()}>
									<input type="hidden" name="conversationId" value={selected.id} />
									<input type="hidden" name="status" value="closed" />
									<input type="hidden" name="version" value={selected.version} />
									<input
										type="hidden"
										name="idempotencyKey"
										value={`${selected.statusKey}-closed`}
									/>
									<Button variant="secondary" class="w-full" type="submit"><Archive /> إغلاق</Button>
								</form>
							{:else}
								<form method="POST" action="?/setStatus" use:enhance={toastEnhance()}>
									<input type="hidden" name="conversationId" value={selected.id} />
									<input type="hidden" name="status" value="open" />
									<input type="hidden" name="version" value={selected.version} />
									<input
										type="hidden"
										name="idempotencyKey"
										value={`${selected.statusKey}-open`}
									/>
									<Button variant="secondary" class="w-full" type="submit"><CircleCheck /> إعادة فتح</Button>
								</form>
							{/if}
						</div>
					</div>

					{#if selected.status === 'escalated'}
						<p class="flex items-start gap-2.5 border-b border-destructive/25 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive sm:px-5">
							<TriangleAlert class="mt-0.5 size-5 shrink-0" strokeWidth={2.1} />
							مصعّدة — ردّك سيتولى المحادثة.
						</p>
					{/if}

					<div class="flex-1 space-y-3 overflow-y-auto bg-muted/30 px-3 py-4 sm:px-5">
						{#if data.thread.length === 0}
							<div class="flex flex-col items-center gap-2 py-10 text-center">
								<span class="flex h-14 w-14 items-center justify-center rounded-3xl bg-accent/70 text-primary"><MessagesSquare class="size-6" strokeWidth={2} /></span>
								<p class="text-sm text-muted-foreground">لا توجد رسائل في هذه المحادثة بعد.</p>
							</div>
						{:else}
							{#each data.thread as msg (msg.id)}
								<div class="flex {msg.role === 'user' ? 'justify-start' : 'justify-end'}">
									<div
										class="max-w-[88%] rounded-3xl px-4 py-3 text-sm shadow-soft sm:max-w-[78%] {msg.role === 'user'
											? 'rounded-ss-md bg-card'
											: msg.role === 'staff'
												? 'rounded-se-md bg-gold/25'
												: 'rounded-se-md bg-primary text-primary-foreground'}"
									>
										<p class="mb-1 flex items-center gap-1.5 text-[11px] font-bold opacity-75">
											{#if msg.role === 'assistant'}<Bot class="size-4" strokeWidth={2.1} />{:else if msg.role === 'staff'}<Users class="size-4" strokeWidth={2.1} />{:else}<UserRound class="size-4" strokeWidth={2.1} />{/if}
											{roleLabel(msg.role)}
										</p>
										<p class="whitespace-pre-wrap break-words">{msg.content}</p>
										<p class="mt-1 text-[0.65rem] opacity-60">{fmtDateTime(msg.createdAt, i18n.locale, timezone)}</p>
									</div>
								</div>
							{/each}
						{/if}
					</div>

					<form
						method="POST"
						action="?/reply"
						class="flex items-end gap-2 border-t bg-card px-3 py-3 sm:px-5 sm:py-4"
						use:enhance={() => {
							replying = true;
							return async ({ result, update }) => {
								replying = false;
								if (result.type === 'success') {
									toast.success('تم إرسال الرد');
									await update();
								} else if (result.type === 'failure') {
									const d = result.data as { error?: string } | undefined;
									toast.error(d?.error ?? 'تعذّر إرسال الرد');
									await update({ reset: false });
								} else {
									await update();
								}
							};
						}}
					>
						<input type="hidden" name="conversationId" value={selected.id} />
						<input type="hidden" name="idempotencyKey" value={data.replyKey} />
						<Textarea
							name="content"
							required
							rows={2}
							class="min-h-11 min-w-0 flex-1 rounded-2xl"
							placeholder="رد بصفتك فريق العمل… (سيظهر للعميل كرسالة من فريقك)"
							aria-label="نص الرد"
						/>
						<Button type="submit" class="shrink-0" disabled={replying}>
							{#if replying}<LoaderCircle class="animate-spin" />{:else}<Send class="rtl:-scale-x-100" />{/if}
							<span class="hidden min-[420px]:inline">{i18n.t('send')}</span>
						</Button>
					</form>
				</Card>
			{/if}
		</div>
	{/if}
</div>
