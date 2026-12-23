# AGENTS.md — Mawid | موعد

## UI SDK (standing reference)

This project's UI primitives are built on **UI SDK** (`@ui-sdk/svelte` +
`@ui-sdk/core`, exact `0.1.0-beta.26`, Vercel Labs/shadcn, Apache-2.0, beta):
https://ui-sdk.dev/ is a standing reference — prefer its ready behaviors
(popup, selection, typeahead, focus, drag, virtualizer) over hand-building
interactions, alongside shadcn-svelte and WebMCP.

Before building or changing any UI here:

1. Follow the ui-sdk skill if it is installed
   (`node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` ships with the package).
2. Read `node_modules/@ui-sdk/svelte/docs/llms.txt`, then the component pages
   you use under `node_modules/@ui-sdk/svelte/docs/components/`.
3. To build a new component, also search
   `node_modules/@ui-sdk/svelte/docs/core.md` by heading and read
   `rendering.md` next to it. Don't read compiled `dist/*.js`.

Conventions in this repo:

- App code imports the styled wrappers in `src/lib/components/ui/*`
  (button, input, textarea, label, avatar, select, dialog, tabs, switch),
  which wrap `@ui-sdk/svelte/*` parts and keep Mawid's warm paper/emerald
  light/dark themes. Don't hand-roll `role="dialog" | "tablist" | "switch" |
  "listbox"` etc. — extend a wrapper or add one on the UI SDK part.
- `@import '@ui-sdk/core/layer.css';` stays the first line of `src/app.css`,
  above Tailwind. `@ui-sdk/core/web.css` (optional default look) is
  intentionally not imported; parts are styled with Tailwind classes.
- RTL needs no provider: components read direction from the page. Use logical
  CSS properties (`ps-`/`pe-`, `start-`/`end-`) in wrapper classes.
- Fonts stay local Fontsource (Cairo headings, Tajawal/Inter body); no
  Google Fonts. Hero second line «ركّز على شغلك» is approved copy.

## Architecture (2026-12-22, enforced by tests/architecture.test.ts in CI)

- `src/lib/domain/` — pure booking rules (statuses, windows, reminders,
  dashboard math). Knows nobody: no DB/server/Svelte imports.
- `src/lib/server/services/` — booking, appointments, clients, catalog,
  inbox, automations, settings, onboarding, ai. Depend on domain + db;
  every DB query lives here (audit included).
- `src/lib/server/api/` — Hono app + oRPC router (`router.ts`, contract in
  `src/lib/shared/contract.ts`, client `src/lib/rpc-client.ts`) +
  `requireBusiness` context (single copy). No hand-written `fetch` in
  `.svelte` files — app data goes through `rpc.*` (guarded by
  `tests/stack.test.ts`, which also proves TanStack Virtual, LayerChart and
  svelte-meta-tags are actually imported). Full stack: `ARCHITECTURE.md`.
  Routes (`src/routes/**/+page.server.ts`) are api layer too: validation +
  HTTP mapping only, never schema/drizzle.
- Frontend: `src/lib/components/ui/*` (UI SDK wrappers) -> `src/lib/features/*`
  (chat, brand, appointments, dashboard, forms) -> route pages.
- Tokens single source: `src/app.css`; `--brand-user` drives primary/brand/
  ring/accent/secondary in light+dark (brand-scope). Default fallback color:
  `DEFAULT_BRAND_COLOR` in `src/lib/shared/brand.ts`.
- Webhooks are fail-closed (`isSafeWebhookUrl`: https, public hosts only).
