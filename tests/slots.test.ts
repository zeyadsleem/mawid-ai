import { describe, expect, it } from 'vite-plus/test';
import {
	generateSlots,
	isFree,
	overlaps,
	zonedToUtc,
	localDateStr,
	addDays,
	dayOfWeek,
	type WorkingWindow
} from '../src/lib/shared/slots';

const windows: WorkingWindow[] = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
	dayOfWeek: day,
	startMin: 10 * 60,
	endMin: 22 * 60,
	isOpen: day !== 5 // Friday closed
}));

describe('timezone conversion', () => {
	it('converts Africa/Cairo wall time to UTC (UTC+2 in winter)', () => {
		// 2026-01-15 10:00 Cairo = 08:00 UTC
		expect(zonedToUtc('2026-01-15', 600, 'Africa/Cairo').toISOString()).toBe(
			'2026-01-15T08:00:00.000Z'
		);
	});
	it('round-trips local date', () => {
		const instant = zonedToUtc('2026-06-01', 30, 'Africa/Cairo');
		expect(localDateStr(instant, 'Africa/Cairo')).toBe('2026-06-01');
	});
	it('addDays and dayOfWeek agree', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(dayOfWeek('2026-12-18')).toBe(5); // Friday
	});
});

describe('generateSlots', () => {
	const now = new Date('2026-12-17T00:00:00Z'); // Thursday
	it('produces slots inside working hours only', () => {
		const slots = generateSlots({ date: '2026-12-19', windows, durationMin: 30, now }); // Saturday
		expect(slots[0].label).toBe('10:00');
		expect(slots.at(-1)?.label).toBe('21:30');
		expect(slots).toHaveLength(24);
		expect(slots.every((s) => s.available)).toBe(true);
	});
	it('returns nothing on closed days', () => {
		expect(generateSlots({ date: '2026-12-18', windows, durationMin: 30, now })).toHaveLength(0);
	});
	it('respects service duration at closing time', () => {
		const slots = generateSlots({ date: '2026-12-19', windows, durationMin: 60, now });
		expect(slots.at(-1)?.label).toBe('21:00');
	});
	it('marks busy intervals unavailable (double-booking guard)', () => {
		const busy = [
			{
				startsAt: zonedToUtc('2026-12-19', 600, 'Africa/Cairo'),
				endsAt: zonedToUtc('2026-12-19', 645, 'Africa/Cairo')
			}
		];
		const slots = generateSlots({ date: '2026-12-19', windows, durationMin: 30, busy, now });
		expect(slots.find((s) => s.label === '10:00')?.available).toBe(false);
		expect(slots.find((s) => s.label === '10:30')?.available).toBe(false); // overlaps 10:00–10:45
		expect(slots.find((s) => s.label === '11:00')?.available).toBe(true);
	});
	it('hides slots in the past / inside lead time', () => {
		const slots = generateSlots({
			date: '2026-12-17',
			windows,
			durationMin: 30,
			now: zonedToUtc('2026-12-17', 12 * 60, 'Africa/Cairo'),
			leadMin: 30
		});
		expect(slots.find((s) => s.label === '12:00')?.available).toBe(false);
		expect(slots.find((s) => s.label === '12:30')?.available).toBe(true);
	});
});

describe('overlap primitives', () => {
	it('adjacent intervals do not overlap', () => {
		const a = new Date('2026-01-01T10:00:00Z');
		const b = new Date('2026-01-01T10:30:00Z');
		const c = new Date('2026-01-01T11:00:00Z');
		expect(overlaps(a, b, b, c)).toBe(false);
		expect(isFree(b, c, [{ startsAt: a, endsAt: b }])).toBe(true);
		expect(isFree(a, c, [{ startsAt: b, endsAt: c }])).toBe(false);
	});
});
