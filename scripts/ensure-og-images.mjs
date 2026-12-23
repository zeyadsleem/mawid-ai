// Materialize static/og.png + static/og-booking.png from the base64
// source of truth in scripts/og-images.mjs (see that file for why the
// PNGs cannot be committed as binaries through the snapshot push).
// Idempotent and fast: files whose sha256 already matches are untouched.
// Wired into package.json prepare/test/build so CI and fresh clones
// always have the exact production OG images before tests or build run.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
	OG_BOOKING_PNG_BASE64,
	OG_BOOKING_PNG_SHA256,
	OG_PNG_BASE64,
	OG_PNG_SHA256
} from './og-images.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const images = [
	['static/og.png', OG_PNG_BASE64, OG_PNG_SHA256],
	['static/og-booking.png', OG_BOOKING_PNG_BASE64, OG_BOOKING_PNG_SHA256]
];

for (const [rel, base64, sha256] of images) {
	const path = join(root, rel);
	if (existsSync(path)) {
		const current = createHash('sha256').update(readFileSync(path)).digest('hex');
		if (current === sha256) continue;
	}
	const buf = Buffer.from(base64, 'base64');
	const actual = createHash('sha256').update(buf).digest('hex');
	if (actual !== sha256) {
		throw new Error(`${rel}: embedded base64 sha256 mismatch (${actual} != ${sha256})`);
	}
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, buf);
	console.log(`ensure-og-images: wrote ${rel} (${buf.length} bytes)`);
}
