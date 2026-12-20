<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from 'svelte-sonner';
	import Bell from '@lucide/svelte/icons/bell';
	import Bot from '@lucide/svelte/icons/bot';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import LoaderCircle from '@lucide/svelte/icons/loader-circle';
	import Lock from '@lucide/svelte/icons/lock';
	import LogIn from '@lucide/svelte/icons/log-in';
	import Mail from '@lucide/svelte/icons/mail';
	import Rocket from '@lucide/svelte/icons/rocket';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import LocaleToggle from '#lib/components/LocaleToggle.svelte';
	import { signIn } from '#lib/auth-client.ts';

	const DEMO_EMAIL = 'demo@mawid.app';
	const DEMO_PASSWORD = 'demo1234';

	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let loading = $state(false);
	let demoLoading = $state(false);
	let errorMsg = $state('');

	async function doSignIn(mail: string, pass: string, isDemo = false) {
		if (isDemo) demoLoading = true;
		else loading = true;
		errorMsg = '';
		try {
			const { error } = await signIn.email({ email: mail.trim(), password: pass });
			if (error) {
				errorMsg =
					error.status === 401
						? 'البريد الإلكتروني أو كلمة المرور غير صحيحة. تحقق وحاول مرة أخرى.'
						: (error.message ?? 'تعذّر تسجيل الدخول، حاول مرة أخرى.');
				toast.error(errorMsg);
				return;
			}
			toast.success(isDemo ? 'أهلًا بك في الديمو' : 'أهلًا بعودتك');
			await goto('/dashboard', { invalidateAll: true });
		} catch {
			errorMsg = 'حدث خطأ غير متوقع، تحقق من اتصالك وحاول مرة أخرى.';
			toast.error(errorMsg);
		} finally {
			loading = false;
			demoLoading = false;
		}
	}

	function submit(e: Event) {
		e.preventDefault();
		if (!email.trim() || !password) {
			errorMsg = 'اكتب البريد الإلكتروني وكلمة المرور للمتابعة.';
			return;
		}
		doSignIn(email, password);
	}

	onMount(() => {
		if (page.url.searchParams.get('demo') === '1') {
			email = DEMO_EMAIL;
			password = DEMO_PASSWORD;
			doSignIn(DEMO_EMAIL, DEMO_PASSWORD, true);
		}
	});

	const busy = $derived(loading || demoLoading);
</script>

<svelte:head>
	<title>تسجيل الدخول — موعد | Mawid AI</title>
	<meta name="description" content="سجّل دخولك إلى لوحة تحكم موعد لإدارة حجوزاتك وعملائك." />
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
				<h1 class="text-[1.7rem] font-bold leading-tight sm:text-3xl">
					أهلًا بعودتك إلى <span class="text-gradient">موعد</span>
				</h1>
				<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
					سجّل دخولك لمتابعة حجوزات اليوم، عملائك، ومساعدك الذكي — كل شيء في مكان واحد.
				</p>
			</div>

			<Card class="glass animate-fade-up mt-6 overflow-hidden rounded-3xl shadow-lift sm:mt-7">
				<div class="brand-panel h-1.5" aria-hidden="true"></div>
				<div class="p-5 sm:p-7">
					<!-- one-click demo -->
					<Button
						variant="gold"
						size="lg"
						class="min-h-12 w-full rounded-2xl text-base shadow-lift"
						disabled={busy}
						onclick={() => doSignIn(DEMO_EMAIL, DEMO_PASSWORD, true)}
					>
						{#if demoLoading}
							<LoaderCircle class="h-5 w-5 animate-spin" />
							جارٍ فتح الديمو…
						{:else}
							<Rocket class="h-5 w-5" />
							دخول تجريبي بنقرة واحدة
						{/if}
					</Button>
					<p class="mt-2.5 text-center text-xs leading-relaxed text-muted-foreground">
						جرّب لوحة تحكم كاملة ببيانات حقيقية — دون إنشاء حساب.
						<span class="mt-1 block break-all font-mono" dir="ltr">{DEMO_EMAIL} · {DEMO_PASSWORD}</span>
					</p>

					<div class="my-6 flex items-center gap-3 text-xs text-muted-foreground" aria-hidden="true">
						<span class="h-px flex-1 bg-border"></span>
						أو سجّل دخولك بحسابك
						<span class="h-px flex-1 bg-border"></span>
					</div>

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
									disabled={busy}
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
									autocomplete="current-password"
									dir="ltr"
									class="ps-11 pe-12 text-left"
									placeholder="••••••••"
									bind:value={password}
									disabled={busy}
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
						</div>

						<Button
							type="submit"
							size="lg"
							class="min-h-12 w-full rounded-2xl text-base shadow-lift"
							disabled={busy}
						>
							{#if loading}
								<LoaderCircle class="h-5 w-5 animate-spin" />
								جارٍ تسجيل الدخول…
							{:else}
								<LogIn class="h-5 w-5 rtl:-scale-x-100" />
								تسجيل الدخول
							{/if}
						</Button>
					</form>

					<p class="mt-6 text-center text-sm text-muted-foreground">
						ليس لديك حساب بعد؟
						<a href="/signup" class="font-bold text-primary hover:underline">أنشئ حسابك مجانًا</a>
					</p>
				</div>
			</Card>

			<p
				class="mt-5 flex items-center justify-center gap-1.5 text-center text-xs leading-relaxed text-muted-foreground"
			>
				<ShieldCheck class="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
				اتصال آمن ومشفّر — بياناتك وبيانات عملائك في أمان.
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
				مواعيدك تمتلئ…<br />
				<span class="text-amber-300">وأنت مرتاح البال.</span>
			</h2>
			<p class="mt-4 max-w-lg leading-relaxed text-white/85">
				صفحة حجز عربية أنيقة، مساعد ذكي يرد على عملائك ويحجز لهم على مدار الساعة، وتذكيرات تلقائية
				تقلّل المواعيد الفائتة — مصممة للعيادات والصالونات والمستشارين.
			</p>

			<ul class="mt-9 space-y-4">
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
						<span class="block font-bold">تذكيرات واتساب تلقائية</span>
						<span class="text-sm text-white/75">قبل الموعد بـ٢٤ ساعة وساعة واحدة، فتقلّ الغيابات.</span>
					</span>
				</li>
				<li class="flex items-start gap-3.5">
					<span
						class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/20 backdrop-blur"
					>
						<ChartColumn class="h-5 w-5" />
					</span>
					<span>
						<span class="block font-bold">لوحة تحكم وإدارة عملاء</span>
						<span class="text-sm text-white/75">إيرادات، عملاء متكررون، ونسب حضور — بنظرة واحدة.</span>
					</span>
				</li>
			</ul>

			<div class="mt-11 grid max-w-lg grid-cols-3 gap-3">
				<div class="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 backdrop-blur">
					<p class="font-display text-2xl font-bold" dir="ltr">24/7</p>
					<p class="mt-1 text-xs text-white/80">حجز واستقبال ذكي</p>
				</div>
				<div class="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 backdrop-blur">
					<p class="flex items-center justify-center gap-1 font-display text-2xl font-bold">
						<CalendarCheck class="h-5 w-5" /> &lt;١
					</p>
					<p class="mt-1 text-xs text-white/80">دقيقة لإتمام الحجز</p>
				</div>
				<div class="rounded-3xl bg-white/10 p-4 text-center ring-1 ring-white/15 backdrop-blur">
					<p class="font-display text-2xl font-bold" dir="ltr">-40%</p>
					<p class="mt-1 text-xs text-white/80">مواعيد فائتة مع التذكيرات</p>
				</div>
			</div>
		</div>
	</aside>
</div>
