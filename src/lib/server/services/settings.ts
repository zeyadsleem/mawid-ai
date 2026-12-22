/** Settings service: profile, members, API keys (hash-only storage), audit. */
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Db } from '../db';
import * as s from '../db/schema';
import { audit } from './booking';

export async function settingsData(db: Db, businessId: string) {
	const [memberRows, keyRows, auditRows] = await Promise.all([
		db
			.select({ member: s.members, user: s.user })
			.from(s.members)
			.innerJoin(s.user, eq(s.members.userId, s.user.id))
			.where(eq(s.members.businessId, businessId))
			.orderBy(asc(s.members.createdAt)),
		db
			.select()
			.from(s.apiKeys)
			.where(eq(s.apiKeys.businessId, businessId))
			.orderBy(desc(s.apiKeys.createdAt)),
		db
			.select()
			.from(s.auditLog)
			.where(eq(s.auditLog.businessId, businessId))
			.orderBy(desc(s.auditLog.createdAt))
			.limit(15)
	]);
	return { memberRows, keyRows, auditRows };
}

export async function updateProfile(
	db: Db,
	businessId: string,
	actor: string,
	data: Record<string, unknown> & { name: string }
) {
	await db.update(s.businesses).set(data).where(eq(s.businesses.id, businessId));
	await audit(db, businessId, actor, 'business.updated', 'business', businessId, data.name);
}

async function sha256Hex(input: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function randomKey(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(24));
	const b64 = btoa(String.fromCharCode(...bytes))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replaceAll('=', '');
	return `mwd_live_${b64}`;
}

/** Returns plaintext exactly once; only its SHA-256 hash is stored. */
export async function createApiKey(db: Db, businessId: string, actor: string, name: string) {
	const plaintext = randomKey();
	const [row] = await db
		.insert(s.apiKeys)
		.values({
			businessId,
			name,
			keyHash: await sha256Hex(plaintext),
			prefix: plaintext.slice(0, 16)
		})
		.returning();
	await audit(db, businessId, actor, 'api_key.created', 'api_key', row.id, row.name);
	return plaintext;
}
export async function deleteApiKey(db: Db, businessId: string, actor: string, id: string) {
	const deleted = await db
		.delete(s.apiKeys)
		.where(and(eq(s.apiKeys.id, id), eq(s.apiKeys.businessId, businessId)))
		.returning();
	if (!deleted.length) return null;
	await audit(db, businessId, actor, 'api_key.deleted', 'api_key', id, deleted[0].name);
	return deleted[0];
}
