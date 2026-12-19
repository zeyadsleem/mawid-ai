<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import { toast } from 'svelte-sonner';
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
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const timezone = $derived(data.business?.timezone ?? 'Africa/Cairo');
	const selected = $derived(data.conversations.find((c) => c.id === data.selectedId) ?? null);
	let replying = $state(false);

	function toastEnhance(): SubmitFunction {
		return () => async ({ result, update }) => {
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
	}

	const statusMeta: Record<string, { label: string; variant: 'success' | 'danger' | 'outline' }> = {
		open: { label: 'مفتوحة', variant: 'success' },
		escalated: { label: 'مصعّدة — تحتاج تدخّلك', variant: 'danger' },
		closed: { label: 'مغلقة', variant: 'outline' }
	};
	const channelLabel = (ch: string) => (ch === 'whatsapp' ? 'واتساب' : 'صفحة الحجز');
	const roleLabel = (role: string) =>
		role === 'user' ? 'العميل' : role === 'staff' ? 'فريقك' : role === 'system' ? 'النظام' : 'المساعد الذكي';
</script>

<div class="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
	<header class="flex flex-wrap items-end justify-between gap-3">
		<div>
			<h1 class="flex items-center gap-2 text-2xl font-bold"><Bot class="size-6" /> {i18n.t('nav_inbox')}</h1>
			<p class="text-sm text-muted-foreground">محادثات عملائك مع المساعد الذكي — تابع، صعّد، أو تدخّل بالرد بنفسك.</p>
		</div>
		<Button variant="outline" href="/book/{data.slug}" target="_blank" rel="noreferrer">
			<ExternalLink /> جرّب محادثة صفحة الحجز
		</Button>
	</header>

	{#if form?.error}
		<p class="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
			{form.error}
		</p>
	{/if}

	<!-- Stats -->
	<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
		<Card class="p-4">
			<p class="text-xs text-muted-foreground">إجمالي المحادثات</p>
			<p class="mt-1 text-2xl font-bold">{data.stats.total}</p>
		</Card>
		<Card class="p-4">
			<p class="text-xs text-muted-foreground">مفتوحة</p>
			<p class="mt-1 text-2xl font-bold">{data.stats.open}</p>
		</Card>
		<Card class="p-4 {data.stats.escalated > 0 ? 'border-destructive/40' : ''}">
			<p class="flex items-center gap-1 text-xs text-muted-foreground">
				{#if data.stats.escalated > 0}<TriangleAlert class="size-3.5 text-destructive" />{/if} مصعّدة
			</p>
			<p class="mt-1 text-2xl font-bold {data.stats.escalated > 0 ? 'text-destructive' : ''}">{data.stats.escalated}</p>
		</Card>
		<Card class="p-4">
			<p class="text-xs text-muted-foreground">مغلقة</p>
			<p class="mt-1 text-2xl font-bold">{data.stats.closed}</p>
		</Card>
	</div>

	<!-- AI mode note -->
	<Card class="flex gap-3 border-primary/25 bg-primary/5 p-4">
		<Sparkles class="mt-0.5 size-5 shrink-0 text-primary" />
		<div class="text-sm">
			<p class="font-bold">كيف يعمل المساعد الذكي؟</p>
			<p class="mt-1 text-muted-foreground">
				في <strong>الوضع التجريبي</strong> يرد المساعد بمحرك حتمي يقرأ خدماتك وأسعارك وساعات عملك من قاعدة البيانات
				ويحجز مواعيد حقيقية — دون أي مفتاح API. عند ضبط متغير البيئة
				<code dir="ltr" class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">AI_API_KEY</code>
				(اختياريًا <code dir="ltr" class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">AI_BASE_URL</code> و
				<code dir="ltr" class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">AI_MODEL</code>)
				يتحول تلقائيًا إلى مزوّد ذكاء اصطناعي متوافق مع OpenAI، مع بقاء الحجز مرتبطًا ببياناتك الفعلية.
			</p>
		</div>
	</Card>

	{#if data.conversations.length === 0}
		<Card class="p-12 text-center">
			<Inbox class="mx-auto size-10 text-muted-foreground" />
			<p class="mt-3 font-semibold">لا توجد محادثات بعد</p>
			<p class="mt-1 text-sm text-muted-foreground">
				عندما يراسل عميل المساعد الذكي من صفحة الحجز العامة، ستظهر محادثته هنا.
			</p>
			<Button class="mt-4" href="/book/{data.slug}" target="_blank" rel="noreferrer">
				<ExternalLink /> فتح صفحة الحجز
			</Button>
		</Card>
	{:else}
		<div class="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
			<!-- Conversation list -->
			<Card class="h-fit overflow-hidden">
				<ul class="divide-y">
					{#each data.conversations as conv (conv.id)}
						<li>
							<a
								href="?c={conv.id}"
								class="block px-4 py-3 transition-colors hover:bg-muted/60 {conv.id === data.selectedId
									? 'bg-primary/5'
									: ''} {conv.status === 'escalated' ? 'border-s-4 border-s-destructive' : 'border-s-4 border-s-transparent'}"
								aria-current={conv.id === data.selectedId ? 'true' : undefined}
							>
								<div class="flex items-center gap-2">
									<Avatar name={conv.clientName} class="h-8 w-8 text-[0.65rem]" />
									<p class="min-w-0 flex-1 truncate font-semibold">{conv.clientName}</p>
									<span class="shrink-0 text-xs text-muted-foreground">
										{fmtTime(conv.lastAt, i18n.locale, timezone)}
									</span>
								</div>
								<p class="mt-1 line-clamp-1 ps-10 text-sm text-muted-foreground">
									{conv.lastMessage || '—'}
								</p>
								<div class="mt-2 flex flex-wrap items-center gap-1.5 ps-10">
									<Badge variant={statusMeta[conv.status]?.variant ?? 'outline'}>
										{statusMeta[conv.status]?.label ?? conv.status}
									</Badge>
									<Badge variant="outline">
										{#if conv.channel === 'whatsapp'}<MessageCircle class="size-3" />{:else}<Globe class="size-3" />{/if}
										{channelLabel(conv.channel)}
									</Badge>
									<span class="text-xs text-muted-foreground">{conv.messageCount} رسالة</span>
								</div>
							</a>
						</li>
					{/each}
				</ul>
			</Card>

			<!-- Thread -->
			{#if selected}
				<Card class="flex min-h-[28rem] flex-col overflow-hidden">
					<div class="flex flex-wrap items-center gap-3 border-b px-5 py-4">
						<Avatar name={selected.clientName} />
						<div class="min-w-0 flex-1">
							<p class="truncate font-bold">{selected.clientName}</p>
							<p class="text-xs text-muted-foreground">
								{channelLabel(selected.channel)} · بدأت {fmtDateTime(selected.createdAt, i18n.locale, timezone)}
							</p>
						</div>
						<Badge variant={statusMeta[selected.status]?.variant ?? 'outline'}>
							{statusMeta[selected.status]?.label ?? selected.status}
						</Badge>
						<div class="flex gap-2">
							{#if selected.status !== 'escalated'}
								<form method="POST" action="?/setStatus" use:enhance={toastEnhance()}>
									<input type="hidden" name="conversationId" value={selected.id} />
									<input type="hidden" name="status" value="escalated" />
									<Button variant="outline" size="sm" type="submit">تصعيد</Button>
								</form>
							{/if}
							{#if selected.status !== 'closed'}
								<form method="POST" action="?/setStatus" use:enhance={toastEnhance()}>
									<input type="hidden" name="conversationId" value={selected.id} />
									<input type="hidden" name="status" value="closed" />
									<Button variant="secondary" size="sm" type="submit">إغلاق</Button>
								</form>
							{:else}
								<form method="POST" action="?/setStatus" use:enhance={toastEnhance()}>
									<input type="hidden" name="conversationId" value={selected.id} />
									<input type="hidden" name="status" value="open" />
									<Button variant="secondary" size="sm" type="submit">إعادة فتح</Button>
								</form>
							{/if}
						</div>
					</div>

					{#if selected.status === 'escalated'}
						<p class="flex items-center gap-2 border-b border-destructive/25 bg-destructive/10 px-5 py-2.5 text-sm font-medium text-destructive">
							<TriangleAlert class="size-4 shrink-0" />
							هذه المحادثة مصعّدة وتحتاج تدخّلًا بشريًا — ردّك أدناه سيتولى المحادثة من المساعد الذكي.
						</p>
					{/if}

					<div class="flex-1 space-y-3 overflow-y-auto bg-muted/30 px-5 py-4">
						{#if data.thread.length === 0}
							<p class="py-8 text-center text-sm text-muted-foreground">لا توجد رسائل في هذه المحادثة بعد.</p>
						{:else}
							{#each data.thread as msg (msg.id)}
								<div class="flex {msg.role === 'user' ? 'justify-start' : 'justify-end'}">
									<div
										class="max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm {msg.role === 'user'
											? 'rounded-ss-md bg-card'
											: msg.role === 'staff'
												? 'rounded-se-md bg-gold/25'
												: 'rounded-se-md bg-primary text-primary-foreground'}"
									>
										<p class="mb-1 flex items-center gap-1 text-[0.65rem] font-bold opacity-70">
											{#if msg.role === 'assistant'}<Bot class="size-3" />{/if}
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
						class="flex items-end gap-2 border-t px-5 py-4"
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
						<Textarea
							name="content"
							required
							rows={2}
							class="min-h-11 flex-1"
							placeholder="رد بصفتك فريق العمل… (سيظهر للعميل كرسالة من فريقك)"
							aria-label="نص الرد"
						/>
						<Button type="submit" disabled={replying}>
							{#if replying}<LoaderCircle class="animate-spin" />{:else}<Send />{/if}
							{i18n.t('send')}
						</Button>
					</form>
				</Card>
			{/if}
		</div>
	{/if}
</div>
