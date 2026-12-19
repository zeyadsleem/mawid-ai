<script lang="ts">
	import { untrack } from 'svelte';
	import { createMutation } from '@tanstack/svelte-query';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import Send from '@lucide/svelte/icons/send-horizontal';
	import X from '@lucide/svelte/icons/x';
	import Bot from '@lucide/svelte/icons/bot';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { cn } from '#lib/utils.ts';

	let { slug, businessName }: { slug: string; businessName: string } = $props();
	let open = $state(false);
	let input = $state('');
	let conversationId = $state<string | undefined>(undefined);
	let messages = $state<{ role: 'user' | 'assistant'; content: string }[]>([
		{
			role: 'assistant',
			content: untrack(() => `أهلًا بك في ${businessName} 👋 اسألني عن الأسعار أو المواعيد المتاحة، أو اكتب «احجز» وسأساعدك.`)
		}
	]);

	const send = createMutation(() => ({
		mutationFn: async (message: string) => {
			const res = await fetch(`/api/public/${slug}/chat`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ message, conversationId })
			});
			if (!res.ok) throw new Error('chat failed');
			return res.json() as Promise<{ conversationId: string; reply: string }>;
		},
		onSuccess: (data) => {
			conversationId = data.conversationId;
			messages = [...messages, { role: 'assistant', content: data.reply }];
		},
		onError: () => {
			messages = [...messages, { role: 'assistant', content: 'عذرًا، حدث خطأ. حاول مرة أخرى أو اتصل بنا مباشرة.' }];
		}
	}));

	function submit(e: Event) {
		e.preventDefault();
		const text = input.trim();
		if (!text || send.isPending) return;
		messages = [...messages, { role: 'user', content: text }];
		input = '';
		send.mutate(text);
	}
</script>

<div class="fixed bottom-5 end-5 z-50 flex flex-col items-end gap-3">
	{#if open}
		<div class="glass animate-fade-up flex h-[28rem] w-[min(24rem,calc(100vw-2.5rem))] flex-col overflow-hidden rounded-3xl shadow-2xl">
			<div class="flex items-center gap-3 bg-gradient-to-l from-teal-600 to-teal-800 px-4 py-3 text-white">
				<span class="flex h-9 w-9 items-center justify-center rounded-full bg-white/20"><Bot class="h-5 w-5" /></span>
				<div class="flex-1 leading-tight">
					<p class="font-bold">{i18n.t('ai_assistant')}</p>
					<p class="text-xs text-teal-100">{businessName} · يرد فورًا</p>
				</div>
				<button onclick={() => (open = false)} aria-label="Close chat" class="rounded-full p-1 hover:bg-white/20">
					<X class="h-5 w-5" />
				</button>
			</div>
			<div class="flex-1 space-y-3 overflow-y-auto bg-background/60 p-4">
				{#each messages as m, i (i)}
					<div class={cn('flex', m.role === 'user' ? 'justify-start' : 'justify-end')}>
						<p
							class={cn(
								'max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
								m.role === 'user'
									? 'rounded-br-md bg-primary text-primary-foreground'
									: 'rounded-bl-md border bg-card'
							)}
						>
							{m.content}
						</p>
					</div>
				{/each}
				{#if send.isPending}
					<p class="text-end text-xs text-muted-foreground">المساعد يكتب…</p>
				{/if}
			</div>
			<form onsubmit={submit} class="flex gap-2 border-t bg-card p-3">
				<Input bind:value={input} placeholder={i18n.t('ai_placeholder')} aria-label={i18n.t('ai_placeholder')} />
				<Button type="submit" size="icon" disabled={send.isPending} aria-label={i18n.t('send')}>
					<Send class="h-4 w-4 rtl:-scale-x-100" />
				</Button>
			</form>
		</div>
	{/if}
	<Button size="lg" class="rounded-full shadow-xl shadow-teal-700/30" onclick={() => (open = !open)}>
		<Sparkles class="h-5 w-5" />
		{i18n.t('ai_assistant')}
	</Button>
</div>
