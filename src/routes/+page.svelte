<script lang="ts">
	import { i18n } from '#lib/i18n.svelte.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Card } from '#lib/components/ui/card/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import Logo from '#lib/components/Logo.svelte';
	import ThemeToggle from '#lib/components/ThemeToggle.svelte';
	import LocaleToggle from '#lib/components/LocaleToggle.svelte';

	import Flower2 from '@lucide/svelte/icons/flower-2';
	import Bot from '@lucide/svelte/icons/bot';
	import CalendarCheck from '@lucide/svelte/icons/calendar-check';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import MessageCircle from '@lucide/svelte/icons/message-circle';
	import Users from '@lucide/svelte/icons/users';
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import Globe from '@lucide/svelte/icons/globe';
	import Bell from '@lucide/svelte/icons/bell';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import Zap from '@lucide/svelte/icons/zap';
	import Check from '@lucide/svelte/icons/check';
	import CheckCheck from '@lucide/svelte/icons/check-check';
	import Star from '@lucide/svelte/icons/star';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Clock from '@lucide/svelte/icons/clock';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Menu from '@lucide/svelte/icons/menu';
	import X from '@lucide/svelte/icons/x';
	import Stethoscope from '@lucide/svelte/icons/stethoscope';
	import Scissors from '@lucide/svelte/icons/scissors';
	import Briefcase from '@lucide/svelte/icons/briefcase';
	import HeartPulse from '@lucide/svelte/icons/heart-pulse';
	import Building2 from '@lucide/svelte/icons/building-2';
	import Link2 from '@lucide/svelte/icons/link-2';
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
			heroBadge: 'مساعد استقبال ذكي يعمل على مدار الساعة',
			heroTitleA: 'عملاؤك يحجزون في أي وقت…',
			heroTitleB: 'وأنت تركز على شغلك',
			heroSub: 'موعد يجمع صفحة حجز عربية أنيقة، ومساعد ذكاء اصطناعي يرد على الأسئلة ويحجز المواعيد، وتذكيرات واتساب تلقائية، وإدارة عملاء كاملة — في مكان واحد مصمم لأعمال الخدمات في مصر والوطن العربي.',
			heroDemo: 'شاهد صفحة حجز حية',
			heroDemoLogin: 'أو ادخل لوحة التحكم التجريبية',
			trust: ['بدون بطاقة ائتمان', 'إعداد في دقيقتين', 'إلغاء في أي وقت'],
			stats: [
				{ value: '24/7', label: 'رد وحجز تلقائي' },
				{ value: '-38%', label: 'غياب أقل عن المواعيد' },
				{ value: '2 دقيقة', label: 'لإطلاق صفحة حجزك' },
				{ value: '4.9/5', label: 'رضا أصحاب الأعمال' }
			],
			stripTitle: 'مصمم لأعمال تعتمد على المواعيد',
			featuresKicker: 'المميزات',
			featuresTitle: 'كل ما يحتاجه مكتب الاستقبال… بدون مكتب استقبال',
			featuresSub: 'من أول رسالة من العميل حتى التذكير قبل الموعد وتقرير نهاية الشهر، موعد يدير الرحلة كاملة.',
			howKicker: 'كيف يعمل؟',
			howTitle: 'ثلاث خطوات وتبدأ تستقبل حجوزات',
			howSub: 'لا تحتاج مطوّرًا ولا إعدادات معقدة. أنشئ حسابك، أضف خدماتك، وشارك رابطك.',
			aiKicker: 'المساعد الذكي',
			aiTitle: 'يرد مثل أفضل موظف استقبال عندك — لكنه لا ينام',
			aiSub: 'المساعد يعرف خدماتك وأسعارك ومواعيد فريقك الحقيقية، فيقترح الأوقات المتاحة فعلًا ويؤكد الحجز فورًا، بالعربية أو الإنجليزية.',
			manualTitle: 'الحجز اليدوي اليوم',
			mawidTitle: 'مع موعد',
			manual: ['مكالمات ورسائل تضيع بعد ساعات العمل', 'حجوزات مزدوجة وأخطاء في الدفتر', 'عملاء ينسون الموعد ولا يحضرون', 'لا تعرف من عميلك الدائم ومن اختفى'],
			mawid: ['رد فوري وحجز مؤكد في أي وقت', 'تقويم واحد يمنع التعارض تلقائيًا', 'تذكيرات واتساب قبل الموعد', 'سجل كامل لكل عميل وزياراته'],
			pricingKicker: 'الأسعار',
			pricingTitle: 'أسعار بسيطة بالجنيه، تنمو معك',
			pricingSub: 'ابدأ مجانًا، ورقِّ خطتك عندما يكبر عملك. كل الخطط تشمل صفحة الحجز والمساعد الذكي.',
			perMonth: 'ج.م / شهريًا',
			free: 'مجاني',
			popular: 'الأكثر اختيارًا',
			choose: 'اختر الخطة',
			testimonialsKicker: 'آراء عملائنا',
			testimonialsTitle: 'أعمال خدمية تثق في موعد كل يوم',
			faqKicker: 'الأسئلة الشائعة',
			faqTitle: 'كل ما تريد معرفته قبل أن تبدأ',
			finalTitle: 'موعدك القادم يبدأ من هنا',
			finalSub: 'أنشئ صفحة حجزك اليوم، ودع المساعد الذكي يستقبل عملاءك بينما تركز أنت على تقديم خدمة ممتازة.',
			footerTagline: 'حجز ذكي وإدارة عملاء بالذكاء الاصطناعي، بالعربية أولًا.',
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
			heroBadge: 'An AI receptionist that works around the clock',
			heroTitleA: 'Clients book anytime…',
			heroTitleB: 'you focus on the work',
			heroSub: 'Mawid combines an elegant Arabic booking page, an AI assistant that answers questions and books appointments, automatic WhatsApp reminders, and a full client CRM — in one place built for service businesses across Egypt and MENA.',
			heroDemo: 'See a live booking page',
			heroDemoLogin: 'or open the demo dashboard',
			trust: ['No credit card', 'Set up in 2 minutes', 'Cancel anytime'],
			stats: [
				{ value: '24/7', label: 'Automatic replies & booking' },
				{ value: '-38%', label: 'Fewer no-shows' },
				{ value: '2 min', label: 'To launch your page' },
				{ value: '4.9/5', label: 'Owner satisfaction' }
			],
			stripTitle: 'Built for appointment-based businesses',
			featuresKicker: 'Features',
			featuresTitle: 'Everything your front desk does… without the front desk',
			featuresSub: 'From the client’s first message to the reminder before the visit and your end-of-month report, Mawid runs the whole journey.',
			howKicker: 'How it works',
			howTitle: 'Three steps to your first booking',
			howSub: 'No developer, no complex setup. Create your account, add your services, share your link.',
			aiKicker: 'AI receptionist',
			aiTitle: 'Replies like your best receptionist — but never sleeps',
			aiSub: 'The assistant knows your real services, prices and team availability, so it offers times that are actually free and confirms instantly, in Arabic or English.',
			manualTitle: 'Manual booking today',
			mawidTitle: 'With Mawid',
			manual: ['Calls and messages lost after hours', 'Double bookings and notebook errors', 'Clients forget and never show up', 'No idea who your regulars are'],
			mawid: ['Instant replies and confirmed bookings, anytime', 'One calendar that prevents conflicts', 'WhatsApp reminders before every visit', 'A full record of every client and visit'],
			pricingKicker: 'Pricing',
			pricingTitle: 'Simple EGP pricing that grows with you',
			pricingSub: 'Start free, upgrade as you grow. Every plan includes the booking page and the AI assistant.',
			perMonth: 'EGP / month',
			free: 'Free',
			popular: 'Most popular',
			choose: 'Choose plan',
			testimonialsKicker: 'Testimonials',
			testimonialsTitle: 'Service businesses trust Mawid every day',
			faqKicker: 'FAQ',
			faqTitle: 'Everything you want to know before starting',
			finalTitle: 'Your next appointment starts here',
			finalSub: 'Create your booking page today and let the AI assistant welcome your clients while you focus on great service.',
			footerTagline: 'AI booking & client CRM, Arabic-first.',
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

	const businessTypes = [
		{ icon: Stethoscope, ar: 'عيادات وأطباء أسنان', en: 'Clinics & dentists' },
		{ icon: Scissors, ar: 'صالونات ومراكز تجميل', en: 'Salons & beauty' },
		{ icon: Briefcase, ar: 'استشاريون ومحامون', en: 'Consultants & lawyers' },
		{ icon: HeartPulse, ar: 'علاج طبيعي ولياقة', en: 'Physio & fitness' },
		{ icon: Building2, ar: 'مراكز ومساحات عمل', en: 'Centers & studios' },
		{ icon: Flower2, ar: 'سبا وعناية شخصية', en: 'Spa & wellness' }
	];

	const features = [
		{
			icon: Bot,
			ar: { t: 'مساعد استقبال ذكي', d: 'يرد على أسئلة الأسعار والخدمات ويحجز المواعيد فعليًا في تقويمك، بالعربية والإنجليزية، على مدار الساعة.' },
			en: { t: 'AI receptionist', d: 'Answers price and service questions and actually books into your calendar, in Arabic and English, 24/7.' }
		},
		{
			icon: CalendarCheck,
			ar: { t: 'حجز ذكي بدون تعارض', d: 'صفحة حجز سريعة تعرض الأوقات المتاحة فقط، مع منع تلقائي للحجز المزدوج وإدارة للإجازات وفترات الراحة.' },
			en: { t: 'Smart, conflict-free booking', d: 'A fast booking page that only shows real availability, with automatic double-booking prevention and time-off handling.' }
		},
		{
			icon: MessageCircle,
			ar: { t: 'تذكيرات واتساب', d: 'تأكيد فوري وتذكير قبل الموعد عبر واتساب، مع إعادة جدولة بضغطة واحدة — فيقل الغياب بشكل واضح.' },
			en: { t: 'WhatsApp reminders', d: 'Instant confirmation and pre-visit WhatsApp reminders, with one-tap rescheduling — so no-shows drop fast.' }
		},
		{
			icon: Users,
			ar: { t: 'إدارة عملاء كاملة (CRM)', d: 'سجل لكل عميل: زياراته وخدماته وملاحظاته وآخر تواصل، لتعرف عملاءك الدائمين وتعيد تنشيط من اختفى.' },
			en: { t: 'Full client CRM', d: 'A record for every client — visits, services, notes and last contact — so you know your regulars and win back the rest.' }
		},
		{
			icon: ChartColumn,
			ar: { t: 'تقارير وتحليلات', d: 'حجوزات وإيرادات ونسبة حضور وأفضل الخدمات والموظفين، في لوحة واضحة تساعدك تقرر بثقة.' },
			en: { t: 'Reports & analytics', d: 'Bookings, revenue, show-up rate, top services and staff — in one clear dashboard for confident decisions.' }
		},
		{
			icon: Globe,
			ar: { t: 'عربي أولًا + English', d: 'واجهة عربية كاملة باتجاه RTL وتجربة إنجليزية متكاملة لعملائك، مع دعم العملة والتوقيت المحلي.' },
			en: { t: 'Arabic-first + English', d: 'A complete Arabic RTL interface and a full English experience for your clients, with local currency and timezone support.' }
		}
	];

	const steps = [
		{
			icon: Link2,
			ar: { t: 'أنشئ صفحة حجزك', d: 'سجّل، أضف خدماتك وفريقك وساعات عملك، واحصل على رابطك الخاص مثل mawid.app/book/your-clinic.' },
			en: { t: 'Create your booking page', d: 'Sign up, add your services, team and hours, and get your own link like mawid.app/book/your-clinic.' }
		},
		{
			icon: CalendarDays,
			ar: { t: 'شارك الرابط واستقبل الحجوزات', d: 'ضعه في إنستغرام وواتساب وجوجل. العملاء يحجزون بأنفسهم أو عبر المساعد الذكي في أي وقت.' },
			en: { t: 'Share the link, take bookings', d: 'Put it on Instagram, WhatsApp and Google. Clients book themselves or through the AI assistant, anytime.' }
		},
		{
			icon: Bell,
			ar: { t: 'تذكيرات تلقائية وحضور أعلى', d: 'موعد يؤكد ويذكّر ويعيد الجدولة تلقائيًا، وأنت تتابع كل شيء من لوحة تحكم واحدة.' },
			en: { t: 'Automatic reminders, fuller days', d: 'Mawid confirms, reminds and reschedules automatically while you follow everything from one dashboard.' }
		}
	];

	const plans = [
		{
			name: { ar: 'البداية', en: 'Starter' },
			price: '0',
			highlight: false,
			ar: { d: 'لتجربة موعد وإطلاق أول صفحة حجز', f: ['صفحة حجز عامة', 'حتى 30 حجزًا شهريًا', 'موظف واحد', 'مساعد ذكي أساسي', 'تأكيدات الحجز'] },
			en: { d: 'Try Mawid and launch your first page', f: ['Public booking page', 'Up to 30 bookings / month', '1 team member', 'Basic AI assistant', 'Booking confirmations'] }
		},
		{
			name: { ar: 'النمو', en: 'Growth' },
			price: '499',
			highlight: true,
			ar: { d: 'للعيادات والصالونات المتنامية', f: ['حجوزات غير محدودة', 'حتى 5 موظفين', 'تذكيرات واتساب تلقائية', 'إدارة عملاء كاملة', 'تقارير وتحليلات', 'مساعد ذكي متقدم'] },
			en: { d: 'For growing clinics and salons', f: ['Unlimited bookings', 'Up to 5 team members', 'Automatic WhatsApp reminders', 'Full client CRM', 'Reports & analytics', 'Advanced AI assistant'] }
		},
		{
			name: { ar: 'الاحترافية', en: 'Pro' },
			price: '999',
			highlight: false,
			ar: { d: 'للفروع والفرق الكبيرة', f: ['موظفون وفروع بلا حدود', 'كل مميزات النمو', 'أتمتة وحملات إعادة تنشيط', 'صلاحيات وأدوار متقدمة', 'دعم أولوية'] },
			en: { d: 'For branches and larger teams', f: ['Unlimited staff & branches', 'Everything in Growth', 'Automations & win-back campaigns', 'Advanced roles & permissions', 'Priority support'] }
		}
	];

	const testimonials = [
		{
			initials: 'سن',
			name: { ar: 'د. سارة النجار', en: 'Dr. Sara El-Naggar' },
			role: { ar: 'عيادة نور لطب الأسنان · القاهرة', en: 'Noor Dental Clinic · Cairo' },
			ar: 'قبل موعد كنا نخسر حجوزات كثيرة بعد مواعيد العمل. الآن المساعد الذكي يحجز للمرضى ليلًا، والتذكيرات قلّلت الغياب عندنا بشكل لم نتوقعه.',
			en: 'We used to lose bookings after hours. Now the AI assistant books patients at night, and reminders cut our no-shows more than we expected.'
		},
		{
			initials: 'أش',
			name: { ar: 'أحمد الشريف', en: 'Ahmed El-Sherif' },
			role: { ar: 'صالون لمسة · الجيزة', en: 'Lamsa Salon · Giza' },
			ar: 'صفحة الحجز صارت رابطنا الأساسي في إنستغرام. العميلات يحجزن بأنفسهن، وأنا أتابع الجدول كله من موبايلي بدون مكالمات.',
			en: 'The booking page became our main Instagram link. Clients book themselves and I follow the whole schedule from my phone, no calls needed.'
		},
		{
			initials: 'مخ',
			name: { ar: 'مريم خالد', en: 'Mariam Khaled' },
			role: { ar: 'استشارية تسويق · الإسكندرية', en: 'Marketing consultant · Alexandria' },
			ar: 'أخيرًا نظام عربي يفهم عملائي. الواجهة بالعربية، التذكيرات على واتساب، وسجل كل عميل جاهز قبل الجلسة. وفّر عليّ ساعات أسبوعيًا.',
			en: 'Finally an Arabic system that understands my clients. Arabic UI, WhatsApp reminders, and every client record ready before the session. It saves me hours weekly.'
		}
	];

	const faqs = [
		{
			ar: { q: 'هل أحتاج خبرة تقنية لإعداد موعد؟', a: 'إطلاقًا. التسجيل وإضافة الخدمات وساعات العمل تستغرق دقائق، وتحصل فورًا على رابط حجز جاهز للمشاركة. وإذا احتجت مساعدة، فريقنا يرد بالعربية.' },
			en: { q: 'Do I need technical skills to set up Mawid?', a: 'Not at all. Signing up and adding services and hours takes minutes, and you immediately get a shareable booking link. Our team supports you in Arabic and English.' }
		},
		{
			ar: { q: 'كيف يعمل المساعد الذكي؟ وهل يحجز فعليًا؟', a: 'نعم، يحجز فعليًا. المساعد مرتبط بخدماتك وأسعارك وتقويم فريقك، فيقترح الأوقات المتاحة فقط ويؤكد الحجز ويُرسل التأكيد للعميل — وليس مجرد ردود جاهزة.' },
			en: { q: 'How does the AI assistant work? Does it really book?', a: 'Yes, it really books. It is connected to your services, prices and team calendar, so it only offers free slots, confirms the booking and sends the client a confirmation.' }
		},
		{
			ar: { q: 'هل يمكن للعملاء الحجز بدون إنشاء حساب؟', a: 'نعم. العميل يفتح رابط الحجز، يختار الخدمة والوقت، ويؤكد برقم موبايله في أقل من دقيقة — بدون كلمات مرور أو تطبيقات.' },
			en: { q: 'Can clients book without creating an account?', a: 'Yes. Clients open your link, pick a service and time, and confirm with their mobile number in under a minute — no passwords or apps.' }
		},
		{
			ar: { q: 'كيف تصل التذكيرات للعملاء؟', a: 'تصل تأكيدات وتذكيرات عبر واتساب قبل الموعد، مع خيار إعادة الجدولة بضغطة واحدة، مما يقلل الغياب ويملأ الأوقات الشاغرة تلقائيًا.' },
			en: { q: 'How do reminders reach clients?', a: 'Confirmations and reminders arrive on WhatsApp before the visit, with one-tap rescheduling — reducing no-shows and refilling freed slots automatically.' }
		},
		{
			ar: { q: 'هل يمكنني الإلغاء أو تغيير الخطة في أي وقت؟', a: 'بالتأكيد. ابدأ بالخطة المجانية، ورقِّ أو خفّض أو ألغِ في أي وقت من إعدادات حسابك، وتبقى بيانات عملائك وحجوزاتك محفوظة.' },
			en: { q: 'Can I cancel or change plans anytime?', a: 'Absolutely. Start free, then upgrade, downgrade or cancel anytime from your settings. Your client and booking data stays safe.' }
		}
	];

	const appointments = [
		{ initials: 'من', color: 'bg-teal-500/15 text-teal-700 dark:text-teal-300', ar: 'منى حسن · تنظيف أسنان', en: 'Mona Hassan · Dental cleaning', time: '10:00', status: 'confirmed' },
		{ initials: 'كع', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300', ar: 'كريم عادل · تقويم', en: 'Karim Adel · Orthodontics', time: '11:30', status: 'confirmed' },
		{ initials: 'نر', color: 'bg-sky-500/15 text-sky-700 dark:text-sky-300', ar: 'نورا رامي · زراعة أسنان', en: 'Noura Rami · Implant consult', time: '1:00', status: 'pending' }
	] as const;

	const bars = [38, 55, 44, 70, 62, 88, 76];
</script>

<svelte:head>
	<title>{c.title}</title>
	<meta name="description" content={c.description} />
</svelte:head>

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
					<Badge variant="gold" class="px-3 py-1 text-[13px]">
						<Bot class="h-4 w-4" aria-hidden="true" />
						{c.heroBadge}
					</Badge>
					<h1 id="hero-heading" class="mt-6 text-[clamp(1.8rem,8.2vw,2.35rem)] leading-[1.25] font-bold text-balance sm:text-5xl sm:leading-[1.15] xl:text-6xl">
						{c.heroTitleA}
						<span class="text-gradient block pb-1">{c.heroTitleB}</span>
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

					<ul class="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground lg:justify-start" aria-label={isAr ? 'مزايا البدء' : 'Getting started benefits'}>
						{#each c.trust as item (item)}
							<li class="flex items-center gap-1.5"><Check class="h-4 w-4 text-primary" aria-hidden="true" />{item}</li>
						{/each}
					</ul>

					<dl class="mt-10 grid grid-cols-2 gap-6 border-t pt-8 sm:grid-cols-4">
						{#each c.stats as s (s.label)}
							<div class="flex flex-col">
								<dt class="order-2 mt-1 text-[13px] leading-snug text-muted-foreground">{s.label}</dt>
								<dd class="font-display order-1 text-2xl font-bold text-ink" dir="ltr">{s.value}</dd>
							</div>
						{/each}
					</dl>
				</div>

				<!-- Product preview mock -->
				<div class="animate-fade-up relative mx-auto w-full max-w-xl px-1 pt-6 pb-10 lg:max-w-none" style="animation-delay:120ms" role="img" aria-label={isAr ? 'معاينة للوحة تحكم موعد مع مساعد ذكي وتأكيد حجز' : 'Preview of the Mawid dashboard with AI assistant and booking confirmation'}>
					<div class="absolute inset-x-8 top-10 -bottom-2 rounded-[2rem] bg-gradient-to-br from-teal-500/25 via-transparent to-amber-400/25 blur-2xl" aria-hidden="true"></div>

					<Card class="relative overflow-hidden shadow-lift ring-1 ring-primary/10">
						<div class="flex items-center gap-2 border-b bg-muted/50 px-3 py-3 sm:gap-3 sm:px-4">
							<span class="flex gap-1.5" aria-hidden="true">
								<span class="h-2.5 w-2.5 rounded-full bg-red-400"></span>
								<span class="h-2.5 w-2.5 rounded-full bg-amber-400"></span>
								<span class="h-2.5 w-2.5 rounded-full bg-emerald-400"></span>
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

		<!-- ══════════ Business types strip ══════════ -->
		<section class="border-y bg-card/70" aria-label={c.stripTitle}>
			<div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
				<p class="text-center text-sm font-semibold text-muted-foreground">{c.stripTitle}</p>
				<ul class="mt-5 flex flex-wrap items-center justify-center gap-x-8 gap-y-4">
					{#each businessTypes as b (b.en)}
						{@const Icon = b.icon}
						<li class="flex min-h-11 items-center gap-2.5 rounded-full border bg-card px-4 py-2 text-sm font-semibold text-foreground/80 shadow-soft">
							<Icon class="h-5 w-5 text-primary" aria-hidden="true" />{isAr ? b.ar : b.en}
						</li>
					{/each}
				</ul>
			</div>
		</section>

		<!-- ══════════ Features ══════════ -->
		<section id="features" class="scroll-mt-20" aria-labelledby="features-heading">
			<div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
				<div class="mx-auto max-w-2xl text-center">
					<Badge variant="secondary">{c.featuresKicker}</Badge>
					<h2 id="features-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.featuresTitle}</h2>
					<p class="mt-4 text-lg text-muted-foreground">{c.featuresSub}</p>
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
					<Badge variant="secondary">{c.howKicker}</Badge>
					<h2 id="how-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.howTitle}</h2>
					<p class="mt-4 text-lg text-muted-foreground">{c.howSub}</p>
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
					<Badge variant="gold"><Bot class="h-3.5 w-3.5" aria-hidden="true" />{c.aiKicker}</Badge>
					<h2 id="ai-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.aiTitle}</h2>
					<p class="mt-4 text-lg leading-relaxed text-muted-foreground">{c.aiSub}</p>

					<div class="mt-8 grid gap-4 sm:grid-cols-2">
						<Card class="p-5 opacity-90">
							<h3 class="flex items-center gap-2 font-bold text-muted-foreground"><X class="h-4 w-4 text-destructive" aria-hidden="true" />{c.manualTitle}</h3>
							<ul class="mt-4 space-y-3 text-sm text-muted-foreground">
								{#each c.manual as item (item)}
									<li class="flex gap-2"><X class="mt-0.5 h-4 w-4 shrink-0 text-destructive/70" aria-hidden="true" />{item}</li>
								{/each}
							</ul>
						</Card>
						<Card class="border-primary/30 bg-accent/30 p-5 shadow-lift ring-1 ring-primary/20">
							<h3 class="flex items-center gap-2 font-bold"><CalendarCheck class="h-[18px] w-[18px] text-primary" aria-hidden="true" />{c.mawidTitle}</h3>
							<ul class="mt-4 space-y-3 text-sm">
								{#each c.mawid as item (item)}
									<li class="flex gap-2"><Check class="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />{item}</li>
								{/each}
							</ul>
						</Card>
					</div>

					<ul class="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
						<li class="flex items-center gap-1.5"><ShieldCheck class="h-4 w-4 text-primary" aria-hidden="true" />{isAr ? 'بيانات عملائك محمية' : 'Your client data is protected'}</li>
						<li class="flex items-center gap-1.5"><Zap class="h-4 w-4 text-primary" aria-hidden="true" />{isAr ? 'رد في ثوانٍ' : 'Replies in seconds'}</li>
						<li class="flex items-center gap-1.5"><Clock class="h-4 w-4 text-primary" aria-hidden="true" />{isAr ? 'متاح 24/7' : 'Available 24/7'}</li>
					</ul>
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
					<Badge variant="secondary">{c.pricingKicker}</Badge>
					<h2 id="pricing-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.pricingTitle}</h2>
					<p class="mt-4 text-lg text-muted-foreground">{c.pricingSub}</p>
				</div>

				<div class="mx-auto mt-14 grid max-w-5xl items-stretch gap-6 lg:grid-cols-3">
					{#each plans as plan (plan.name.en)}
						<Card class="relative flex flex-col p-7 {plan.highlight ? 'border-primary/40 shadow-lift ring-2 ring-primary/40 lg:-my-3 lg:py-10' : 'hover:border-primary/25'}">
							{#if plan.highlight}
								<Badge variant="gold" class="absolute -top-3 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 px-3 py-1 whitespace-nowrap">
									<Star class="h-3.5 w-3.5" aria-hidden="true" />{c.popular}
								</Badge>
							{/if}
							<h3 class="text-lg font-bold">{plan.name[i18n.locale]}</h3>
							<p class="mt-1.5 text-sm text-muted-foreground">{plan[i18n.locale].d}</p>
							<p class="mt-6 flex items-baseline gap-2">
								{#if plan.price === '0'}
									<span class="font-display text-4xl font-bold">{c.free}</span>
								{:else}
									<span class="font-display text-4xl font-bold" dir="ltr">{plan.price}</span>
									<span class="text-sm text-muted-foreground">{c.perMonth}</span>
								{/if}
							</p>
							<ul class="mt-7 flex-1 space-y-3 text-sm">
								{#each plan[i18n.locale].f as item (item)}
									<li class="flex gap-2.5"><Check class="mt-0.5 h-4.5 w-4.5 shrink-0 text-primary" aria-hidden="true" />{item}</li>
								{/each}
							</ul>
							<Button href={ctaHref} variant={plan.highlight ? 'default' : 'outline'} size="lg" class="mt-8 w-full" aria-label="{c.choose}: {plan.name[i18n.locale]}">
								{data.user ? ctaLabel : c.choose}
							</Button>
						</Card>
					{/each}
				</div>
			</div>
		</section>

		<!-- ══════════ Testimonials ══════════ -->
		<section class="border-y bg-muted/40" aria-labelledby="testimonials-heading">
			<div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
				<div class="mx-auto max-w-2xl text-center">
					<Badge variant="secondary">{c.testimonialsKicker}</Badge>
					<h2 id="testimonials-heading" class="mt-4 text-[1.65rem] leading-snug font-bold text-balance sm:text-4xl">{c.testimonialsTitle}</h2>
				</div>
				<div class="mt-12 grid gap-5 md:grid-cols-3">
					{#each testimonials as t (t.name.en)}
						<Card class="flex flex-col p-6 transition hover:-translate-y-1 hover:shadow-lift">
							<div class="flex gap-0.5 text-amber-500" role="img" aria-label={isAr ? 'تقييم 5 من 5' : 'Rated 5 out of 5'}>
								{#each [1, 2, 3, 4, 5] as star (star)}
									<Star class="h-4.5 w-4.5 fill-current" aria-hidden="true" />
								{/each}
							</div>
							<blockquote class="mt-4 flex-1 leading-relaxed text-foreground/90">“{t[i18n.locale]}”</blockquote>
							<div class="mt-6 flex items-center gap-3 border-t pt-5">
								<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent font-bold text-accent-foreground ring-1 ring-primary/15" aria-hidden="true">{t.initials}</span>
								<span>
									<span class="block font-bold">{t.name[i18n.locale]}</span>
									<span class="block text-sm text-muted-foreground">{t.role[i18n.locale]}</span>
								</span>
							</div>
						</Card>
					{/each}
				</div>
			</div>
		</section>

		<!-- ══════════ FAQ ══════════ -->
		<section id="faq" class="scroll-mt-20" aria-labelledby="faq-heading">
			<div class="mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:py-24">
				<div class="text-center">
					<Badge variant="secondary">{c.faqKicker}</Badge>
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
				<ul class="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-white/85">
					{#each c.trust as item (item)}
						<li class="flex items-center gap-1.5"><Check class="h-4 w-4 text-primary" aria-hidden="true" />{item}</li>
					{/each}
				</ul>
			</div>
		</section>
	</main>

	<!-- ══════════ Footer ══════════ -->
	<footer class="border-t bg-card/60">
		<div class="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr] lg:px-8">
			<div>
				<Logo />
				<p class="mt-4 max-w-sm leading-relaxed text-muted-foreground">{c.footerTagline}</p>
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
				<p class="flex items-center gap-1.5"><Globe class="h-4 w-4" aria-hidden="true" />{isAr ? 'صُنع لأعمال الخدمات في الوطن العربي' : 'Built for service businesses in MENA'}</p>
			</div>
		</div>
	</footer>
</div>
