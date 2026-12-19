<script lang="ts">
	import { goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import Bell from '@lucide/svelte/icons/bell';
	import Bot from '@lucide/svelte/icons/bot';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import Check from '@lucide/svelte/icons/check';
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Lock from '@lucide/svelte/icons/lock';
	import Mail from '@lucide/svelte/icons/mail';
	import Rocket from '@lucide/svelte/icons/rocket';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import BadgeCheck from '@lucide/svelte/icons/badge-check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import User from '@lucide/svelte/icons/user';
	import UserPlus from '@lucide/svelte/icons/user-plus';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import LocaleToggle from '#lib/components/LocaleToggle.svelte';
	import { signUp } from '#lib/auth-client.ts';
	import { cn } from '#lib/utils.ts';

	let name = $state('');
	let email = $state('');
	let password = $state('');
	let confirm = $state('');
	let showPassword = $state(false);
	let loading = $state(false);
	let errorMsg = $state('');

	const checks = $derived([
		{ ok: password.length >= 8, label: '٨ أحرف على الأقل' },
		{ ok: /[A-Za-z]/.test(password) && /\d/.test(password), label: 'حروف وأرقام' },
		{ ok: confirm.length > 0 && confirm === password, label: 'تطابق كلمتي المرور' }
	]);

	async function submit(e: Event) {
		e.preventDefault();
		errorMsg = '';
		if (name.trim().length < 2) {
			errorMsg = 'اكتب اسمك الكامل للمتابعة.';
			return;
		}
		if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
			errorMsg = 'اكتب بريدًا إلكترونيًا صحيحًا.';
			return;
		}
		if (password.length < 8) {
			errorMsg = 'كلمة المرور يجب أن تكون ٨ أحرف على الأقل.';
			return;
		}
		if (confirm !== password) {
			errorMsg = 'كلمتا المرور غير متطابقتين.';
			return;
		}
		loading = true;
		try {
			const { error } = await signUp.email({
				name: name.trim(),
				email: email.trim(),
				password
			});
			if (error) {
				errorMsg =
					error.status === 422 || /exist/i.test(error.message ?? '')
						? 'هذا البريد مسجّل بالفعل. جرّب تسجيل الدخول بدلًا من إنشاء حساب جديد.'
						: (error.message ?? 'تعذّر إنشاء الحساب، حاول مرة أخرى.');
				toast.error(errorMsg);
				return;
			}
			toast.success('تم إنشاء حسابك، لنجهّز منشأتك الآن');
			await goto('/onboarding', { invalidateAll: true });
		} catch {
			errorMsg = 'حدث خطأ غير متوقع، تحقق من اتصالك وحاول مرة أخرى.';
			toast.error(errorMsg);
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
	<title>إنشاء حساب مجاني — موعد | Mawid AI</title>
	<meta
		name="description"
		content="أنشئ حسابك في موعد واحصل على صفحة حجز ذكية ومساعد ذكاء اصطناعي لمنشأتك خلال دقائق."
	/>
</svelte:head>

<div class="mesh-bg grid min-h-dvh grid-cols-1 lg:grid-cols-2">
	<!-- form side -->
	<div class="flex min-h-dvh flex-col px-4 py-4 sm:px-8 sm:py-5 lg:min-h-0">
		<header class="flex items-center justify-between gap-2">
			<Logo />
			<div class="flex shrink-0 items-center gap-1.5">
				<LocaleToggle />
				<ThemeToggle />
			</div>
		</header>

		<div class="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8 sm:py-10">
			<div class="animate-fade-up">
				<span
					class="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-bold text-accent-foreground"
				>
					<BadgeCheck class="h-4 w-4" />
					ابدأ مجانًا — دون بطاقة ائتمان
				</span>
				<h1 class="mt-4 text-[1.7rem] font-bold leading-tight sm:text-3xl">
					أنشئ حسابك في <span class="text-gradient">موعد</span>
				</h1>
				<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
					دقيقتان فقط وتصبح لديك صفحة حجز احترافية ومساعد ذكي يستقبل عملاءك على مدار الساعة.
				</p>
			</div>

			<Card class="glass animate-fade-up mt-6 overflow-hidden rounded-3xl shadow-lift sm:mt-7">
				<div class="brand-panel h-1.5" aria-hidden="true"></div>
				<div class="p-5 sm:p-7">
					{#if errorMsg}
						<p
							role="alert"
							class="mb-4 flex items-start gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium leading-relaxed text-destructive"
						>
							<CircleAlert class="mt-0.5 h-[18px] w-[18px] shrink-0" />
							<span class="min-w-0">{errorMsg}</span>
						</p>
					{/if}

					<form onsubmit={submit} novalidate class="space-y-4">
						<div class="space-y-1.5">
							<Label for="name">الاسم الكامل</Label>
							<div class="relative">
								<User
									class="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id="name"
									autocomplete="name"
									class="ps-11"
									placeholder="مثال: سارة النجار"
									bind:value={name}
									disabled={loading}
									required
								/>
							</div>
						</div>

						<div class="space-y-1.5">
							<Label for="email">البريد الإلكتروني</Label>
							<div class="relative">
								<Mail
									class="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id="email"
									type="email"
									autocomplete="email"
									dir="ltr"
									class="ps-11 text-left"
									placeholder="you@business.com"
									bind:value={email}
									disabled={loading}
									required
								/>
							</div>
						</div>

						<div class="space-y-1.5">
							<Label for="password">كلمة المرور</Label>
							<div class="relative">
								<Lock
									class="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id="password"
									type={showPassword ? 'text' : 'password'}
									autocomplete="new-password"
									dir="ltr"
									class="ps-11 pe-12 text-left"
									placeholder="••••••••"
									bind:value={password}
									disabled={loading}
									required
								/>
								<button
									type="button"
									class="absolute end-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
									onclick={() => (showPassword = !showPassword)}
									aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
								>
									{#if showPassword}<EyeOff class="h-5 w-5" />{:else}<Eye class="h-5 w-5" />{/if}
								</button>
							</div>
							<ul class="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-xs">
								{#each checks as check (check.label)}
									<li
										class={cn(
											'flex items-center gap-1 transition-colors',
											check.ok
												? 'font-semibold text-emerald-600 dark:text-emerald-400'
												: 'text-muted-foreground'
										)}
									>
										<Check class="h-3.5 w-3.5" />
										{check.label}
									</li>
								{/each}
							</ul>
						</div>

						<div class="space-y-1.5">
							<Label for="confirm">تأكيد كلمة المرور</Label>
							<div class="relative">
								<Lock
									class="pointer-events-none absolute start-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground"
								/>
								<Input
									id="confirm"
									type={showPassword ? 'text' : 'password'}
									autocomplete="new-password"
									dir="ltr"
									class="ps-11 text-left"
									placeholder="••••••••"
									bind:value={confirm}
									disabled={loading}
									required
								/>
							</div>
						</div>

						<Button
							type="submit"
							size="lg"
							class="min-h-12 w-full rounded-2xl text-base shadow-lift"
							disabled={loading}
						>
							{#if loading}
								<LoaderCircle class="h-5 w-5 animate-spin" />
								جارٍ إنشاء حسابك…
							{:else}
								<UserPlus class="h-5 w-5" />
								إنشاء الحساب والمتابعة
							{/if}
						</Button>
					</form>

					<p class="mt-6 text-center text-sm text-muted-foreground">
						لديك حساب بالفعل؟
						<a href="/login" class="font-bold text-primary hover:underline">سجّل دخولك</a>
					</p>
					<p class="mt-3 text-center text-sm text-muted-foreground">
						تريد التجربة أولًا؟
						<a
							href="/login?demo=1"
							class="inline-flex min-h-11 items-center gap-1 font-bold text-amber-600 hover:underline dark:text-amber-400"
						>
							<Rocket class="h-4 w-4" />
							ادخل الديمو بنقرة واحدة
						</a>
					</p>
				</div>
			</Card>

			<p
				class="mt-5 flex items-center justify-center gap-1.5 text-center text-xs leading-relaxed text-muted-foreground"
			>
				<ShieldCheck class="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
				بياناتك مشفّرة وآمنة، ويمكنك إلغاء حسابك في أي وقت.
			</p>
		</div>
	</div>

	<!-- pitch side -->
	<aside class="brand-panel relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-center lg:px-14 lg:py-16">
		<div class="pattern-bg pointer-events-none absolute inset-0 opacity-50"></div>
		<div
			class="pointer-events-none absolute -end-24 -top-24 h-96 w-96 rounded-full bg-emerald-300/20 blur-3xl"
		></div>
		<div
			class="pointer-events-none absolute -bottom-32 -start-16 h-96 w-96 rounded-full bg-amber-300/20 blur-3xl"
		></div>

		<div class="relative">
			<span
				class="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold ring-1 ring-white/20 backdrop-blur"
			>
				<Bot class="h-[18px] w-[18px]" />
				حجز ذكي وإدارة عملاء بالذكاء الاصطناعي
			</span>
			<h2 class="mt-6 text-4xl font-bold leading-snug xl:text-5xl">
				منشأتك تستحق<br />
				<span class="text-amber-300">استقبالًا لا ينام.</span>
			</h2>
			<p class="mt-4 max-w-lg leading-relaxed text-white/85">
				انضم إلى عيادات وصالونات ومستشارين يديرون حجوزاتهم بموعد: صفحة حجز عربية أنيقة، مساعد ذكي،
				وتذكيرات تلقائية — كل ذلك يبدأ من هنا.
			</p>

			<ul class="mt-9 space-y-4">
				<li class="flex items-start gap-3.5">
					<span
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur"
					>
						<CalendarCheck class="h-5 w-5" />
					</span>
					<span>
						<span class="block font-bold">صفحة حجز خاصة بمنشأتك</span>
						<span class="text-sm text-white/75">
							رابط واحد تشاركه في واتساب وإنستجرام، وحجز في أقل من دقيقة.
						</span>
					</span>
				</li>
				<li class="flex items-start gap-3.5">
					<span
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur"
					>
						<Bot class="h-5 w-5" />
					</span>
					<span>
						<span class="block font-bold">مساعد ذكي يرد ويحجز ٢٤/٧</span>
						<span class="text-sm text-white/75">يجيب عن الأسعار والتوافر ويُكمل الحجز دون تدخّلك.</span>
					</span>
				</li>
				<li class="flex items-start gap-3.5">
					<span
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur"
					>
						<Bell class="h-5 w-5" />
					</span>
					<span>
						<span class="block font-bold">تذكيرات تقلّل الغياب</span>
						<span class="text-sm text-white/75">رسائل واتساب وبريد تلقائية قبل كل موعد.</span>
					</span>
				</li>
				<li class="flex items-start gap-3.5">
					<span
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur"
					>
						<ChartColumn class="h-5 w-5" />
					</span>
					<span>
						<span class="block font-bold">إدارة عملاء وتقارير</span>
						<span class="text-sm text-white/75">سجلّ كامل لكل عميل وإيراداتك بنظرة واحدة.</span>
					</span>
				</li>
			</ul>

			<div class="mt-11 grid max-w-lg grid-cols-3 gap-3">
				<div class="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 backdrop-blur">
					<p class="font-display text-2xl font-bold" dir="ltr">24/7</p>
					<p class="mt-1 text-xs text-white/80">حجز واستقبال ذكي</p>
				</div>
				<div class="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 backdrop-blur">
					<p class="font-display text-2xl font-bold">دقيقتان</p>
					<p class="mt-1 text-xs text-white/80">لإعداد منشأتك بالكامل</p>
				</div>
				<div class="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 backdrop-blur">
					<p class="font-display text-2xl font-bold" dir="ltr">-40%</p>
					<p class="mt-1 text-xs text-white/80">مواعيد فائتة مع التذكيرات</p>
				</div>
			</div>
		</div>
	</aside>
</div>
