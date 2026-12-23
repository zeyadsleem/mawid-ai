/**
 * SEO constants — single source for canonical/OG/sitemap/robots.
 * `SITE_URL` is the production origin; canonical + OG + JSON-LD URLs are
 * always absolute against it (never the request host), so preview/workers.dev
 * aliases don't split ranking signals.
 */
export const SITE_URL = 'https://mawid.zeyadsleem1.workers.dev';
export const SITE_NAME = 'موعد | Mawid';
export const SITE_NAME_EN = 'Mawid';
export const DEFAULT_TITLE = 'موعد | حجز ذكي وإدارة عملاء بالذكاء الاصطناعي';
export const DEFAULT_DESCRIPTION =
	'موعد هو نظام الحجز وإدارة العملاء العربي أولًا للعيادات والصالونات والاستشاريين: صفحة حجز أونلاين، مساعد ذكي يرد ويحجز 24/7، تذكيرات واتساب، ولوحة تحكم واحدة.';
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og.png`;
export const BOOKING_OG_IMAGE = `${SITE_URL}/og-booking.png`;
export const KEYWORDS = [
	'نظام حجز أونلاين',
	'حجز مواعيد',
	'إدارة عملاء CRM',
	'مساعد ذكي للحجز',
	'تذكيرات واتساب',
	'حجز عيادات',
	'حجز صالونات',
	'online booking system',
	'AI receptionist',
	'appointment scheduling'
];

export const absoluteUrl = (path: string) =>
	path.startsWith('http') ? path : `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
