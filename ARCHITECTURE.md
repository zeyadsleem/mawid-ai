# Mawid | موعد — Architecture & Essential Stack

Production app (strict stack per `~/AGENTS.md`, adopted 2026-12-23):
ready libraries only, actually imported — enforced by `tests/stack.test.ts`
(a dependency sitting unused in `package.json` does not count) and
`tests/architecture.test.ts` (layer rules + contrast + hero/brand guards).

## Stack (all actually imported in `src/`)

| Layer | Library | Where it is used |
| --- | --- | --- |
| Framework | SvelteKit 3 + Svelte 5 (runes) + TypeScript strict | `src/routes/**` |
| Build/tooling | Vite+ (`vp` dev/build/test/check, oxlint/oxfmt — no ESLint/Prettier), pnpm pinned | `vite.config.ts` |
| Styling | Tailwind CSS v4, single-source tokens in `src/app.css`; `--brand-user` drives primary/brand/ring/accent in light + dark | `src/app.css`, brand-scope |
| UI | UI SDK (`@ui-sdk/core` + `@ui-sdk/svelte`, exact beta) wrappers in `src/lib/components/ui/*` (shadcn-svelte pattern, one UI library) | button/input/dialog/tabs/switch/… |
| Icons | Lucide (`@lucide/svelte`) only | everywhere |
| Fonts | Fontsource local (Cairo Variable, Tajawal, Inter Variable) — no Google Fonts | `src/routes/+layout.svelte` |
| API contract | **oRPC** (`@orpc/contract` + `@orpc/server` + `@orpc/client`) with shared Zod schemas | contract `src/lib/shared/contract.ts`, server `src/lib/server/api/router.ts`, client `src/lib/rpc-client.ts` |
| HTTP server | **Hono** (+ `@hono/zod-validator`) mounted in SvelteKit at `/api/*`; oRPC at `/api/rpc/*`, REST routes kept as public/external API | `src/lib/server/api/app.ts` |
| Auth & RBAC | Better Auth (sessions in D1) + workspace membership/role checked server-side on every dashboard procedure | `src/lib/server/auth.ts`, `router.ts` |
| DB | Drizzle ORM + Cloudflare D1 (libSQL locally) | `src/lib/server/db/*`, `migrations/` |
| Validation | Zod at every boundary (contract inputs/outputs, form schemas, form actions) | contract + routes |
| Server state | TanStack Svelte Query (cache/retries, SSR initial data) wrapping oRPC calls | dashboard + booking pages |
| Tables | TanStack Svelte Table (CRM grid: sort/filter/paginate) | `dashboard/clients` |
| Forms | TanStack Svelte Form + Zod (booking, services, settings profile) | book/services/settings |
| Virtual lists | TanStack Svelte Virtual (AI inbox conversation list, dynamic measurement) | `dashboard/inbox` |
| Charts | LayerChart (`BarChart`, brand color via `--primary`) — no hand-drawn SVG/canvas | `src/lib/features/dashboard/BarChart.svelte` |
| Toasts | svelte-sonner | layout + mutations |
| Theme | mode-watcher (fully customized light + dark) | layout |
| SEO | `svelte-meta-tags` (`MetaTags` + `JsonLd`) via `src/lib/features/seo/Seo.svelte`; canonical/OG/Twitter/robots/keywords per page; dynamic `sitemap.xml` (landing + signup + every `/book/<slug>` from DB); `robots.txt` route; OG images `static/og.png` + `static/og-booking.png` (1200×630); JSON-LD: WebSite + SoftwareApplication (offers from real plans) + FAQPage on landing, LocalBusiness/MedicalClinic/HealthAndBeautyBusiness + services + ReserveAction on booking pages; dashboard/login/onboarding `noindex` | `src/lib/shared/seo.ts`, `src/routes/sitemap.xml`, `src/routes/robots.txt` |
| Agent tools | WebMCP (`document.modelContext.registerTool`, safe read/navigation only) | `src/lib/webmcp.ts` |
| Infra | Alchemy v2 (D1 + Worker) / adapter-cloudflare fallback; deploy live first, GitHub after | `alchemy.run.ts`, `cloudflare.config.ts` |
| Quality | Vitest via `vp test` (domain/slots/architecture/stack/webmcp), Playwright + axe e2e, svelte-check, bundle report | `tests/`, `e2e/` |

Not used, deliberately: Sentry or any service needing manual signup/keys
(free/self-hosted only); TanStack Router/Start (no Svelte support —
SvelteKit routing stays); Google Fonts.

## Layers (onion)

```
src/lib/domain/          pure booking rules — knows nobody
src/lib/shared/          contract (oRPC+Zod), seo, slots, format, brand, site-content
src/lib/server/services/ booking/appointments/clients/catalog/inbox/automations/settings/ai
                         (depend on domain + db; every DB query lives here)
src/lib/server/api/      Hono app + oRPC router + requireBusiness context
src/routes/**            api layer too: load/actions = validation + HTTP mapping only
src/lib/components/ui/   UI SDK wrappers  ->  src/lib/features/  ->  route pages
src/lib/rpc-client.ts    typed oRPC client (browser) — no hand-written fetch in .svelte
```

Client data flow: TanStack Query/Mutation → `rpc.*` (typed contract) →
Hono `/api/rpc/*` → oRPC router (auth/workspace guard) → services → Drizzle/D1.
The two remaining server `fetch` calls are outbound integrations only
(AI provider, webhook delivery/test) inside services.

## Invariants

- Hero second line «ركّز على شغلك» is approved copy; brand color applies to
  everything (booking, assistant, dashboard, chart) via `--brand-user`.
- Booking: real availability, double-booking prevention (409/CONFLICT),
  overlap-guarded rescheduling. CRM: TanStack Table + client profiles.
- Webhooks fail-closed (`isSafeWebhookUrl`: https, public hosts only).
- Canonical/OG/JSON-LD URLs are absolute against the production origin
  (`src/lib/shared/seo.ts`), never the request host.
