<script lang="ts">
	import { i18n } from '#lib/i18n.svelte.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import Logo from '#lib/features/brand/Logo.svelte';
	import ThemeToggle from '#lib/features/brand/ThemeToggle.svelte';
	import LocaleToggle from '#lib/features/brand/LocaleToggle.svelte';
	import { offer, faqs } from '#lib/shared/site-content.ts';
	import Seo from '#lib/features/seo/Seo.svelte';
	import { SITE_URL } from '#lib/shared/seo.ts';

	import Bot from '@lucide/svelte/icons/bot';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Users from '@lucide/svelte/icons/users';
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import Globe from '@lucide/svelte/icons/globe';
	import Bell from '@lucide/svelte/icons/bell';
	import Check from '@lucide/svelte/icons/check';
	import CheckCheck from '@lucide/svelte/icons/check-check';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Menu from '@lucide/svelte/icons/menu';
	import X from '@lucide/svelte/icons/x';
	import Link2 from '@lucide/svelte/icons/link-2';
	import Clock from '@lucide/svelte/icons/clock';
	import TrendingUp from '@lucide/svelte/icons/trending-up';
	import BadgeCheck from '@lucide/svelte/icons/badge-check';

	let { data }: { data: { user: { id: string; name: string; email: string } | null; business: { name: string; slug: string } | null } } = $props();

	let menuOpen = $state(false);
	const isAr = $derived(i18n.locale === 'ar');
	const ctaHref = $derived(data.user ? '/dashboard' : '/signup');
	const ctaLabel = $derived(data.user ? i18n.t('nav_dashboard') : i18n.t('nav_start'));

	const copy = {
		ar: {
			title: 'موعد | حجز ذكي وإدارة عملاء بالذكاء الاصطناعي',
			description: 'موعد هو نظام الحجز وإدارة العملاء العربي أولًا للعيادات والصالونات والاستشاريين: مساعد ذكي يرد ويحجز، تذكيرات واتساب، ولوحة تحكم واحدة.',
			heroTitleA: 'عملاؤك يحجزون في أي وقت…',
			heroTitleB: 'ركّز على شغلك',
			heroSub: 'صفحة حجز عربية، مساعد ذكي يحجز لعملائك، وتذكيرات واتساب — في مكان واحد.',
			heroDemo: 'شاهد صفحة حجز حية',
			heroDemoLogin: 'أو ادخل لوحة التحكم التجريبية',
			featuresTitle: 'المميزات',
			howTitle: 'كيف يعمل؟',
			aiTitle: 'المساعد الذكي',
			aiSub: 'يعرف خدماتك وأسعارك ومواعيدك الحقيقية، ويؤكد الحجز فورًا.',
			pricingTitle: 'عرض واحد، من غير لف ودوران',
			pricingSub: '4,900 جنيه للسنة الأولى شاملة الإعداد لمؤسسة أو فرع واحد، والتجديد 2,900 جنيه في السنة. من غير دفعات شهرية.',
			setupTitle: 'العرض الكامل',
			setupPrice: '4,900 ج.م — السنة الأولى',
			setupDesc: 'شاملة الإعداد لمؤسسة أو فرع واحد: صفحة حجز بهوية مؤسستك، إدخال الخدمات والموظفين والمواعيد الأولية، المساعد وCRM ولوحة التحكم، التدريب، الاستضافة، الدعم الأساسي وإصلاح الأخطاء، وتصدير البيانات. التجديد 2,900 جنيه في السنة.',
			pricingNote: 'غير شامل: عمولات الدفع، الدومين المدفوع، الموقع الكامل، الفروع الإضافية، والتطوير المخصص.',
			freeNote: '4,900 ج.م للسنة الأولى شاملة الإعداد — والتجديد 2,900 ج.م/سنة',
			problemTitle: 'الحجز اليدوي بيضيّع عملاء',
			problemSub: 'مكالمات ورسائل متفرقة، مواعيد بتتنسي، وحجز مزدوج. موعد بيجمع كل ده في صفحة واحدة ولوحة واحدة.',
			beforeTitle: 'قبل موعد',
			afterTitle: 'مع موعد',
			before: ['حجز بالمكالمات والرسائل المتفرقة','مواعيد بتتنسي من غير تذكير','خطر الحجز المزدوج','بيانات العملاء متبعثرة'],
			after: ['صفحة حجز واحدة يشاركها العميل في أي وقت','تأكيد وتذكير واتساب تلقائي','منع تلقائي للحجز المزدوج','عملاء وتقارير في لوحة واحدة'],
			includedTitle: 'إيه اللي يشمله الـ4,900 جنيه؟',
			faqTitle: 'الأسئلة الشائعة',
			finalTitle: 'ابدأ اليوم',
			finalSub: 'أنشئ صفحة حجزك في دقائق.',
			footerProduct: 'المنتج',
			footerStart: 'ابدأ',
			rights: 'جميع الحقوق محفوظة.',
			dashHello: 'صباح الخير، عيادة نور',
			dashSub: 'لديك 14 موعدًا اليوم',
			dashKpis: [
				{ label: 'حجوزات اليوم', value: '14' },
				{ label: 'عملاء جدد', value: '6' },
				{ label: 'نسبة الحضور', value: '94%' }
			],
			dashWeek: 'حجوزات الأسبوع',
			confirmed: 'تم تأكيد الحجز',
			confirmedSub: 'تنظيف أسنان · اليوم 4:30 م',
			chatQ: 'عايزة أحجز تنظيف أسنان بكرة بعد الشغل، فيه مواعيد؟',
			chatA: 'أهلًا بيكي! متاح بكرة 5:00 أو 6:30 مساءً مع د. سارة. تحبي أي وقت؟',
			chatQ2: '5 تمام',
			chatA2: 'تم الحجز! هنبعتلك تذكير واتساب قبل الموعد.',
			aiOnline: 'المساعد الذكي · متصل الآن',
			reminder: 'تذكير واتساب أُرسل'
		},
		en: {
			title: 'Mawid | AI booking & client CRM, Arabic-first',
			description: 'Mawid is the Arabic-first booking and client CRM for clinics, salons and consultants: an AI receptionist that answers and books, WhatsApp reminders, and one clean dashboard.',
			heroTitleA: 'Clients book anytime…',
			heroTitleB: 'you focus on the work',
			heroSub: 'An Arabic booking page, an AI assistant that books for your clients, and WhatsApp reminders — in one place.',
			heroDemo: 'See a live booking page',
			heroDemoLogin: 'or open the demo dashboard',
			featuresTitle: 'Features',
			howTitle: 'How it works',
			aiTitle: 'AI receptionist',
			aiSub: 'Knows your real services, prices and availability, and confirms instantly.',
			pricingTitle: 'One offer, no runaround',
			pricingSub: '4,900 EGP for the first year including setup for one institution or branch; renewal is 2,900 EGP per year. No monthly payments.',
			setupTitle: 'The complete offer',
			setupPrice: '4,900 EGP — first year',
			setupDesc: 'Includes setup for one institution or branch: a booking page in your brand, initial services, staff and hours, the assistant, CRM and dashboard, training, hosting, basic support and bug fixes, and data export. Renewal is 2,900 EGP per year.',
			pricingNote: 'Not included: payment commissions, a paid domain, a full website, extra branches, or custom development.',
			freeNote: '4,900 EGP first year including setup — renewal 2,900 EGP/year',
			problemTitle: 'Manual booking loses clients',
			problemSub: 'Scattered calls and messages, forgotten appointments, double bookings. Mawid brings it into one page and one dashboard.',
			beforeTitle: 'Before Mawid',
			afterTitle: 'With Mawid',
			before: ['Bookings scattered across calls and chats','Appointments forgotten with no reminder','Double-booking risk','Client data all over the place'],
			after: ['One booking page clients use anytime','Automatic WhatsApp confirmation and reminders','Automatic double-booking prevention','Clients and reports in one dashboard'],
			includedTitle: 'What does the 4,900 EGP include?',
			faqTitle: 'FAQ',
			finalTitle: 'Start today',
			finalSub: 'Create your booking page in minutes.',
			footerProduct: 'Product',
			footerStart: 'Get started',
			rights: 'All rights reserved.',
			dashHello: 'Good morning, Noor Clinic',
			dashSub: 'You have 14 appointments today',
			dashKpis: [
				{ label: 'Bookings today', value: '14' },
				{ label: 'New clients', value: '6' },
				{ label: 'Show-up rate', value: '94%' }
			],
			dashWeek: 'Bookings this week',
			confirmed: 'Booking confirmed',
			confirmedSub: 'Dental cleaning · Today 4:30 PM',
			chatQ: 'I’d like a dental cleaning tomorrow after work — any slots?',
			chatA: 'Welcome! Tomorrow at 5:00 or 6:30 PM with Dr. Sara is available. Which suits you?',
			chatQ2: '5 is perfect',
			chatA2: 'Booked! We’ll send a WhatsApp reminder before your visit.',
			aiOnline: 'AI assistant · online now',
			reminder: 'WhatsApp reminder sent'
		}
	} as const;

	const c = $derived(copy[i18n.locale]);


	const features = [
		{
			icon: Bot,
			ar: { t: 'مساعد استقبال ذكي', d: 'يرد ويحجز في تقويمك، بالعربية والإنجليزية، 24/7.' },
			en: { t: 'AI receptionist', d: 'Answers and books into your calendar, in Arabic and English, 24/7.' }
		},
		{
			icon: CalendarCheck,
			ar: { t: 'حجز ذكي بدون تعارض', d: 'أوقات متاحة فقط، ومنع تلقائي للحجز المزدوج.' },
			en: { t: 'Smart, conflict-free booking', d: 'Real availability only, with double-booking prevention.' }
		},
		{
			icon: MessageCircle,
			ar: { t: 'تذكيرات واتساب', d: 'تأكيد وتذكير قبل الموعد، وإعادة جدولة بضغطة.' },
			en: { t: 'WhatsApp reminders', d: 'Confirmation and reminders, with one-tap rescheduling.' }
		},
		{
			icon: Users,
			ar: { t: 'إدارة عملاء كاملة (CRM)', d: 'زيارات كل عميل وخدماته وملاحظاته في مكان واحد.' },
			en: { t: 'Full client CRM', d: 'Every client’s visits, services and notes in one place.' }
		},
		{
			icon: ChartColumn,
			ar: { t: 'تقارير وتحليلات', d: 'حجوزات وإيرادات ونسبة حضور في لوحة واحدة.' },
			en: { t: 'Reports & analytics', d: 'Bookings, revenue and show-up rate in one dashboard.' }
		},
		{
			icon: Globe,
			ar: { t: 'عربي أولًا + English', d: 'واجهة عربية RTL وإنجليزية كاملة.' },
			en: { t: 'Arabic-first + English', d: 'Full Arabic RTL and English interfaces.' }
		}
	];

	const steps = [
		{
			icon: Link2,
			ar: { t: 'أنشئ صفحة حجزك', d: 'أضف خدماتك وفريقك وساعات عملك.' },
			en: { t: 'Create your booking page', d: 'Add your services, team and hours.' }
		},
		{
			icon: CalendarDays,
			ar: { t: 'شارك الرابط واستقبل الحجوزات', d: 'شاركه في واتساب وإنستغرام.' },
			en: { t: 'Share the link, take bookings', d: 'Share it on WhatsApp and Instagram.' }
		},
		{
			icon: Bell,
			ar: { t: 'تذكيرات تلقائية وحضور أعلى', d: 'تأكيد وتذكير وإعادة جدولة تلقائيًا.' },
			en: { t: 'Automatic reminders, fuller days', d: 'Confirmations, reminders and rescheduling, automatically.' }
		}
	];


	const appointments = [
		{ initials: 'م ح', ar: 'منى حسن — تنظيف أسنان', en: 'Mona Hassan — Dental cleaning', time: '4:30 PM', status: 'confirmed', color: 'bg-teal-500/15 text-teal-700 dark:text-teal-300' },
		{ initials: 'أ س', ar: 'أحمد سمير — تقويم الأسنان', en: 'Ahmed Samir — Orthodontics', time: '5:00 PM', status: 'confirmed', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
		{ initials: 'س ع', ar: 'سارة علي — زراعة الأسنان', en: 'Sara Ali — Implant consult', time: '6:30 PM', status: 'pending', color: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' }
	] as const;

	const bars = [35, 50, 42, 65, 58, 90, 70];

</script>

<Seo
	title={c.title}
	description={c.description}
	path="/"
	locale={isAr ? 'ar_EG' : 'en_US'}
	schema={{
		'@graph': [
			{
				'@type': 'WebSite',
				'@id': `${SITE_URL}/#website`,
				url: SITE_URL,
				name: 'موعد | Mawid',
				inLanguage: ['ar', 'en']
			},
			{
				'@type': 'SoftwareApplication',
				'@id': `${SITE_URL}/#app`,
				name: 'موعد | Mawid',
				applicationCategory: 'BusinessApplication',
				operatingSystem: 'Web',
				url: SITE_URL,
				description: c.description,
				inLanguage: ['ar', 'en'],
				offers: { '@type': 'Offer', name: offer[isAr ? 'ar' : 'en'].t, price: offer.priceEgp, priceCurrency: 'EGP', description: offer[isAr ? 'ar' : 'en'].d }
			},
			{
				'@type': 'FAQPage',
				mainEntity: faqs.map((faq) => ({
					'@type': 'Question',
					name: faq[isAr ? 'ar' : 'en'].q,
					acceptedAnswer: { '@type': 'Answer', text: faq[isAr ? 'ar' : 'en'].a }
				}))
			}
		]
	}}
/>

<div class="min-h-screen bg-background text-foreground">
	<!-- ══════════ Nav ══════════ -->
	<header class="glass sticky top-0 z-50 border-b shadow-[0_8px_30px_-18px_oklch(0.3_0.06_185/0.35)]">
		<div class="mx-auto flex min-h-[64px] max-w-7xl items-center justify-between gap-2 px-3 sm:min-h-[72px] sm:gap-3 sm:px-6 lg:px-8">
			<Logo />
			<nav class="hidden items-center gap-1 lg:flex" aria-label={isAr ? 'التنقل الرئيسي' : 'Main navigation'}>
				<a href="#features" class="rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground">{i18n.t('nav_features')}</a>
				<a href="#how" class="rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground">{isAr ? 'كيف يعمل؟' : 'How it works'}</a>
				<a href="#pricing" class="rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground">{i18n.t('nav_pricing')}</a>
				<a href="#faq" class="rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground">{i18n.t('nav_faq')}</a>
				<a href="/book/noor-clinic" class="rounded-full px-4 py-2.5 text-sm font-semibold text-muted-foreground transition hover:bg-accent hover:text-foreground">{i18n.t('nav_demo')}</a>
			</nav>
			<div class="flex items-center gap-1 sm:gap-2">
				<LocaleToggle />
				<ThemeToggle />
				{#if !data.user}
					<Button href="/login" variant="ghost" class="hidden sm:inline-flex">{i18n.t('nav_login')}</Button>
				{/if}
				<Button href={ctaHref} class="hidden sm:inline-flex">{ctaLabel}</Button>
				<Button variant="ghost" size="icon" class="lg:hidden" aria-label={isAr ? 'فتح القائمة' : 'Open menu'} aria-expanded={menuOpen} onclick={() => (menuOpen = !menuOpen)}>
					{#if menuOpen}<X class="h-5 w-5" />{:else}<Menu class="h-5 w-5" />{/if}
				</Button>
			</div>
		</div>
		{#if menuOpen}
			<nav class="border-t px-4 py-3 lg:hidden" aria-label={isAr ? 'قائمة الجوال' : 'Mobile navigation'}>
				<div class="flex flex-col gap-1">
					<a href="#features" onclick={() => (menuOpen = false)} class="flex min-h-11 items-center rounded-xl px-4 py-2.5 font-semibold hover:bg-accent">{i18n.t('nav_features')}</a>
					<a href="#how" onclick={() => (menuOpen = false)} class="flex min-h-11 items-center rounded-xl px-4 py-2.5 font-semibold hover:bg-accent">{isAr ? 'كيف يعمل؟' : 'How it works'}</a>
					<a href="#pricing" onclick={() => (menuOpen = false)} class="flex min-h-11 items-center rounded-xl px-4 py-2.5 font-semibold hover:bg-accent">{i18n.t('nav_pricing')}</a>
					<a href="#faq" onclick={() => (menuOpen = false)} class="flex min-h-11 items-center rounded-xl px-4 py-2.5 font-semibold hover:bg-accent">{i18n.t('nav_faq')}</a>
					<a href="/book/noor-clinic" class="flex min-h-11 items-center rounded-xl px-4 py-2.5 font-semibold hover:bg-accent">{i18n.t('nav_demo')}</a>
					<div class="mt-2 flex gap-2">
						{#if !data.user}<Button href="/login" variant="outline" class="flex-1">{i18n.t('nav_login')}</Button>{/if}
						<Button href={ctaHref} class="flex-1">{ctaLabel}</Button>
					</div>
				</div>
			</nav>
		{/if}
	</header>

	<main>
		<!-- ══════════ Hero ══════════ -->
		<section class="mesh-bg relative overflow-hidden" aria-labelledby="hero-heading">
			<div class="pattern-bg pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(70%_60%_at_50%_0%,black,transparent)]" aria-hidden="true"></div>
			<div class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 pt-10 pb-14 sm:gap-14 sm:px-6 sm:pt-12 sm:pb-16 lg:grid-cols-2 lg:px-8 lg:pt-20 lg:pb-24">
				<div class="animate-fade-up min-w-0 text-center lg:text-start">
					<h1 id="hero-heading" class="mt-6 text-[clamp(1.8rem,8.2vw,2.35rem)] leading-[1.28] font-bold text-balance sm:text-5xl sm:leading-[1.22] xl:text-6xl">
						{c.heroTitleA}
						<span class="text-gradient mt-1 block pb-1 sm:mt-2">{c.heroTitleB}</span>
					</h1>
					<p class="mx-auto mt-5 max-w-xl px-1 text-[15px] leading-loose sm:px-0 sm:text-lg sm:leading-relaxed text-muted-foreground lg:mx-0">{c.heroSub}</p>

					<div class="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center lg:justify-start">
						<Button href={ctaHref} size="lg" class="w-full sm:w-auto">
							{ctaLabel}
							{#if isAr}<ArrowLeft class="h-5 w-5" aria-hidden="true" />{:else}<ArrowRight class="h-5 w-5" aria-hidden="true" />{/if}
						</Button>
						<Button href="/book/noor-clinic" size="lg" variant="outline" class="w-full sm:w-auto">
							<CalendarCheck class="h-5 w-5" aria-hidden="true" />
							{c.heroDemo}
						</Button>
					</div>
					<p class="mt-4 text-sm text-muted-foreground">
						<a href="/login?demo=1" class="font-semibold text-primary underline-offset-4 hover:underline">{c.heroDemoLogin}</a>
					</p>
					<p class="mt-2 text-sm font-semibold text-primary">{c.freeNote}</p>
				</div>

				<!-- Product preview mock -->
				<div class="animate-fade-up relative mx-auto w-full max-w-xl px-1 pt-6 pb-10 lg:max-w-none" style="animation-delay:120ms" role="img" aria-label={isAr ? 'معاينة للوحة تحكم موعد مع مساعد ذكي وتأكيد حجز' : 'Preview of the Mawid dashboard with AI assistant and booking confirmation'}>
					<div class="absolute inset-x-8 top-10 -bottom-2 rounded-[2rem] bg-gradient-to-br from-teal-500/25 via-transparent to-amber-400/25 blur-2xl" aria-hidden="true"></div>

					<Card class="relative overflow-hidden shadow-lift ring-1 ring-primary/10">
						<div class="flex items-center gap-2 border-b bg-muted/50 px-3 py-3 sm:gap-3 sm:px-4">
							<span class="flex gap-1.5" aria-hidden="true">
							</span>
							<span class="mx-auto flex min-w-0 items-center gap-1.5 truncate rounded-full bg-card px-2.5 py-1 text-[11px] text-muted-foreground shadow-sm sm:px-3 sm:text-xs" dir="ltr">
								<Link2 class="h-3 w-3" aria-hidden="true" /> mawid.app/book/noor-clinic
							</span>
							<Badge variant="success"><span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>{isAr ? 'مباشر' : 'Live'}</Badge>
						</div>

						<div class="flex">
							<div class="hidden w-14 shrink-0 flex-col items-center gap-4 border-e bg-muted/30 py-5 sm:flex" aria-hidden="true">
								<span class="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground"><CalendarCheck class="h-4.5 w-4.5" /></span>
								<Users class="h-5 w-5 text-muted-foreground" />
								<Bot class="h-5 w-5 text-muted-foreground" />
								<ChartColumn class="h-5 w-5 text-muted-foreground" />
								<Bell class="h-5 w-5 text-muted-foreground" />
							</div>
							<div class="min-w-0 flex-1 p-4 sm:p-5">
								<div class="flex items-start justify-between gap-3">
									<div>
										<p class="font-bold">{c.dashHello}</p>
										<p class="mt-0.5 text-[13px] text-muted-foreground">{c.dashSub}</p>
									</div>
									<Badge variant="secondary"><TrendingUp class="h-3 w-3 rtl:-scale-x-100" aria-hidden="true" /><span dir="ltr">+23%</span></Badge>
								</div>

								<div class="mt-4 grid grid-cols-3 gap-2.5">
									{#each c.dashKpis as kpi (kpi.label)}
										<div class="rounded-xl bg-muted/60 px-3 py-2.5">
											<p class="text-lg leading-none font-extrabold" dir="ltr">{kpi.value}</p>
											<p class="mt-1.5 truncate text-[11px] text-muted-foreground">{kpi.label}</p>
										</div>
									{/each}
								</div>

								<ul class="mt-4 space-y-2">
									{#each appointments as a (a.time)}
										<li class="flex items-center gap-3 rounded-xl border px-3 py-2.5">
											<span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold {a.color}" aria-hidden="true">{a.initials}</span>
											<span class="min-w-0 flex-1 truncate text-sm font-medium">{isAr ? a.ar : a.en}</span>
											<span class="flex items-center gap-1 text-xs text-muted-foreground" dir="ltr"><Clock class="h-3.5 w-3.5" aria-hidden="true" />{a.time}</span>
											<Badge variant={a.status === 'confirmed' ? 'success' : 'gold'}>{i18n.t(a.status === 'confirmed' ? 'status_confirmed' : 'status_pending')}</Badge>
										</li>
									{/each}
								</ul>

								<div class="mt-4 rounded-xl border px-3 py-3">
									<p class="text-xs font-semibold text-muted-foreground">{c.dashWeek}</p>
									<div class="mt-2.5 flex h-16 items-end gap-2" dir="ltr" aria-hidden="true">
										{#each bars as h, i (i)}
											<div class="flex-1 rounded-t-md {i === bars.length - 2 ? 'bg-gradient-to-t from-teal-600 to-teal-400' : 'bg-primary/25'}" style="height:{h}%"></div>
										{/each}
									</div>
								</div>
							</div>
						</div>
					</Card>

					<!-- Floating booking confirmation -->
					<div class="glass animate-floaty absolute -top-1 end-1 flex max-w-[calc(100%-0.5rem)] items-center gap-3 rounded-2xl p-3 shadow-lift sm:end-4" aria-hidden="true">
						<span class="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"><BadgeCheck class="h-5 w-5" /></span>
						<span>
							<span class="block text-sm font-bold">{c.confirmed}</span>
							<span class="block text-xs text-muted-foreground">{c.confirmedSub}</span>
						</span>
					</div>

					<!-- Floating AI chat -->
					<div class="glass absolute -bottom-1 start-1 w-[min(16rem,calc(100%-0.5rem))] rounded-2xl p-3.5 shadow-lift sm:start-4 sm:w-72" aria-hidden="true">
						<div class="flex items-center gap-2">
							<span class="brand-panel flex h-9 w-9 items-center justify-center rounded-full"><Bot class="h-[18px] w-[18px]" /></span>
							<p class="text-xs font-bold">{c.aiOnline}</p>
						</div>
						<p class="mt-3 ms-auto w-fit max-w-[90%] rounded-2xl rounded-ee-sm bg-primary px-3 py-2 text-[13px] leading-relaxed text-primary-foreground">{c.chatQ}</p>
						<p class="mt-2 w-fit max-w-[90%] rounded-2xl rounded-es-sm bg-muted px-3 py-2 text-[13px] leading-relaxed">{c.chatA}</p>
					</div>
				</div>
			</div>
		</section>

		<!-- ══════════ Problem / before-after ══════════ -->
		<section aria-labelledby="problem-heading">
			<div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
				<div class="mx-auto max-w-2xl text-center">
					<h2 id="problem-heading" class="text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.problemTitle}</h2>
					<p class="mt-4 leading-loose text-muted-foreground">{c.problemSub}</p>
				</div>
				<div class="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
					<Card class="p-7">
						<h3 class="text-lg font-bold">{c.beforeTitle}</h3>
						<ul class="mt-5 space-y-3 text-muted-foreground">{#each c.before as item (item)}<li class="flex gap-2.5"><X class="mt-0.5 h-4.5 w-4.5 shrink-0" aria-hidden="true" />{item}</li>{/each}</ul>
					</Card>
					<Card class="border-primary/40 p-7 shadow-lift ring-2 ring-primary/30">
						<h3 class="text-lg font-bold text-primary">{c.afterTitle}</h3>
						<ul class="mt-5 space-y-3">{#each c.after as item (item)}<li class="flex gap-2.5"><Check class="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" aria-hidden="true" />{item}</li>{/each}</ul>
					</Card>
				</div>
			</div>
		</section>

		<!-- ══════════ Features ══════════ -->
		<section id="features" class="scroll-mt-20" aria-labelledby="features-heading">
			<div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
				<div class="mx-auto max-w-2xl text-center">
					<h2 id="features-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.featuresTitle}</h2>
				</div>
				<div class="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
					{#each features as f (f.en.t)}
						{@const Icon = f.icon}
						<Card class="group p-6 transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift sm:p-7">
							<span class="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-accent text-accent-foreground ring-1 ring-primary/15 transition group-hover:bg-primary group-hover:text-primary-foreground">
								<Icon class="h-6 w-6" aria-hidden="true" />
							</span>
							<h3 class="mt-5 text-lg font-bold">{f[i18n.locale].t}</h3>
							<p class="mt-2 leading-relaxed text-muted-foreground">{f[i18n.locale].d}</p>
						</Card>
					{/each}
				</div>
			</div>
		</section>

		<!-- ══════════ How it works ══════════ -->
		<section id="how" class="scroll-mt-20 border-y bg-muted/40" aria-labelledby="how-heading">
			<div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
				<div class="mx-auto max-w-2xl text-center">
					<h2 id="how-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.howTitle}</h2>
				</div>
				<ol class="relative mt-14 grid gap-10 md:grid-cols-3 md:gap-6">
					<div class="absolute inset-x-16 top-7 hidden border-t-2 border-dashed md:block" aria-hidden="true"></div>
					{#each steps as s, i (s.en.t)}
						{@const Icon = s.icon}
						<li class="relative text-center">
							<div class="relative mx-auto flex h-16 w-16 items-center justify-center rounded-[1.25rem] bg-card text-primary shadow-lift ring-1 ring-primary/15">
								<Icon class="h-6 w-6" aria-hidden="true" />
								<span class="absolute -top-2 -end-2 flex h-6 w-6 items-center justify-center rounded-full bg-gold text-xs font-extrabold text-amber-950" dir="ltr">{i + 1}</span>
							</div>
							<h3 class="mt-5 text-lg font-bold">{s[i18n.locale].t}</h3>
							<p class="mx-auto mt-2 max-w-sm leading-relaxed text-muted-foreground">{s[i18n.locale].d}</p>
						</li>
					{/each}
				</ol>
				<div class="mt-12 text-center">
					<Button href={ctaHref} size="lg">
						{ctaLabel}
						{#if isAr}<ArrowLeft class="h-5 w-5" aria-hidden="true" />{:else}<ArrowRight class="h-5 w-5" aria-hidden="true" />{/if}
					</Button>
				</div>
			</div>
		</section>

		<!-- ══════════ AI + comparison ══════════ -->
		<section class="mesh-bg" aria-labelledby="ai-heading">
			<div class="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
				<div>
					<h2 id="ai-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.aiTitle}</h2>
					<p class="mt-4 text-lg leading-relaxed text-muted-foreground">{c.aiSub}</p>

				</div>

				<!-- Chat mock -->
				<div class="relative mx-auto w-full max-w-md" role="img" aria-label={isAr ? 'محادثة مع المساعد الذكي تنتهي بحجز مؤكد وتذكير واتساب' : 'Chat with the AI assistant ending in a confirmed booking and WhatsApp reminder'}>
					<div class="absolute inset-6 rounded-[2rem] bg-gradient-to-br from-teal-500/25 to-amber-400/25 blur-2xl" aria-hidden="true"></div>
					<Card class="relative overflow-hidden shadow-lift ring-1 ring-primary/10">
						<div class="flex items-center gap-3 border-b bg-muted/50 px-5 py-4">
							<span class="brand-panel relative flex h-11 w-11 items-center justify-center rounded-full">
								<Bot class="h-5 w-5" aria-hidden="true" />
								<span class="absolute end-0 bottom-0 h-3 w-3 rounded-full border-2 border-card bg-emerald-500" aria-hidden="true"></span>
							</span>
							<div>
								<p class="font-bold">{i18n.t('ai_assistant')} · {isAr ? 'عيادة نور' : 'Noor Clinic'}</p>
								<p class="text-xs text-emerald-600 dark:text-emerald-400">{c.aiOnline}</p>
							</div>
							<MessageCircle class="ms-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
						</div>
						<div class="space-y-3 p-5" aria-hidden="true">
							<p class="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-primary px-4 py-2.5 leading-relaxed text-primary-foreground">{c.chatQ}</p>
							<p class="w-fit max-w-[85%] rounded-2xl rounded-es-sm bg-muted px-4 py-2.5 leading-relaxed">{c.chatA}</p>
							<p class="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-primary px-4 py-2.5 leading-relaxed text-primary-foreground">{c.chatQ2}</p>
							<p class="w-fit max-w-[85%] rounded-2xl rounded-es-sm bg-muted px-4 py-2.5 leading-relaxed">{c.chatA2}</p>
							<div class="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-3 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
								<CheckCheck class="h-4.5 w-4.5 shrink-0" />
								{c.confirmed} · {c.reminder}
							</div>
						</div>
					</Card>
				</div>
			</div>
		</section>

		<!-- ══════════ Pricing ══════════ -->
		<section id="pricing" class="scroll-mt-20" aria-labelledby="pricing-heading">
			<div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
				<div class="mx-auto max-w-2xl text-center">
					<h2 id="pricing-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.pricingTitle}</h2>
					<p class="mt-4 leading-loose text-muted-foreground">{c.pricingSub}</p>
				</div>

				<Card class="mx-auto mt-10 max-w-5xl border-primary/30 bg-accent/40 p-6 text-center sm:p-7">
					<p class="text-sm font-bold text-primary">{c.setupTitle}</p>
					<p class="font-display mt-2 text-3xl font-bold">{c.setupPrice}</p>
					<p class="mx-auto mt-3 max-w-2xl leading-loose text-muted-foreground">{c.setupDesc}</p>
				</Card>

				<div class="mx-auto mt-12 max-w-5xl">
					<h3 class="text-center text-xl font-bold">{c.includedTitle}</h3>
					<ul class="mt-8 grid gap-4 sm:grid-cols-2">
						{#each offer[i18n.locale].f as item (item)}
							<li class="flex gap-3 rounded-2xl border bg-card p-5 font-medium"><Check class="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />{item}</li>
						{/each}
					</ul>
					<div class="mt-10 text-center">
						<Button href={ctaHref} size="lg">{ctaLabel}{#if isAr}<ArrowLeft class="h-5 w-5" aria-hidden="true" />{:else}<ArrowRight class="h-5 w-5" aria-hidden="true" />{/if}</Button>
						<p class="mt-4 text-sm text-muted-foreground">{c.pricingNote}</p>
					</div>
				</div>
			</div>
		</section>

		<!-- ══════════ FAQ ══════════ -->
		<section id="faq" class="scroll-mt-20" aria-labelledby="faq-heading">
			<div class="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:py-24">
				<div class="text-center">
					<h2 id="faq-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.faqTitle}</h2>
				</div>
				<div class="mt-10 space-y-3">
					{#each faqs as faq, i (faq.en.q)}
						<details class="group rounded-3xl border bg-card shadow-soft transition open:border-primary/30" open={i === 0}>
							<summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 px-5 py-5 font-bold sm:px-6 marker:hidden [&::-webkit-details-marker]:hidden">
								{faq[i18n.locale].q}
								<ChevronDown class="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-180" aria-hidden="true" />
							</summary>
							<p class="px-5 pb-6 leading-loose sm:px-6 text-muted-foreground">{faq[i18n.locale].a}</p>
						</details>
					{/each}
				</div>
			</div>
		</section>

		<!-- ══════════ Final CTA ══════════ -->
		<section class="px-4 pb-20 sm:px-6 lg:px-8 lg:pb-24" aria-labelledby="cta-heading">
			<div class="brand-panel relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] px-5 py-14 text-center shadow-lift sm:px-12 sm:py-16">
				<span class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white/12 text-white ring-1 ring-white/25 backdrop-blur" aria-hidden="true">
					<CalendarCheck class="h-7 w-7" />
				</span>
				<h2 id="cta-heading" class="mx-auto mt-6 max-w-2xl text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">
					{c.finalTitle}
				</h2>
				<p class="mx-auto mt-4 max-w-xl text-base leading-loose text-white/85 sm:text-lg">{c.finalSub}</p>
				<div class="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
					<Button href={ctaHref} size="lg" variant="gold" class="w-full sm:w-auto">
						{ctaLabel}
						{#if isAr}<ArrowLeft class="h-5 w-5" aria-hidden="true" />{:else}<ArrowRight class="h-5 w-5" aria-hidden="true" />{/if}
					</Button>
					<Button href="/book/noor-clinic" size="lg" variant="outline" class="w-full border-white/35 bg-white/10 text-white hover:bg-white/20 hover:text-white sm:w-auto">{i18n.t('nav_demo')}</Button>
				</div>
			</div>
		</section>
	</main>

	<!-- ══════════ Footer ══════════ -->
	<footer class="border-t bg-card/60">
		<div class="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
			<div>
				<Logo />
				<div class="mt-5 flex items-center gap-2">
					<LocaleToggle />
					<ThemeToggle />
				</div>
			</div>
			<nav aria-label={c.footerProduct}>
				<h3 class="font-bold">{c.footerProduct}</h3>
				<ul class="mt-4 space-y-2.5 text-muted-foreground">
					<li><a href="#features" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{i18n.t('nav_features')}</a></li>
					<li><a href="#how" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{isAr ? 'كيف يعمل؟' : 'How it works'}</a></li>
					<li><a href="#pricing" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{i18n.t('nav_pricing')}</a></li>
					<li><a href="#faq" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{i18n.t('nav_faq')}</a></li>
				</ul>
			</nav>
			<nav aria-label={c.footerStart}>
				<h3 class="font-bold">{c.footerStart}</h3>
				<ul class="mt-4 space-y-2.5 text-muted-foreground">
					<li><a href={ctaHref} class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{ctaLabel}</a></li>
					<li><a href="/book/noor-clinic" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{i18n.t('nav_demo')} · {isAr ? 'عيادة نور' : 'Noor Clinic'}</a></li>
					<li><a href="/login?demo=1" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{isAr ? 'لوحة تحكم تجريبية' : 'Demo dashboard'}</a></li>
					{#if !data.user}
						<li><a href="/login" class="inline-flex min-h-11 items-center transition hover:text-foreground sm:min-h-0">{i18n.t('nav_login')}</a></li>
					{/if}
				</ul>
			</nav>
		</div>
		<div class="border-t">
			<div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-5 text-sm text-muted-foreground sm:px-6 lg:px-8">
				<p>© <span dir="ltr">2026</span> {i18n.t('brand')} · Mawid. {c.rights}</p>
			</div>
		</div>
	</footer>
</div>
