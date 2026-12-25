<script lang="ts">
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import type { SubmitFunction } from '$app/forms';
	import { createQuery, useQueryClient } from '@tanstack/svelte-query';
	import {
		createTable,
		FlexRender,
		renderSnippet,
		tableFeatures,
		columnFilteringFeature,
		globalFilteringFeature,
		rowSortingFeature,
		rowPaginationFeature,
		createFilteredRowModel,
		createSortedRowModel,
		createPaginatedRowModel,
		filterFns,
		sortFns,
		type ColumnDef
	} from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { Avatar } from '#lib/components/ui/avatar/index.ts';
	import { Select } from '#lib/components/ui/select/index.ts';
	import { i18n } from '#lib/i18n.svelte.ts';
	import { money, fmtDate } from '#lib/shared/format.ts';
	import Search from '@lucide/svelte/icons/search';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import Users from '@lucide/svelte/icons/users';
	import Repeat from '@lucide/svelte/icons/repeat';
	import Wallet from '@lucide/svelte/icons/wallet';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Eye from '@lucide/svelte/icons/eye';
	import X from '@lucide/svelte/icons/x';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Tag from '@lucide/svelte/icons/tag';
	import Star from '@lucide/svelte/icons/star';
	import Phone from '@lucide/svelte/icons/phone';
	import Mail from '@lucide/svelte/icons/mail';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import ArrowUpLeft from '@lucide/svelte/icons/arrow-up-left';
	import { rpc } from '#lib/rpc-client.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type ClientRow = (typeof data.clients)[number];

	const L = (ar: string, en: string) => (i18n.locale === 'ar' ? ar : en);
	const currency = $derived(data.business.currency);
	const tz = $derived(data.business.timezone);

	/* ---------- TanStack Query: SSR initial data + API refetch ---------- */
	const queryClient = useQueryClient();
	const clientsQuery = createQuery(() => ({
		queryKey: ['dashboard', 'clients'],
		initialData: data.clients,
		queryFn: async (): Promise<ClientRow[]> => (await rpc.dashboard.clients()).clients
	}));
	const rows = $derived(clientsQuery.data ?? data.clients);

	// Sync cache when the server load re-runs with a different client set.
	let lastServerSig = '';
	$effect(() => {
		const sig = data.clients.map((c) => `${c.id}:${c.totalBookings}:${c.spent}`).join('|');
		if (sig !== lastServerSig) {
			lastServerSig = sig;
			queryClient.setQueryData(['dashboard', 'clients'], data.clients);
		}
	});

	/* ---------- TanStack Table v9 ---------- */
	const features = tableFeatures({
		columnFilteringFeature,
		globalFilteringFeature,
		rowSortingFeature,
		rowPaginationFeature,
		filteredRowModel: createFilteredRowModel(),
		sortedRowModel: createSortedRowModel(),
		paginatedRowModel: createPaginatedRowModel(),
		filterFns,
		sortFns
	});

	const columns: ColumnDef<typeof features, ClientRow>[] = [
		{
			accessorKey: 'name',
			header: () => L('العميل', 'Client'),
			cell: ({ row }) => renderSnippet(clientCell, { client: row.original })
		},
		{
			id: 'contact',
			accessorFn: (row) => `${row.phone} ${row.email}`,
			header: () => L('التواصل', 'Contact'),
			enableSorting: false,
			cell: ({ row }) => renderSnippet(contactCell, { client: row.original })
		},
		{
			id: 'tags',
			accessorFn: (row) => row.tags.join(' '),
			header: () => L('الوسوم', 'Tags'),
			enableSorting: false,
			// Tag chips filter through this column filter.
			filterFn: (row, _columnId, filterValue) =>
				!filterValue || row.original.tags.includes(filterValue as string),
			cell: ({ row }) => renderSnippet(tagsCell, { client: row.original })
		},
		{ accessorKey: 'visits', header: () => L('الزيارات', 'Visits') },
		{ accessorKey: 'totalBookings', header: () => L('الحجوزات', 'Bookings') },
		{
			accessorKey: 'spent',
			header: () => L('إجمالي الإنفاق', 'Total spent'),
			cell: ({ row }) => renderSnippet(spentCell, { client: row.original })
		},
		{
			accessorKey: 'createdAt',
			header: () => L('عميل منذ', 'Client since'),
			cell: ({ row }) => fmtDate(row.original.createdAt, i18n.locale, tz)
		},
		{
			id: 'actions',
			header: '',
			enableSorting: false,
			cell: ({ row }) => renderSnippet(actionsCell, { client: row.original })
		}
	];

	const table = createTable({
		features,
		columns,
		get data() {
			return rows;
		},
		initialState: {
			pagination: { pageIndex: 0, pageSize: 10 },
			sorting: [{ id: 'spent', desc: true }]
		}
	});

	const pagination = $derived(table.atoms.pagination.get());
	const filteredCount = $derived(table.getFilteredRowModel().rows.length);
	const pageCount = $derived(Math.max(1, table.getPageCount()));

	/* ---------- Search + tag chips ---------- */
	let search = $state('');
	let selectedTag = $state<string | null>(null);

	const allTags = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const c of rows) for (const t of c.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
		return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
	});

	function onSearch(value: string) {
		search = value;
		table.setGlobalFilter(value);
		table.setPageIndex(0);
	}

	function toggleTag(tag: string | null) {
		selectedTag = selectedTag === tag ? null : tag;
		table.getColumn('tags')?.setFilterValue(selectedTag ?? undefined);
		table.setPageIndex(0);
	}

	/* ---------- Header stats ---------- */
	const stats = $derived({
		total: rows.length,
		repeat: rows.filter((c) => c.totalBookings > 1).length,
		spent: rows.reduce((sum, c) => sum + c.spent, 0)
	});

	/* ---------- Add client panel ---------- */
	let showAdd = $state(page.url.searchParams.get('add') === '1');
	let adding = $state(false);

	const addEnhance: SubmitFunction = ({ formElement, cancel }) => {
		if (adding) {
			cancel();
			return;
		}
		if (!formElement.dataset.keyRotation) {
			formElement.dataset.keyRotation = '1';
			formElement.addEventListener('input', () => {
				const key = formElement.querySelector<HTMLInputElement>(
					'input[name="idempotencyKey"]'
				);
				if (key) key.value = crypto.randomUUID();
			});
		}
		adding = true;
		return async ({ result, update, formElement }) => {
			adding = false;
			if (result.type === 'success') {
				const d = result.data as { message?: string } | undefined;
				toast.success(d?.message ?? L('تمت إضافة العميل', 'Client added'));
				formElement.reset();
				// Fresh intent key for the next add (load data is not refreshed).
				const key = formElement.querySelector<HTMLInputElement>(
					'input[name="idempotencyKey"]'
				);
				if (key) key.value = crypto.randomUUID();
				showAdd = false;
				await queryClient.invalidateQueries({ queryKey: ['dashboard', 'clients'] });
				await update({ invalidateAll: false });
			} else if (result.type === 'failure') {
				const d = result.data as { error?: string } | undefined;
				toast.error(d?.error ?? L('تعذّرت إضافة العميل', 'Could not add client'));
				await update({ reset: false });
			} else if (result.type === 'error') {
				toast.error(L('تعذّر الاتصال، حاول مرة أخرى — لن يتكرر الطلب', 'Connection lost, retry — it will not duplicate'));
			} else {
				await update();
			}
		};
	};

</script>

{#snippet clientCell({ client }: { client: ClientRow })}
	<div class="flex items-center gap-3">
		<Avatar name={client.name} class="h-11 w-11 text-sm ring-2 ring-primary/10" />
		<div class="min-w-0">
			<a href="/dashboard/clients/{client.id}" class="block truncate font-bold hover:text-primary">{client.name}</a>
			{#if client.visits >= 3}
				<span class="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-300">
					<Star class="size-3.5 fill-current" strokeWidth={2.1} />{L('عميل مميز', 'VIP client')}
				</span>
			{/if}
		</div>
	</div>
{/snippet}

{#snippet contactCell({ client }: { client: ClientRow })}
	<div class="space-y-0.5 text-sm">
		<a href="tel:{client.phone}" class="flex items-center gap-1.5 font-medium hover:text-primary" dir="ltr">
			<Phone class="size-4 shrink-0 text-primary/70" strokeWidth={2.1} />{client.phone}
		</a>
		{#if client.email}
			<a href="mailto:{client.email}" class="flex max-w-48 items-center gap-1.5 truncate text-xs text-muted-foreground hover:text-primary" dir="ltr">
				<Mail class="size-4 shrink-0 text-primary/70" strokeWidth={2.1} /><span class="truncate">{client.email}</span>
			</a>
		{/if}
	</div>
{/snippet}

{#snippet tagsCell({ client }: { client: ClientRow })}
	<div class="flex max-w-44 flex-wrap gap-1">
		{#each client.tags as tag (tag)}
			<Badge variant="secondary">{tag}</Badge>
		{:else}
			<span class="text-xs text-muted-foreground">—</span>
		{/each}
	</div>
{/snippet}

{#snippet spentCell({ client }: { client: ClientRow })}
	<span class="font-bold">{money(client.spent, currency, i18n.locale)}</span>
{/snippet}

{#snippet actionsCell({ client }: { client: ClientRow })}
	<Button variant="outline" size="sm" href="/dashboard/clients/{client.id}" aria-label={L('عرض ملف العميل', 'View client')}>
		<Eye /> {L('الملف', 'Profile')}
	</Button>
{/snippet}

<div class="space-y-5 sm:space-y-6">
	<header class="flex flex-wrap items-end justify-between gap-4">
		<div class="flex min-w-0 items-start gap-3">
			<span class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/10">
				<Users class="size-6" strokeWidth={2} />
			</span>
			<div class="min-w-0">
				<h1 class="text-[26px] font-extrabold leading-tight sm:text-[32px]">{i18n.t('nav_clients')}</h1>
				<p class="mt-0.5 text-sm text-muted-foreground">
					{L('', 'Your client base: visits, spend and notes in one place.')}
				</p>
			</div>
		</div>
		<Button class="w-full sm:w-auto" onclick={() => (showAdd = !showAdd)}>
			{#if showAdd}<X />{:else}<UserPlus />{/if}
			{L('إضافة عميل', 'Add client')}
		</Button>
	</header>

	<!-- Stats strip -->
	<section class="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
		<Card class="flex items-center gap-3 p-4 sm:p-5">
			<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Users class="size-5" strokeWidth={2.1} /></span>
			<div class="min-w-0">
				<p class="font-display text-2xl font-bold leading-tight">{stats.total}</p>
				<p class="text-xs text-muted-foreground">{L('إجمالي العملاء', 'Total clients')}</p>
			</div>
		</Card>
		<Card class="flex items-center gap-3 p-4 sm:p-5">
			<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground"><Repeat class="size-5" strokeWidth={2.1} /></span>
			<div class="min-w-0">
				<p class="font-display text-2xl font-bold leading-tight">{stats.repeat}</p>
				<p class="text-xs text-muted-foreground">{L('عميل حجز أكثر من مرة', 'Repeat clients')}</p>
			</div>
		</Card>
		<Card class="col-span-2 flex items-center gap-3 p-4 sm:col-span-1 sm:p-5">
			<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gold/25 text-amber-700 dark:text-amber-300"><Wallet class="size-5" strokeWidth={2.1} /></span>
			<div class="min-w-0">
				<p class="font-display break-words text-2xl font-bold leading-tight">{money(stats.spent, currency, i18n.locale)}</p>
				<p class="text-xs text-muted-foreground">{L('إجمالي إنفاق العملاء', 'Total client spend')}</p>
			</div>
		</Card>
	</section>

	<!-- Add client form -->
	{#if showAdd}
		<Card class="glass p-4 sm:p-6">
			<h2 class="mb-4 flex items-center gap-2.5 text-base font-bold sm:text-lg">
				<span class="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><UserPlus class="size-5" strokeWidth={2.1} /></span>
				{L('عميل جديد', 'New client')}
			</h2>
			<form method="POST" action="?/addClient" use:enhance={addEnhance} class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<input type="hidden" name="idempotencyKey" value={data.addClientKey} />
				<div class="space-y-1.5">
					<Label for="client-name">{L('الاسم', 'Name')} *</Label>
					<Input id="client-name" name="name" required placeholder={L('مثال: سارة محمد', 'e.g. Sara Mohamed')} value={form?.values?.name ?? ''} />
				</div>
				<div class="space-y-1.5">
					<Label for="client-phone">{L('رقم الهاتف', 'Phone')} *</Label>
					<Input id="client-phone" name="phone" required dir="ltr" placeholder="+20 1xx xxx xxxx" value={form?.values?.phone ?? ''} />
				</div>
				<div class="space-y-1.5">
					<Label for="client-email">{L('البريد الإلكتروني (اختياري)', 'Email (optional)')}</Label>
					<Input id="client-email" name="email" type="email" dir="ltr" placeholder="name@example.com" value={form?.values?.email ?? ''} />
				</div>
				<div class="space-y-1.5">
					<Label for="client-tags">{L('وسوم (مفصولة بفاصلة)', 'Tags (comma separated)')}</Label>
					<Input id="client-tags" name="tags" placeholder={L('جديد، VIP، يفضّل الصباح', 'new, VIP, mornings')} value={form?.values?.tags ?? ''} />
				</div>
				<div class="space-y-1.5 sm:col-span-2">
					<Label for="client-notes">{L('ملاحظات', 'Notes')}</Label>
					<Textarea id="client-notes" name="notes" placeholder={L('أي شيء تريد تذكّره عن هذا العميل…', 'Anything to remember about this client…')} value={form?.values?.notes ?? ''} />
				</div>
				{#if form?.error}
					<p class="text-sm font-medium text-destructive sm:col-span-2">{form.error}</p>
				{/if}
				<div class="flex flex-wrap gap-2 sm:col-span-2 [&>*]:grow sm:[&>*]:grow-0">
					<Button type="submit" disabled={adding}>
						{#if adding}<LoaderCircle class="animate-spin" />{:else}<UserPlus />{/if}
						{L('حفظ العميل', 'Save client')}
					</Button>
					<Button type="button" variant="ghost" onclick={() => (showAdd = false)}>{i18n.t('cancel')}</Button>
				</div>
			</form>
		</Card>
	{/if}

	<!-- Search + tag chips -->
	<div class="flex flex-wrap items-center gap-2">
		<div class="relative w-full sm:w-80">
			<Search class="pointer-events-none absolute start-3.5 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" strokeWidth={2.1} />
			<Input
				class="rounded-2xl ps-11 shadow-soft"
				placeholder={L('ابحث بالاسم أو الهاتف أو البريد أو الوسم…', 'Search name, phone, email or tag…')}
				value={search}
				oninput={(e) => onSearch(e.currentTarget.value)}
			/>
		</div>
		{#if allTags.length}
			<span class="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-muted-foreground">
				<Tag class="size-[18px] text-primary" strokeWidth={2.1} />{L('الوسوم:', 'Tags:')}
			</span>
			{#each allTags as [tag, count] (tag)}
				<button
					type="button"
					onclick={() => toggleTag(tag)}
					aria-pressed={selectedTag === tag}
					class="inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3.5 py-2 text-[13px] font-semibold shadow-soft transition active:scale-[0.98] {selectedTag === tag
						? 'border-primary bg-primary text-primary-foreground'
						: 'bg-card hover:bg-accent'}"
				>
					{tag} · {count}
				</button>
			{/each}
			{#if selectedTag}
				<button type="button" class="inline-flex min-h-11 cursor-pointer items-center px-2 text-[13px] font-bold text-destructive hover:underline" onclick={() => toggleTag(null)}>
					{L('مسح الوسم', 'Clear tag')}
				</button>
			{/if}
		{/if}
	</div>

	<!-- Table (desktop) / stacked cards (mobile) -->
	<Card class="overflow-hidden">
		<!-- Mobile sort chips -->
		<div class="flex items-center gap-2 overflow-x-auto border-b px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
			<span class="shrink-0 text-xs font-bold text-muted-foreground">{L('ترتيب:', 'Sort:')}</span>
			{#each [{ id: 'spent', label: L('الإنفاق', 'Spend') }, { id: 'visits', label: L('الزيارات', 'Visits') }, { id: 'name', label: L('الاسم', 'Name') }] as opt (opt.id)}
				{@const col = table.getColumn(opt.id)}
				<button
					type="button"
					onclick={(e) => col?.getToggleSortingHandler()?.(e)}
					class="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-3.5 text-[13px] font-semibold transition active:scale-[0.98] {col?.getIsSorted()
						? 'border-primary bg-primary text-primary-foreground'
						: 'bg-card hover:bg-accent'}"
				>
					{opt.label}
					{#if col?.getIsSorted() === 'asc'}
						<ArrowUp class="size-4" strokeWidth={2.2} />
					{:else if col?.getIsSorted() === 'desc'}
						<ArrowDown class="size-4" strokeWidth={2.2} />
					{:else}
						<ArrowUpDown class="size-4 opacity-50" strokeWidth={2.1} />
					{/if}
				</button>
			{/each}
		</div>

		<!-- Mobile cards -->
		<ul class="divide-y lg:hidden">
			{#each table.getRowModel().rows as row (row.id)}
				{@const client = row.original}
				<li>
					<a href="/dashboard/clients/{client.id}" class="block p-4 transition active:bg-muted/60">
						<div class="flex items-center gap-3">
							<Avatar name={client.name} class="h-12 w-12 text-sm ring-2 ring-primary/10" />
							<div class="min-w-0 flex-1">
								<p class="truncate font-bold">{client.name}</p>
								{#if client.visits >= 3}
									<span class="inline-flex items-center gap-1 text-[11px] font-bold text-amber-600 dark:text-amber-300">
										<Star class="size-3.5 fill-current" strokeWidth={2.1} />{L('عميل مميز', 'VIP client')}
									</span>
								{/if}
								<p class="flex items-center gap-1.5 truncate text-xs text-muted-foreground" dir="ltr">
									<Phone class="size-4 shrink-0 text-primary/70" strokeWidth={2.1} />{client.phone}
								</p>
							</div>
							<div class="shrink-0 text-end">
								<p class="font-display text-base font-bold">{money(client.spent, currency, i18n.locale)}</p>
								<p class="text-[11px] text-muted-foreground">{L('إجمالي الإنفاق', 'Total spent')}</p>
							</div>
							<ArrowUpLeft class="size-5 shrink-0 text-muted-foreground ltr:-scale-x-100" strokeWidth={2.1} />
						</div>
						<div class="mt-3 flex flex-wrap items-center gap-1.5">
							<Badge variant="secondary">
								<CalendarCheck />{client.visits} {L('زيارة', 'visits')}
							</Badge>
							<Badge variant="outline">{client.totalBookings} {L('حجز', 'bookings')}</Badge>
							{#each client.tags as tag (tag)}
								<Badge variant="secondary"><Tag />{tag}</Badge>
							{/each}
							<span class="ms-auto text-[11px] text-muted-foreground">
								{L('عميل منذ', 'Since')} {fmtDate(client.createdAt, i18n.locale, tz)}
							</span>
						</div>
					</a>
				</li>
			{:else}
				<li class="px-4 py-12 text-center">
					<div class="flex flex-col items-center gap-2">
						<span class="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/70 text-primary"><Users class="size-7" strokeWidth={2} /></span>
						<p class="font-bold">{rows.length ? L('لا عملاء مطابقين للبحث', 'No clients match your search') : L('لا عملاء بعد', 'No clients yet')}</p>
						<p class="max-w-sm text-sm text-muted-foreground">
							{rows.length
								? L('جرّب كلمة بحث مختلفة أو امسح الوسم المحدد.', 'Try a different search or clear the selected tag.')
								: L('لا عملاء بعد.', 'Clients appear here automatically after their first booking, or add one manually now.')}
						</p>
						{#if !rows.length}
							<Button class="mt-2" onclick={() => (showAdd = true)}><UserPlus /> {L('إضافة أول عميل', 'Add your first client')}</Button>
						{/if}
					</div>
				</li>
			{/each}
		</ul>

		<div class="hidden overflow-x-auto lg:block">
			<table class="w-full min-w-[820px] text-start text-sm">
				<thead class="bg-muted/60">
					{#each table.getHeaderGroups() as group (group.id)}
						<tr>
							{#each group.headers as header (header.id)}
								<th class="px-4 py-3.5 text-start text-[13px] font-bold text-muted-foreground">
									{#if !header.isPlaceholder}
										{#if header.column.getCanSort()}
											<button
												type="button"
												class="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-1 hover:text-foreground"
												onclick={header.column.getToggleSortingHandler()}
											>
												<FlexRender {header} />
												{#if header.column.getIsSorted() === 'asc'}
													<ArrowUp class="size-4" strokeWidth={2.2} />
												{:else if header.column.getIsSorted() === 'desc'}
													<ArrowDown class="size-4" strokeWidth={2.2} />
												{:else}
													<ArrowUpDown class="size-4 opacity-50" strokeWidth={2.1} />
												{/if}
											</button>
										{:else}
											<FlexRender {header} />
										{/if}
									{/if}
								</th>
							{/each}
						</tr>
					{/each}
				</thead>
				<tbody class="divide-y">
					{#each table.getRowModel().rows as row (row.id)}
						<tr
							class="cursor-pointer transition-colors hover:bg-muted/50"
							onclick={(e) => {
								if ((e.target as HTMLElement).closest('a,button')) return;
								goto(`/dashboard/clients/${row.original.id}`);
							}}
						>
							{#each row.getAllCells() as cell (cell.id)}
								<td class="px-4 py-3.5 align-middle"><FlexRender {cell} /></td>
							{/each}
						</tr>
					{:else}
						<tr>
							<td colspan={columns.length} class="px-4 py-14 text-center">
								<div class="flex flex-col items-center gap-2">
									<span class="flex h-16 w-16 items-center justify-center rounded-3xl bg-accent/70 text-primary"><Users class="size-7" strokeWidth={2} /></span>
									<p class="font-bold">
										{rows.length
											? L('لا عملاء مطابقين للبحث', 'No clients match your search')
											: L('لا عملاء بعد', 'No clients yet')}
									</p>
									<p class="max-w-sm text-sm text-muted-foreground">
										{rows.length
											? L('جرّب كلمة بحث مختلفة أو امسح الوسم المحدد.', 'Try a different search or clear the selected tag.')
											: L('لا عملاء بعد.', 'Clients appear here automatically after their first booking, or add one manually now.')}
									</p>
									{#if !rows.length}
										<Button class="mt-2" onclick={() => (showAdd = true)}><UserPlus /> {L('إضافة أول عميل', 'Add your first client')}</Button>
									{/if}
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>

		<!-- Pagination -->
		<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t bg-muted/30 px-4 py-3 text-sm">
			<p class="text-muted-foreground">
				{filteredCount
					? L(
							`عرض ${pagination.pageIndex * pagination.pageSize + 1}–${Math.min(filteredCount, (pagination.pageIndex + 1) * pagination.pageSize)} من ${filteredCount} عميل`,
							`Showing ${pagination.pageIndex * pagination.pageSize + 1}–${Math.min(filteredCount, (pagination.pageIndex + 1) * pagination.pageSize)} of ${filteredCount}`
						)
					: L('لا نتائج', 'No results')}
			</p>
			<div class="flex flex-wrap items-center gap-2">
				<label class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
					{L('في الصفحة', 'Per page')}
					<Select
						aria-label={L('في الصفحة', 'Per page')}
						items={[
							{ value: '10', label: '10' },
							{ value: '20', label: '20' },
							{ value: '50', label: '50' }
						]}
						value={String(pagination.pageSize)}
						onchange={(v) => table.setPageSize(Number(v))}
						class="w-auto px-2.5"
					/>
				</label>
				<Button
					variant="outline"
					size="sm"
					disabled={!table.getCanPreviousPage()}
					onclick={() => table.previousPage()}
					aria-label={L('الصفحة السابقة', 'Previous page')}
				>
					<ChevronRight class="rtl:hidden" /><ChevronLeft class="hidden rtl:block" />
				</Button>
				<span class="min-w-16 text-center text-xs font-semibold">
					{L(`صفحة ${pagination.pageIndex + 1} من ${pageCount}`, `Page ${pagination.pageIndex + 1} of ${pageCount}`)}
				</span>
				<Button
					variant="outline"
					size="sm"
					disabled={!table.getCanNextPage()}
					onclick={() => table.nextPage()}
					aria-label={L('الصفحة التالية', 'Next page')}
				>
					<ChevronLeft class="rtl:hidden" /><ChevronRight class="hidden rtl:block" />
				</Button>
			</div>
		</div>
	</Card>
</div>
