export type Locale = 'ar' | 'en';

export function money(amount: number, currency = 'EGP', locale: Locale = 'ar'): string {
	try {
		return new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
			style: 'currency',
			currency,
			maximumFractionDigits: 0
		}).format(amount);
	} catch {
		return `${amount} ${currency}`;
	}
}

export function fmtDate(
	date: Date | string | number,
	locale: Locale = 'ar',
	timeZone = 'Africa/Cairo'
): string {
	return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
		timeZone,
		weekday: 'short',
		day: 'numeric',
		month: 'short'
	}).format(new Date(date));
}

export function fmtTime(
	date: Date | string | number,
	locale: Locale = 'ar',
	timeZone = 'Africa/Cairo'
): string {
	return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
		timeZone,
		hour: 'numeric',
		minute: '2-digit'
	}).format(new Date(date));
}

export function fmtDateTime(
	date: Date | string | number,
	locale: Locale = 'ar',
	timeZone = 'Africa/Cairo'
): string {
	return `${fmtDate(date, locale, timeZone)} · ${fmtTime(date, locale, timeZone)}`;
}
