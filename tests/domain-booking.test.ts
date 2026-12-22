import { describe, expect, it } from 'vite-plus/test';
import {
	ACTIVE_STATUSES,
	BUSY_STATUSES,
	effectiveWindows,
	isActiveStatus,
	reminderSchedule,
	renderReminder,
	summarizeDashboard
} from '../src/lib/domain/booking';

// Characterization: pins behavior that lived in server/domain.ts before the
// layered refactor (2026-12-22). If these change, behavior changed.
describe('domain booking (characterization)', () => {
	it('active/busy statuses unchanged', () => {
		expect([...ACTIVE_STATUSES]).toEqual(['pending', 'confirmed']);
		expect([...BUSY_STATUSES]).toEqual(['pending', 'confirmed', 'completed']);
		expect(isActiveStatus('pending')).toBe(true);
		expect(isActiveStatus('cancelled')).toBe(false);
	});
	it('staff windows override business windows', () => {
		const w = [{ staffId: null }, { staffId: 'a' }, { staffId: 'b' }];
		expect(effectiveWindows(w, 'a')).toEqual([{ staffId: 'a' }]);
		expect(effectiveWindows(w, 'zz')).toEqual([{ staffId: null }]);
	});
	it('reminder template + default + schedule', () => {
		const vars = { business: 'عيادة', service: 'كشف', when: 'غدًا', code: 'MWD-1', name: 'سارة' };
		expect(renderReminder('', vars)).toContain('عيادة');
		expect(renderReminder('أهلًا {name} {code}', vars)).toBe('أهلًا سارة MWD-1');
		const now = new Date('2026-12-22T10:00:00Z');
		const start = new Date('2026-12-23T10:00:00Z');
		expect(reminderSchedule('booking_created', 24, start, now).status).toBe('simulated');
		expect(reminderSchedule('before', 24, start, now)).toMatchObject({ status: 'simulated' });
		expect(reminderSchedule('before', 1, start, now).status).toBe('queued');
	});
	it('dashboard summary math unchanged', () => {
		const now = new Date('2026-12-22T10:00:00Z'); // 12:00 Cairo
		const rows = [
			{
				startsAt: new Date('2026-12-22T08:00:00Z'),
				status: 'completed',
				priceSnapshot: 300,
				clientId: 'c1'
			},
			{
				startsAt: new Date('2026-12-22T09:00:00Z'),
				status: 'pending',
				priceSnapshot: 200,
				clientId: 'c1'
			},
			{
				startsAt: new Date('2026-12-21T09:00:00Z'),
				status: 'no_show',
				priceSnapshot: 100,
				clientId: 'c2'
			},
			{
				startsAt: new Date('2026-12-20T09:00:00Z'),
				status: 'cancelled',
				priceSnapshot: 999,
				clientId: 'c3'
			}
		];
		const s = summarizeDashboard(rows, 3, 'Africa/Cairo', now);
		expect(s.todayCount).toBe(2);
		expect(s.monthRevenue).toBe(600); // cancelled excluded
		expect(s.noShowRate).toBe(50);
		expect(s.repeatClients).toBe(1);
		expect(s.pending).toBe(1);
		expect(s.clients).toBe(3);
		expect(s.last7).toHaveLength(7);
		expect(s.last7.at(-1)).toMatchObject({ date: '2026-12-22', bookings: 2, revenue: 500 });
	});
});
