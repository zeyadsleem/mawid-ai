/**
 * Pure booking domain — knows nobody: no DB, no server, no Svelte, no I/O.
 * Services (src/lib/server/services/*) depend on this + db; the api layer
 * (routes + Hono) depends on services. Enforced by tests/architecture.test.ts.
 */
import { addDays, localDateStr, zonedToUtc } from '../shared/slots';

export const APPOINTMENT_STATUSES = [
	'pending',
	'confirmed',
	'completed',
	'cancelled',
	'no_show'
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** Statuses that block a slot (completed also blocks — see BUSY_STATUSES). */
export const ACTIVE_STATUSES = ['pending', 'confirmed'] as const;
export const BUSY_STATUSES = [...ACTIVE_STATUSES, 'completed'] as const;

export function isActiveStatus(status: string): boolean {
	return (ACTIVE_STATUSES as readonly string[]).includes(status);
}

/**
 * Appointment state machine. Terminal states (completed/cancelled/no_show)
 * have no outgoing transitions, so a stale screen can never revive a
 * cancelled appointment over a newer booking. Re-applying the current
 * status is an idempotent no-op handled by the service claim.
 */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
	pending: ['confirmed', 'completed', 'cancelled', 'no_show'],
	confirmed: ['completed', 'cancelled', 'no_show'],
	completed: [],
	cancelled: [],
	no_show: []
};

export function allowedPreviousStatuses(target: AppointmentStatus): AppointmentStatus[] {
	return APPOINTMENT_STATUSES.filter((status) => APPOINTMENT_TRANSITIONS[status].includes(target));
}

/**
 * Canonical phone identity for the (businessId, phoneNormalized) unique
 * constraint. Egyptian numbers collapse to local 01… form whether entered
 * as 0100…, +20 100…, 0020100… or with Arabic-Indic digits/spaces/dashes;
 * other international numbers keep their +country form.
 */
export function normalizePhone(raw: string): string {
	const western = raw.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
	const trimmed = western.trim();
	const hasPlus = trimmed.startsWith('+');
	const digits = trimmed.replace(/\D/g, '');
	if (!digits) return '';
	if (digits.startsWith('0020') && digits.length === 14) return `0${digits.slice(4)}`;
	if (hasPlus && digits.startsWith('20') && digits.length === 12) return `0${digits.slice(2)}`;
	if (!hasPlus && digits.startsWith('20') && digits.length === 12) return `0${digits.slice(2)}`;
	if (!hasPlus && digits.length === 10 && digits.startsWith('1')) return `0${digits}`;
	return hasPlus ? `+${digits}` : digits;
}

/** Staff-specific windows override business-wide ones when present. */
export function effectiveWindows<T extends { staffId: string | null }>(
	windows: T[],
	staffId: string
): T[] {
	const staffWindows = windows.filter((w) => w.staffId === staffId);
	return staffWindows.length ? staffWindows : windows.filter((w) => !w.staffId);
}

export const DEFAULT_REMINDER_TEMPLATE =
	'تذكير بموعدك في {business}: {service} — {when}. كود الحجز {code}';

export function renderReminder(
	template: string,
	vars: { business: string; service: string; when: string; code: string; name: string }
): string {
	return (template || DEFAULT_REMINDER_TEMPLATE)
		.replaceAll('{business}', vars.business)
		.replaceAll('{service}', vars.service)
		.replaceAll('{when}', vars.when)
		.replaceAll('{code}', vars.code)
		.replaceAll('{name}', vars.name);
}

export function reminderSchedule(
	trigger: string,
	offsetHours: number,
	startsAt: Date,
	now: Date
): { scheduledFor: Date; status: 'simulated' | 'queued'; sentAt: Date | null } {
	const scheduledFor =
		trigger === 'booking_created' ? now : new Date(startsAt.getTime() - offsetHours * 3_600_000);
	const due = scheduledFor <= now;
	return { scheduledFor, status: due ? 'simulated' : 'queued', sentAt: due ? now : null };
}

export interface StatsAppointment {
	startsAt: Date;
	status: string;
	priceSnapshot: number;
	clientId: string;
}

/** Pure dashboard aggregation over the last-30-days appointment rows. */
export function summarizeDashboard(
	rows: StatsAppointment[],
	clientsTotal: number,
	timezone: string,
	now: Date
) {
	const todayStr = localDateStr(now, timezone);
	const todayStart = zonedToUtc(todayStr, 0, timezone);
	const weekStart = zonedToUtc(addDays(todayStr, -6), 0, timezone);
	const inRange = (from: Date, to?: Date) =>
		rows.filter((r) => r.startsAt >= from && (!to || r.startsAt < to));
	const revenue = (list: StatsAppointment[]) =>
		list.filter((r) => r.status !== 'cancelled').reduce((sum, r) => sum + r.priceSnapshot, 0);
	const last7 = Array.from({ length: 7 }, (_, i) => {
		const date = addDays(todayStr, i - 6);
		const from = zonedToUtc(date, 0, timezone);
		const to = zonedToUtc(addDays(date, 1), 0, timezone);
		const dayRows = inRange(from, to).filter((r) => r.status !== 'cancelled');
		return { date, bookings: dayRows.length, revenue: revenue(dayRows) };
	});
	const completed = rows.filter((r) => r.status === 'completed').length;
	const noShows = rows.filter((r) => r.status === 'no_show').length;
	const byClient = new Map<string, number>();
	for (const r of rows) byClient.set(r.clientId, (byClient.get(r.clientId) ?? 0) + 1);
	return {
		todayCount: inRange(todayStart, zonedToUtc(addDays(todayStr, 1), 0, timezone)).filter(
			(r) => r.status !== 'cancelled'
		).length,
		weekBookings: inRange(weekStart).filter((r) => r.status !== 'cancelled').length,
		monthRevenue: revenue(rows),
		clients: clientsTotal,
		noShowRate: completed + noShows ? Math.round((noShows / (completed + noShows)) * 100) : 0,
		repeatClients: [...byClient.values()].filter((n) => n > 1).length,
		pending: rows.filter((r) => r.status === 'pending' && r.startsAt >= todayStart).length,
		last7
	};
}
