/**
 * Mawid marketing content shared by the landing page and the WebMCP tools
 * (src/lib/webmcp.ts), so agents quote exactly what the site shows.
 * One offer only (Zeyad's decision, 2026-12-28): 4,900 EGP for the first
 * year including setup for one institution/branch; renewal 2,900 EGP/year;
 * 300 WhatsApp utility messages/month included, extra at 0.50 EGP each.
 * Payment commissions, a paid domain, a full website, extra branches and
 * custom development are not included. No monthly plans.
 */
export const offer = {
	priceEgp: 4900,
	renewalPriceEgp: 2900,
	whatsappIncludedMonthly: 300,
	whatsappExtraEgp: 0.5,
	ar: {
		t: 'عرض واحد واضح',
		d: '4,900 جنيه للسنة الأولى شاملة الإعداد لمؤسسة أو فرع واحد، والتجديد 2,900 جنيه في السنة، من غير دفعات شهرية.',
		f: [
			'الإعداد لمؤسسة أو فرع واحد',
			'صفحة حجز بهوية مؤسستك',
			'إدخال الخدمات والموظفين والمواعيد الأولية',
			'مساعد ذكي وإدارة عملاء (CRM) ولوحة تحكم',
			'تدريب على الاستخدام',
			'استضافة ودعم أساسي وإصلاح أخطاء',
			'تصدير البيانات',
			'300 رسالة واتساب utility شهريًا مشمولة، والزائد 0.50 جنيه للرسالة'
		]
	},
	en: {
		t: 'One clear offer',
		d: '4,900 EGP for the first year including setup for one institution or branch; renewal is 2,900 EGP per year, with no monthly payments.',
		f: [
			'Setup for one institution or branch',
			'A booking page in your institution’s brand',
			'Initial services, staff and hours entered for you',
			'AI assistant, client CRM and dashboard',
			'Training on using the system',
			'Hosting, basic support and bug fixes',
			'Data export',
			'300 WhatsApp utility messages per month included; extra messages 0.50 EGP each'
		]
	}
};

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
		ar: {
			q: 'إيه اللي يشمله الـ4,900 جنيه؟',
			a: 'السنة الأولى شاملة الإعداد لمؤسسة أو فرع واحد: صفحة حجز بهوية مؤسستك، إدخال الخدمات والموظفين والمواعيد الأولية، المساعد وCRM ولوحة التحكم، التدريب، الاستضافة، الدعم الأساسي وإصلاح الأخطاء، وتصدير البيانات، و300 رسالة واتساب utility شهريًا (الزائد 0.50 جنيه للرسالة). غير شامل عمولات الدفع والدومين المدفوع والموقع الكامل والفروع الإضافية والتطوير المخصص.'
		},
		en: {
			q: 'What does the 4,900 EGP include?',
			a: 'The first year including setup for one institution or branch: a booking page in your brand, initial services, staff and hours, the assistant, CRM and dashboard, training, hosting, basic support and bug fixes, data export, and 300 WhatsApp utility messages per month (extra messages 0.50 EGP each). Payment commissions, a paid domain, a full website, extra branches and custom development are not included.'
		}
	},
	{
		ar: {
			q: 'ماذا يحدث بعد السنة الأولى؟',
			a: 'التجديد 2,900 جنيه في السنة لو حبيت تكمل، من غير دفعات شهرية.'
		},
		en: {
			q: 'What happens after the first year?',
			a: 'Renewal is 2,900 EGP per year if you want to continue, with no monthly payments.'
		}
	}
];
