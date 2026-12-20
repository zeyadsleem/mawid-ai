/**
 * Pure availability logic — unit-tested in tests/slots.test.ts.
 * All wall-clock times are minutes-from-midnight in the business timezone;
 * instants are converted with Intl so Africa/Cairo etc. behave correctly
 * even when the server runs in UTC (Cloudflare Workers).
 */

export interface WorkingWindow {
	dayOfWeek: number; // 0=Sunday … 6=Saturday
	startMin: number;
	endMin: number;
	isOpen: boolean;
}

export interface BusyInterval {
	startsAt: Date;
	endsAt: Date;
}

export interface Slot {
	startMin: number;
	label: string; // "10:30"
	startsAt: Date;
	endsAt: Date;
	available: boolean;
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
	return aStart < bEnd && bStart < aEnd;
}

export function isFree(start: Date, end: Date, busy: BusyInterval[]): boolean {
	return !busy.some((b) => overlaps(start, end, b.startsAt, b.endsAt));
}

/** Offset (ms) of `timeZone` at instant `date`: localWallClock - UTC. */
function tzOffsetMs(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	}).formatToParts(date);
	const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
	const asUtc = Date.UTC(
		get('year'),
		get('month') - 1,
		get('day'),
		get('hour'),
		get('minute'),
		get('second')
	);
	return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Convert a business-local date + minutes-from-midnight to a UTC instant. */
export function zonedToUtc(dateStr: string, minutes: number, timeZone: string): Date {
	const [y, m, d] = dateStr.split('-').map(Number);
	const guess = Date.UTC(y, m - 1, d, 0, minutes);
	const offset = tzOffsetMs(new Date(guess), timeZone);
	return new Date(guess - offset);
}

/** Business-local YYYY-MM-DD for an instant. */
export function localDateStr(date: Date, timeZone: string): string {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(date);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(dateStr: string, days: number): string {
	const [y, m, d] = dateStr.split('-').map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d + days));
	return dt.toISOString().slice(0, 10);
}

export function dayOfWeek(dateStr: string): number {
	const [y, m, d] = dateStr.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function minutesLabel(min: number): string {
	const h = Math.floor(min / 60);
	const m = min % 60;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface GenerateSlotsInput {
	date: string; // YYYY-MM-DD business-local
	windows: WorkingWindow[];
	durationMin: number;
	stepMin?: number;
	busy?: BusyInterval[];
	timeZone?: string;
	now?: Date;
	/** Hide slots starting sooner than this many minutes from now. */
	leadMin?: number;
}

export function generateSlots(input: GenerateSlotsInput): Slot[] {
	const {
		date,
		windows,
		durationMin,
		stepMin = 30,
		busy = [],
		timeZone = 'Africa/Cairo',
		now = new Date(),
		leadMin = 30
	} = input;
	const dow = dayOfWeek(date);
	const slots: Slot[] = [];
	for (const w of windows) {
		if (!w.isOpen || w.dayOfWeek !== dow) continue;
		for (let start = w.startMin; start + durationMin <= w.endMin; start += stepMin) {
			const startsAt = zonedToUtc(date, start, timeZone);
			const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
			const tooSoon = startsAt.getTime() < now.getTime() + leadMin * 60_000;
			slots.push({
				startMin: start,
				label: minutesLabel(start),
				startsAt,
				endsAt,
				available: !tooSoon && isFree(startsAt, endsAt, busy)
			});
		}
	}
	return slots.sort((a, b) => a.startMin - b.startMin);
}
