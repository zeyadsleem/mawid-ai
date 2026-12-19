import type { Locale } from '#lib/shared/format.ts';

const dict = {
	ar: {
		brand: 'موعد',
		tagline: 'حجز ذكي وإدارة عملاء بالذكاء الاصطناعي',
		nav_features: 'المميزات',
		nav_pricing: 'الأسعار',
		nav_faq: 'الأسئلة الشائعة',
		nav_demo: 'جرّب الديمو',
		nav_login: 'تسجيل الدخول',
		nav_start: 'ابدأ مجانًا',
		nav_dashboard: 'لوحة التحكم',
		nav_appointments: 'المواعيد',
		nav_clients: 'العملاء',
		nav_services: 'الخدمات والفريق',
		nav_inbox: 'مساعد الذكاء الاصطناعي',
		nav_automations: 'التذكيرات والأتمتة',
		nav_settings: 'الإعدادات',
		nav_booking_page: 'صفحة الحجز العامة',
		nav_logout: 'تسجيل الخروج',
		search: 'بحث…',
		save: 'حفظ',
		cancel: 'إلغاء',
		add: 'إضافة',
		edit: 'تعديل',
		delete: 'حذف',
		loading: 'جارٍ التحميل…',
		empty: 'لا توجد بيانات بعد',
		today: 'اليوم',
		status_pending: 'قيد التأكيد',
		status_confirmed: 'مؤكد',
		status_completed: 'مكتمل',
		status_cancelled: 'ملغي',
		status_no_show: 'لم يحضر',
		book_now: 'احجز الآن',
		ai_assistant: 'المساعد الذكي',
		ai_placeholder: 'اسأل عن الأسعار أو المواعيد المتاحة…',
		send: 'إرسال'
	},
	en: {
		brand: 'Mawid',
		tagline: 'AI booking & client CRM for service businesses',
		nav_features: 'Features',
		nav_pricing: 'Pricing',
		nav_faq: 'FAQ',
		nav_demo: 'Live demo',
		nav_login: 'Sign in',
		nav_start: 'Start free',
		nav_dashboard: 'Dashboard',
		nav_appointments: 'Appointments',
		nav_clients: 'Clients',
		nav_services: 'Services & team',
		nav_inbox: 'AI receptionist',
		nav_automations: 'Reminders & automations',
		nav_settings: 'Settings',
		nav_booking_page: 'Public booking page',
		nav_logout: 'Sign out',
		search: 'Search…',
		save: 'Save',
		cancel: 'Cancel',
		add: 'Add',
		edit: 'Edit',
		delete: 'Delete',
		loading: 'Loading…',
		empty: 'Nothing here yet',
		today: 'Today',
		status_pending: 'Pending',
		status_confirmed: 'Confirmed',
		status_completed: 'Completed',
		status_cancelled: 'Cancelled',
		status_no_show: 'No-show',
		book_now: 'Book now',
		ai_assistant: 'AI assistant',
		ai_placeholder: 'Ask about prices or available times…',
		send: 'Send'
	}
} as const;

export type DictKey = keyof (typeof dict)['ar'];

class I18n {
	locale = $state<Locale>('ar');
	get dir() {
		return this.locale === 'ar' ? 'rtl' : 'ltr';
	}
	t = (key: DictKey): string => dict[this.locale][key];
	set(locale: Locale) {
		this.locale = locale;
		if (typeof document !== 'undefined') {
			document.documentElement.lang = locale;
			document.documentElement.dir = this.dir;
			localStorage.setItem('mawid-locale', locale);
		}
	}
	toggle() {
		this.set(this.locale === 'ar' ? 'en' : 'ar');
	}
	init() {
		if (typeof localStorage !== 'undefined') {
			const saved = localStorage.getItem('mawid-locale');
			if (saved === 'ar' || saved === 'en') this.set(saved);
		}
	}
}

export const i18n = new I18n();
