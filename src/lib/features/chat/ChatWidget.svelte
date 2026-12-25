<script lang="ts">
	import { untrack } from 'svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import Banknote from '@lucide/svelte/icons/banknote';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import Clock from '@lucide/svelte/icons/clock';
	import Send from '@lucide/svelte/icons/send-horizontal';
	import X from '@lucide/svelte/icons/x';
	import Bot from '@lucide/svelte/icons/bot';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Dialog } from '#lib/components/ui/dialog/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { cn } from '#lib/utils.ts';
	import { rpc } from '#lib/rpc-client.ts';

	let { slug, businessName }: { slug: string; businessName: string } = $props();
	let open = $state(false);
	let input = $state('');
	// Client-generated conversation id: retries converge on one
	// conversation instead of orphaning a new one per attempt.
	let conversationId = $state<string>(crypto.randomUUID());
	let failed = $state<{ text: string; clientMessageId: string } | null>(null);
	let messages = $state<{ role: 'user' | 'assistant'; content: string }[]>([
		{
			role: 'assistant',
			content: untrack(() => `أهلًا بك في ${businessName} اسألني عن الأسعار أو المواعيد المتاحة، أو اكتب «احجز» وسأساعدك.`)
		}
	]);

	const send = createMutation(() => ({
		mutationFn: (vars: { text: string; clientMessageId: string }) =>
			rpc.public.chat({
				slug,
				message: vars.text,
				conversationId,
				clientMessageId: vars.clientMessageId
			}),
		onSuccess: (data) => {
			conversationId = data.conversationId;
			failed = null;
			messages = [...messages, { role: 'assistant', content: data.reply }];
		},
		onError: (_err, vars) => {
			// Keep the same clientMessageId: retrying replays the original
			// exchange server-side instead of duplicating it.
			failed = vars;
			messages = [
				...messages,
				{
					role: 'assistant',
					content: 'عذرًا، حدث خطأ في الاتصال. اضغط «إعادة المحاولة» ولن تتكرر رسالتك.'
				}
			];
		}
	}));

	const quickReplies = [
		{ text: 'ما الأسعار؟', icon: Banknote },
		{ text: 'ما المواعيد المتاحة؟', icon: Clock },
		{ text: 'أريد حجز موعد', icon: CalendarCheck }
	];

	function quickReply(text: string) {
		if (send.isPending) return;
		messages = [...messages, { role: 'user', content: text }];
		send.mutate({ text, clientMessageId: crypto.randomUUID() });
	}

	function retryFailed() {
		if (!failed || send.isPending) return;
		send.mutate(failed);
	}

	function submit(e: Event) {
		e.preventDefault();
		const text = input.trim();
		if (!text || send.isPending) return;
		messages = [...messages, { role: 'user', content: text }];
		input = '';
		send.mutate({ text, clientMessageId: crypto.randomUUID() });
	}
</script>

<!-- Offset above the sticky booking confirm bar on mobile; corner pill on desktop. -->
<div
	class="fixed end-4 bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] z-50 flex flex-col items-end gap-3 sm:end-6 lg:bottom-6"
>
	<Dialog
		bind:open
		modal={false}
		backdrop={false}
		title={i18n.t('ai_assistant')}
		titleClass="sr-only"
		class="glass animate-fade-up fixed end-4 bottom-[calc(env(safe-area-inset-bottom)+6.75rem)] z-50 flex h-[min(560px,calc(100dvh-11.5rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.75rem] shadow-lift outline-none sm:end-6 lg:bottom-6 lg:h-[min(560px,calc(100dvh-3rem))]"
	>
			<!-- header -->
			<div class="brand-panel relative flex items-center gap-3 overflow-hidden px-4 py-3">
				<div class="pattern-bg pointer-events-none absolute inset-0 opacity-50"></div>
				<span class="relative shrink-0">
					<span
						class="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur"
					>
						<Bot class="h-5 w-5" />
					</span>
					<span
						class="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full bg-gold ring-2 ring-black/30"
						aria-hidden="true"
					></span>
				</span>
				<div class="relative min-w-0 flex-1 leading-tight">
					<p class="truncate font-display font-bold">{i18n.t('ai_assistant')}</p>
					<p class="mt-0.5 truncate text-xs text-white/80">{businessName} · يرد فورًا</p>
				</div>
				<button
					type="button"
					onclick={() => (open = false)}
					aria-label="Close chat"
					class="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition hover:bg-white/15 active:scale-95"
				>
					<X class="h-5 w-5" />
				</button>
			</div>

			<!-- messages -->
			<div class="flex-1 space-y-2.5 overflow-y-auto bg-background/70 p-4">
				{#each messages as m, i (i)}
					<div class={cn('flex', m.role === 'user' ? 'justify-start' : 'justify-end')}>
						<p
							class={cn(
								'max-w-[85%] whitespace-pre-line break-words rounded-3xl px-4 py-2.5 text-sm leading-relaxed shadow-soft',
								m.role === 'user'
									? 'rounded-es-md bg-primary text-primary-foreground'
									: 'rounded-ee-md border bg-card'
							)}
						>
							{m.content}
						</p>
					</div>
				{/each}
				{#if send.isPending}
					<div class="flex justify-end" aria-live="polite">
						<p
							class="flex items-center gap-2 rounded-3xl rounded-ee-md border bg-card px-4 py-2.5 text-xs text-muted-foreground shadow-soft"
						>
							<span class="flex gap-1" aria-hidden="true">
								<span class="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/70"></span>
								<span
									class="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/70 [animation-delay:150ms]"
								></span>
								<span
									class="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/70 [animation-delay:300ms]"
								></span>
							</span>
							المساعد يكتب…
						</p>
					</div>
				{/if}
			</div>

			{#if failed}
				<div class="border-t bg-card px-3 pt-3">
					<button
						type="button"
						disabled={send.isPending}
						onclick={retryFailed}
						class="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-semibold transition hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
					>
						إعادة المحاولة
					</button>
				</div>
			{/if}

			<!-- quick replies -->
			<div class="flex flex-wrap gap-1.5 border-t bg-card px-3 pt-3">
				{#each quickReplies as reply (reply.text)}
					{@const Icon = reply.icon}
					<button
						type="button"
						disabled={send.isPending}
						onclick={() => quickReply(reply.text)}
						class="inline-flex min-h-9 items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-xs font-semibold transition hover:border-primary/50 hover:bg-accent/60 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
					>
						<Icon class="h-3.5 w-3.5 text-primary" />
						{reply.text}
					</button>
				{/each}
			</div>

			<!-- input -->
			<form onsubmit={submit} class="flex items-center gap-2 bg-card p-3">
				<Input
					bind:value={input}
					placeholder={i18n.t('ai_placeholder')}
					aria-label={i18n.t('ai_placeholder')}
					class="min-h-11 min-w-0 flex-1 rounded-full px-4"
				/>
				<Button
					type="submit"
					size="icon"
					disabled={send.isPending}
					aria-label={i18n.t('send')}
					class="h-11 w-11 shrink-0 rounded-full shadow-soft"
				>
					<Send class="h-5 w-5 rtl:-scale-x-100" />
				</Button>
			</form>
	</Dialog>

	<!-- launcher: small circle on mobile, pill on desktop -->
	<Button
		size="lg"
		class="size-12 min-h-12 rounded-full px-0 py-0 shadow-lift sm:size-auto sm:px-5 sm:py-3 {open
			? 'invisible'
			: ''}"
		onclick={() => (open = !open)}
		aria-expanded={open}
		aria-label={i18n.t('ai_assistant')}
	>
		{#if open}
			<X class="h-5 w-5" />
		{:else}
			<span class="relative shrink-0">
				<Bot class="h-5 w-5" />
				<span
					class="absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-gold ring-2 ring-primary"
					aria-hidden="true"
				></span>
			</span>
		{/if}
		<span class="hidden sm:inline">{i18n.t('ai_assistant')}</span>
	</Button>
</div>
