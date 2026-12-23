import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { PAGE_TRANSITION_MS, navDirection } from '../src/lib/page-transition.ts';

// Page transitions (2026-12-23): fast but beautiful, RTL-aware, and never
// forced on prefers-reduced-motion users.
describe('page transitions', () => {
	it('enter duration stays in the fast-but-beautiful 220-320ms window', () => {
		expect(PAGE_TRANSITION_MS).toBeGreaterThanOrEqual(220);
		expect(PAGE_TRANSITION_MS).toBeLessThanOrEqual(320);
	});

	it('direction: deeper/sibling is forward, shallower is back', () => {
		expect(navDirection('/', '/login')).toBe('forward');
		expect(navDirection('/dashboard', '/dashboard/clients')).toBe('forward');
		expect(navDirection('/dashboard/clients', '/dashboard/appointments')).toBe('forward');
		expect(navDirection('/dashboard/clients/42', '/dashboard/clients')).toBe('back');
		expect(navDirection('/dashboard', '/')).toBe('back');
	});

	it('direction: history popstate follows its delta', () => {
		expect(navDirection('/dashboard/clients', '/dashboard', 'popstate', -1)).toBe('back');
		expect(navDirection('/dashboard', '/dashboard/clients', 'popstate', 1)).toBe('forward');
	});

	it('root layout drives View Transitions and CSS honors reduced motion + RTL', () => {
		const layout = readFileSync(join(process.cwd(), 'src/routes/+layout.svelte'), 'utf8');
		expect(layout).toContain('onNavigate');
		expect(layout).toContain('startViewTransition');
		const css = readFileSync(join(process.cwd(), 'src/app.css'), 'utf8');
		expect(css).toContain('::view-transition-new(root)');
		expect(css).toContain('280ms cubic-bezier(0.22, 1, 0.36, 1)');
		expect(css).toMatch(/\[dir='rtl'\][\s\S]*?--page-enter-x: -14px/);
		expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*?::view-transition-new\(root\)/);
	});
});
