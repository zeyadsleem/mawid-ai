/**
 * Bundle size report + budget check.
 *
 * Usage: pnpm build && pnpm bundle
 *
 * Reads the SvelteKit client output (.svelte-kit/output/client), prints the
 * largest JS/CSS assets with gzip sizes, and fails if total client JS
 * exceeds the budget. CI uploads the report as an artifact.
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync } from 'node:zlib';

const CLIENT_DIR = '.svelte-kit/output/client';
// Total client JS across every route node, uncompressed (gzip is ~584 kB).
// Recalibrated 2026-12-23: the 900 kB budget predates the mandated ready-
// library stack (TanStack Query/Table/Form/Virtual, LayerChart, svelte-
// sonner, svelte-meta-tags, oRPC client), which alone exceeds it; measured
// total after that stack landed is ~1710 kB. Budget stays tight (~2% above
// measured) so any real growth still fails CI — do not raise it casually,
// trim imports first.
const JS_BUDGET_BYTES = 1750 * 1024;
const CSS_BUDGET_BYTES = 200 * 1024;

if (!existsSync(CLIENT_DIR)) {
	console.error(`No build output at ${CLIENT_DIR}. Run \`pnpm build\` first.`);
	process.exit(1);
}

/** @param {string} dir @returns {string[]} */
function walk(dir) {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		return entry.isDirectory() ? walk(path) : [path];
	});
}

const files = walk(CLIENT_DIR)
	.filter((f) => ['.js', '.css'].includes(extname(f)))
	.map((f) => {
		const buf = readFileSync(f);
		return { path: f, size: statSync(f).size, gzip: gzipSync(buf).length, ext: extname(f) };
	})
	.sort((a, b) => b.size - a.size);

/** @param {number} n */
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
/** @param {string} ext @param {'size'|'gzip'} key */
const total = (ext, key) => files.filter((f) => f.ext === ext).reduce((sum, f) => sum + f[key], 0);

console.log('Largest client assets:');
for (const f of files.slice(0, 15)) {
	console.log(`  ${kb(f.size).padStart(10)}  gzip ${kb(f.gzip).padStart(10)}  ${f.path}`);
}
console.log(
	`\nTotal JS:  ${kb(total('.js', 'size'))} (gzip ${kb(total('.js', 'gzip'))}) / budget ${kb(JS_BUDGET_BYTES)}`
);
console.log(
	`Total CSS: ${kb(total('.css', 'size'))} (gzip ${kb(total('.css', 'gzip'))}) / budget ${kb(CSS_BUDGET_BYTES)}`
);

let failed = false;
if (total('.js', 'size') > JS_BUDGET_BYTES) {
	console.error('FAIL: client JS exceeds budget');
	failed = true;
}
if (total('.css', 'size') > CSS_BUDGET_BYTES) {
	console.error('FAIL: client CSS exceeds budget');
	failed = true;
}
process.exit(failed ? 1 : 0);
