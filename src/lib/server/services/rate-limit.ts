/**
 * Fixed-window rate limiting for public endpoints (booking, chat,
 * availability, catalog) — extended concurrency audit 2026-12-25: Mawid
 * had none, so a script could spam D1 writes and paid AI calls.
 *
 * The counter moves only inside ONE atomic statement:
 *   INSERT … ON CONFLICT(bucket) DO UPDATE SET count = count + 1
 *   WHERE count < limit RETURNING count
 * The bound is in the statement itself (AGENTS.md: never read-then-write
 * for a quota). 100 parallel requests against a limit of 20 admit exactly
 * 20; the rest get no row back and are rejected with 429.
 *
 * Buckets are per scope + business + hashed client IP + window, plus a
 * per-business ceiling bucket so rotating IPs cannot flood one tenant.
 * Only the SHA-256 hash of the IP is stored.
 */
import { lt, sql } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';

export interface RateLimitRule {
	/** Max admitted requests per IP per window. */
	perIp: number;
	/** Max admitted requests per business per window (all IPs). */
	perBusiness: number;
	windowMs: number;
}

export const RATE_LIMITS = {
	/** Booking creation writes + webhooks: tight. */
	booking: { perIp: 10, perBusiness: 60, windowMs: 60_000 },
	/** Chat writes D1 rows and may call a paid AI provider: tight. */
	chat: { perIp: 20, perBusiness: 120, windowMs: 60_000 },
	/** Availability polling from the booking page: generous. */
	availability: { perIp: 120, perBusiness: 600, windowMs: 60_000 },
	/** Public catalog reads. */
	catalog: { perIp: 120, perBusiness: 600, windowMs: 60_000 },
	/** Authenticated webhook test (outbound fetch): tight per business. */
	webhookTest: { perIp: 10, perBusiness: 10, windowMs: 60_000 }
} satisfies Record<string, RateLimitRule>;

export type RateLimitScope = keyof typeof RATE_LIMITS;

export interface RateLimitVerdict {
	allowed: boolean;
	/** Seconds until the current window ends (for Retry-After). */
	retryAfterSec: number;
}

async function hashIp(ip: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
	return [...new Uint8Array(digest)]
		.slice(0, 8)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

/** Client IP from proxy headers (Cloudflare first); never trust body data. */
export function clientIp(headers: Headers): string {
	const cf = headers.get('cf-connecting-ip');
	if (cf) return cf.trim();
	const forwarded = headers.get('x-forwarded-for');
	if (forwarded) return forwarded.split(',')[0].trim();
	return headers.get('x-real-ip')?.trim() || 'unknown';
}

/**
 * Atomically consume one unit from a bucket. Returns true when admitted.
 * Exported for tests; production callers use enforceRateLimit.
 */
export async function consumeBucket(
	db: Db,
	bucket: string,
	limit: number,
	expiresAtMs: number
): Promise<boolean> {
	const rows = await db
		.insert(s.rateLimits)
		.values({ bucket, count: 1, expiresAt: new Date(expiresAtMs) })
		.onConflictDoUpdate({
			target: s.rateLimits.bucket,
			set: { count: sql`${s.rateLimits.count} + 1` },
			where: sql`${s.rateLimits.count} < ${limit}`
		})
		.returning({ count: s.rateLimits.count });
	return rows.length > 0;
}

export async function enforceRateLimit(
	db: Db,
	scope: RateLimitScope,
	businessId: string,
	headers: Headers,
	nowMs: number = Date.now()
): Promise<RateLimitVerdict> {
	const rule = RATE_LIMITS[scope];
	const windowStart = Math.floor(nowMs / rule.windowMs) * rule.windowMs;
	const windowEnd = windowStart + rule.windowMs;
	const retryAfterSec = Math.max(1, Math.ceil((windowEnd - nowMs) / 1000));
	const ipHash = await hashIp(clientIp(headers));

	// Per-IP first: a flooding IP must not burn the business-wide budget.
	const ipAllowed = await consumeBucket(
		db,
		`${scope}:ip:${businessId}:${ipHash}:${windowStart}`,
		rule.perIp,
		windowEnd
	);
	if (!ipAllowed) return { allowed: false, retryAfterSec };
	const businessAllowed = await consumeBucket(
		db,
		`${scope}:biz:${businessId}:${windowStart}`,
		rule.perBusiness,
		windowEnd
	);
	if (!businessAllowed) return { allowed: false, retryAfterSec };

	// Opportunistic bounded cleanup of expired buckets (indexed delete);
	// runs at most once per admitted request and only touches dead rows.
	if (Math.random() < 0.02) {
		await db.delete(s.rateLimits).where(lt(s.rateLimits.expiresAt, new Date(nowMs)));
	}
	return { allowed: true, retryAfterSec };
}
