import { cubicOut } from 'svelte/easing';

/**
 * Page transitions: fast but beautiful (Zeyad, 2026-12-23) — an Android-like
 * crossfade + gentle slide instead of an instant, jarring swap.
 *
 * Primary path: the native View Transitions API, driven from the root
 * layout's `onNavigate` (see src/routes/+layout.svelte) and styled in
 * src/app.css (`::view-transition-old/new(root)`).
 * Fallback path: browsers without View Transitions (older Chromium/WebView,
 * e.g. Zeyad's Huawei Y5) get a Svelte `fly` enter on the keyed page shell /
 * dashboard <main>. The fallback is disabled when View Transitions exist so
 * the two never stack, and both paths respect prefers-reduced-motion.
 */

/** Enter duration — inside the agreed 220–320ms window. */
export const PAGE_TRANSITION_MS = 280;

export type NavDirection = 'forward' | 'back';

/** Last navigation direction, shared with the fallback enter animation. */
let lastDirection: NavDirection = 'forward';

export function setNavDirection(direction: NavDirection) {
	lastDirection = direction;
}

/**
 * Direction of travel for the slide: history back/forward uses its delta,
 * otherwise going shallower (e.g. /dashboard/clients/1 -> /dashboard/clients)
 * reads as "back" and everything else as "forward".
 */
export function navDirection(
	fromPath: string | null | undefined,
	toPath: string | null | undefined,
	type?: string,
	delta?: number
): NavDirection {
	if (type === 'popstate' && typeof delta === 'number' && delta !== 0) {
		return delta < 0 ? 'back' : 'forward';
	}
	const depth = (path: string | null | undefined) => (path ?? '').split('/').filter(Boolean).length;
	return depth(toPath) < depth(fromPath) ? 'back' : 'forward';
}

export function prefersReducedMotion(): boolean {
	return (
		typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

export function supportsViewTransitions(): boolean {
	return typeof document !== 'undefined' && 'startViewTransition' in document;
}

/**
 * Svelte `fly` params for the fallback enter. Duration 0 (no visible motion)
 * on first paint, when View Transitions will handle it, or under
 * prefers-reduced-motion. The new page enters from the inline-end side —
 * left in RTL, right in LTR — and from the opposite side when going back.
 */
export function pageEnter(active: boolean) {
	if (!active || supportsViewTransitions() || prefersReducedMotion()) {
		return { x: 0, y: 0, duration: 0, easing: cubicOut };
	}
	const rtl = document.documentElement.dir === 'rtl';
	const sign = (rtl ? -1 : 1) * (lastDirection === 'back' ? -1 : 1);
	return { x: 14 * sign, y: 10, duration: PAGE_TRANSITION_MS, easing: cubicOut };
}
