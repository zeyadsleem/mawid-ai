/**
 * Mawid marketing content shared by the landing page and the WebMCP tools
 * (src/lib/webmcp.ts), so agents quote exactly what the site shows.
 * Plan prices are EGP per month.
 */
export const plans = [
	{
		name: { ar: 'البداية', en: 'Starter' },
		price: '0',
		highlight: false,
		ar: {
			d: 'لتجربة موعد وإطلاق أول صفحة حجز',
			f: ['صفحة حجز عامة', 'حتى 30 حجزًا شهريًا', 'موظف واحد', 'مساعد ذكي أساسي', 'تأكيدات الحجز']
		},
		en: {
			d: 'Try Mawid and launch your first page',
			f: [
				'Public booking page',
				'Up to 30 bookings / month',
				'1 team member',
				'Basic AI assistant',
				'Booking confirmations'
			]
		}
	},
	{
		name: { ar: 'النمو', en: 'Growth' },
		price: '499',
		highlight: true,
		ar: {
			d: 'للعيادات والصالونات المتنامية',
			f: [
				'حجوزات غير محدودة',
				'حتى 5 موظفين',
				'تذكيرات واتساب تلقائية',
				'إدارة عملاء كاملة',
				'تقارير وتحليلات',
				'مساعد ذكي متقدم'
			]
		},
		en: {
			d: 'For growing clinics and salons',
			f: [
				'Unlimited bookings',
				'Up to 5 team members',
				'Automatic WhatsApp reminders',
				'Full client CRM',
				'Reports & analytics',
				'Advanced AI assistant'
			]
		}
	},
	{
		name: { ar: 'الاحترافية', en: 'Pro' },
		price: '999',
		highlight: false,
		ar: {
			d: 'للفروع والفرق الكبيرة',
			f: [
				'موظفون وفروع بلا حدود',
				'كل مميزات النمو',
				'أتمتة وحملات إعادة تنشيط',
				'صلاحيات وأدوار متقدمة',
				'دعم أولوية'
			]
		},
		en: {
			d: 'For branches and larger teams',
			f: [
				'Unlimited staff & branches',
				'Everything in Growth',
				'Automations & win-back campaigns',
				'Advanced roles & permissions',
				'Priority support'
			]
		}
	}
];

export const faqs = [
	{
		ar: { q: 'هل أحتاج خبرة تقنية لإعداد موعد؟', a: 'لا. الإعداد يستغرق دقائق.' },
		en: { q: 'Do I need technical skills to set up Mawid?', a: 'No. Setup takes minutes.' }
	},
	{
		ar: {
			q: 'كيف يعمل المساعد الذكي؟ وهل يحجز فعليًا؟',
			a: 'نعم. يقترح الأوقات المتاحة فقط ويؤكد الحجز.'
		},
		en: {
			q: 'How does the AI assistant work? Does it really book?',
			a: 'Yes. It only offers free slots and confirms the booking.'
		}
	},
	{
		ar: { q: 'هل يمكن للعملاء الحجز بدون إنشاء حساب؟', a: 'نعم، برقم الموبايل فقط.' },
		en: { q: 'Can clients book without creating an account?', a: 'Yes, with just a mobile number.' }
	},
	{
		ar: { q: 'كيف تصل التذكيرات للعملاء؟', a: 'عبر واتساب، مع إعادة جدولة بضغطة.' },
		en: { q: 'How do reminders reach clients?', a: 'On WhatsApp, with one-tap rescheduling.' }
	},
	{
		ar: { q: 'هل يمكنني الإلغاء أو تغيير الخطة في أي وقت؟', a: 'نعم، في أي وقت من الإعدادات.' },
		en: { q: 'Can I cancel or change plans anytime?', a: 'Yes, anytime from settings.' }
	}
];
