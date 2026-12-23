# Mawid | موعد — AI Booking + Client CRM for Service Businesses

**Mawid** is an Arabic-first (RTL) SaaS that gives clinics, salons, consultants, and
coaches in MENA one link for online booking, a client CRM, an AI receptionist that
answers and books 24/7, and WhatsApp/email reminder automation — running entirely on
Cloudflare's free tier.

> **Live:** https://mawid.zeyadsleem1.workers.dev ·
> **Live demo account:** `demo@mawid.app` / `demo1234` ·
> **Public booking page:** https://mawid.zeyadsleem1.workers.dev/book/noor-clinic
> (The demo clinic self-seeds on first request — see `SEED_DEMO` below.)

![Landing](docs/screenshots/01-landing.png)
![Dashboard](docs/screenshots/04-dashboard.png)
![Public booking](docs/screenshots/02-booking.png)

## What it does

- **Public booking page** per business (`/book/<slug>`) — real availability computed
  from working hours, service duration, staff, and existing appointments in the
  business timezone, with double-booking prevention (409 on conflict).
- **AI receptionist** — chat widget on the booking page + inbox in the dashboard.
  Answers prices/hours/location from live business data, offers free slots, creates
  pending bookings, and escalates to a human. Works with **zero API keys** via a
  deterministic demo engine, or with any OpenAI-compatible provider
  (`AI_API_KEY` / `AI_BASE_URL` / `AI_MODEL`), grounded in the same data.
- **Dashboard** — KPIs and charts (revenue, bookings by status/source), appointments
  with status management and rescheduling (overlap-guarded), and an AI inbox.
- **Client CRM** — searchable/sortable/filterable table, client profiles with visit
  history, notes, and tags.
- **Services, team & working hours** management.
- **Automations** — reminder rules, a message outbox (WhatsApp/email, simulated
  until provider keys are added), and webhook endpoints with test delivery.
- **Settings** — business profile/branding, hashed API keys, audit log, demo reset.
- **Auth & onboarding** — email/password (Better Auth), one-click demo login,
  workspace creation.
- **Arabic RTL + English LTR**, dark/light themes, fully responsive.
- **WebMCP tools** (`src/lib/webmcp.ts`) — safe agent-callable tools registered via
  `document.modelContext.registerTool` (with `navigator.modelContext` fallback and
  feature detection): `list_services`, `get_pricing`, `check_availability`,
  `get_faq`, `get_contact_info` (all `readOnlyHint`), plus navigation-only
  `navigate`, `book_demo`, and `open_demo_login`. No tool submits a booking or
  signs anyone in; the user always confirms on the page.

## Architecture

```mermaid
flowchart LR
    subgraph Client
        B[Browser<br/>Svelte 5 + TanStack Query/Table/Form/Virtual + LayerChart]
    end
    subgraph Cloudflare["Cloudflare Worker (free tier)"]
        SK[SvelteKit 3<br/>SSR pages + form actions]
        API[Hono + oRPC typed contract<br/>/api/rpc/* + REST /api/*]
        AUTH[Better Auth<br/>email/password + sessions]
        AI[AI receptionist<br/>demo engine / OpenAI-compatible]
        BOOT[Bootstrap<br/>migrate + demo seed on first request]
    end
    D1[(Cloudflare D1<br/>Drizzle ORM · 18 tables)]
    EXT[WhatsApp / Resend / Webhooks<br/>optional providers]

    B --> SK
    B --> API
    SK --> AUTH
    API --> AI
    SK --> D1
    API --> D1
    AUTH --> D1
    BOOT --> D1
    API --> EXT
```

Slot generation and overlap logic live in `src/lib/shared/slots.ts` (timezone-correct
via `Intl`, unit-tested). The Hono API is mounted inside SvelteKit at `/api/*`, so the
whole product ships as **one Worker** — no separate API server to pay for.

## Stack & why

| Layer             | Choice                                                                  | Why                                                                                          |
| ----------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Framework         | **SvelteKit 3 + Svelte 5 (runes)**                                      | Full-stack in one deployable; tiny client bundles; first-class Cloudflare support            |
| API               | **oRPC + Hono** (`/api/rpc/*`, shared Zod contract)                     | End-to-end typed client (`rpc.*`, zero hand-written fetch); REST `/api/*` kept as public API |
| Auth              | **Better Auth** + Drizzle adapter                                       | Self-hosted sessions in D1, no per-MAU pricing                                               |
| Database          | **Drizzle ORM + Cloudflare D1**                                         | SQLite at the edge, free tier, typed schema + migrations                                     |
| Data/forms/tables | **TanStack Svelte Query / Table / Form / Virtual**                      | Cache-aware oRPC calls, CRM grid, validated forms, virtualized AI inbox                      |
| Charts            | **LayerChart**                                                          | Dashboard bookings chart in brand color — no hand-drawn SVG                                  |
| SEO               | **svelte-meta-tags** + dynamic sitemap/robots                           | Canonical/OG/Twitter/JSON-LD per page; `/book/<slug>` pages in sitemap from DB               |
| UI                | **shadcn-svelte-style components on Bits UI + Lucide**, Tailwind CSS v4 | Owned components (no black-box library), accessible primitives, teal/gold theme              |
| Infra as code     | **Alchemy v2** (exact-pinned beta)                                      | D1 + Worker + bindings declared in `alchemy.run.ts`, one-command deploy                      |
| Fallback deploy   | **`cf` + `cloudflare.config.ts`** (adapter-cloudflare 10)               | The adapter's native config if you prefer not to use Alchemy                                 |

> **Note on 21st.dev:** its registry is React-first, so those components can't be
> dropped into Svelte. Mawid uses the Svelte-native equivalent of the same idea —
> shadcn-svelte-style owned components built on Bits UI primitives — keeping the
> design-system quality without a React runtime.

## Local development (no Cloudflare account needed)

```bash
pnpm install
pnpm dev            # http://localhost:5173
```

That's it. The dev server runs a local D1 (via adapter-cloudflare's platform proxy);
on first request the app applies migrations and seeds the demo clinic automatically.
Log in with `demo@mawid.app` / `demo1234`, or open `/book/noor-clinic`.

Optional: copy `.env.example` to `.env` to set a real `BETTER_AUTH_SECRET` or an
AI provider key. Without an AI key, the deterministic demo engine answers instead.

```bash
pnpm check          # svelte-check (types)
pnpm exec vp check  # Vite+ format (oxfmt) + lint (oxlint) + typecheck
pnpm test           # vp test — slot/timezone/overlap unit tests
pnpm test:e2e       # Playwright smoke + axe a11y (desktop + 360px mobile)
pnpm build          # vp build — production build (adapter-cloudflare)
pnpm bundle         # client bundle report + size budget (after build)
pnpm screenshots    # capture docs/screenshots (dev server must be running)
pnpm db:generate    # new Drizzle migration after schema changes
```

## Deploy to Cloudflare (free tier)

### Option A — Alchemy (infrastructure as code, recommended)

```bash
pnpm install
pnpm alchemy profile        # connect your Cloudflare account (once, browser OAuth)

BETTER_AUTH_SECRET=$(openssl rand -base64 32) \
BETTER_AUTH_URL=https://mawid.<your-subdomain>.workers.dev \
pnpm alchemy deploy --stage prod
```

Alchemy provisions the D1 database, applies `migrations/`, builds the SvelteKit app,
and deploys it as a Worker with `DB`, secret, and plain-text bindings wired up.
`AI_API_KEY` is optional — without it the demo AI engine runs. After the first
deploy, set `BETTER_AUTH_URL` to the real URL Alchemy prints and redeploy once so
auth callbacks match. Tear down with `pnpm alchemy destroy --stage prod`.

### Option B — `cf` (adapter-cloudflare native)

```bash
# 1. Edit cloudflare.config.ts: set BETTER_AUTH_URL to your real domain.
# 2. Provide secrets via .dev.vars locally / your CI secret store in production:
#    BETTER_AUTH_SECRET=...   AI_API_KEY=... (optional)
pnpm build
pnpm cf deploy
```

The D1 binding (`DB` → `mawid-db`) is declared in `cloudflare.config.ts`; the app
also self-migrates and (with `SEED_DEMO=true`) self-seeds on first request, so a
fresh database works immediately. `wrangler.jsonc` is kept only for
`wrangler d1 migrations` commands.

### Production checklist

- Set a strong `BETTER_AUTH_SECRET` and the real `BETTER_AUTH_URL`.
- Keep `SEED_DEMO=true` **only** for the public portfolio demo (the demo login is
  intentionally public). For a real business, deploy with `SEED_DEMO=false` and
  sign up normally.
- Add `AI_API_KEY` for LLM answers, `WHATSAPP_TOKEN`/`WHATSAPP_PHONE_ID` and
  `RESEND_API_KEY` to send real reminders instead of simulating them in the outbox.

## Environment variables

| Variable                               | Required | Default                     | Purpose                                              |
| -------------------------------------- | -------- | --------------------------- | ---------------------------------------------------- |
| `BETTER_AUTH_SECRET`                   | Prod     | dev fallback                | Session signing secret (`openssl rand -base64 32`)   |
| `BETTER_AUTH_URL`                      | Prod     | `http://localhost:5173`     | Public origin for auth callbacks                     |
| `SEED_DEMO`                            | No       | `true`                      | Seed demo clinic + `demo@mawid.app` on first request |
| `AI_API_KEY`                           | No       | —                           | Enables OpenAI-compatible AI; unset = demo engine    |
| `AI_BASE_URL`                          | No       | `https://api.openai.com/v1` | Any OpenAI-compatible endpoint                       |
| `AI_MODEL`                             | No       | `gpt-4o-mini`               | Chat model name                                      |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_ID` | No       | —                           | Real WhatsApp reminder sends                         |
| `RESEND_API_KEY`                       | No       | —                           | Real email reminder sends                            |
| `DATABASE_URL`                         | No       | `file:./local.db`           | Local SQLite fallback when no D1 binding exists      |

## Project structure

```
alchemy.run.ts          Alchemy IaC: D1 + SvelteKit Worker + bindings
cloudflare.config.ts    adapter-cloudflare 10 config (cf deploy path)
migrations/             Drizzle SQL migrations (applied by Alchemy/bootstrap)
src/hooks.server.ts     registers Worker env, bootstrap, Better Auth handler
src/lib/server/         db, auth, Hono API, AI, booking, seed, bootstrap
src/lib/shared/         slot generation + overlap logic (unit-tested)
src/lib/components/     shadcn-svelte-style UI on Bits UI
src/routes/             landing, book/[slug], dashboard/*, login/signup/onboarding
tests/                  unit tests (vp test)
e2e/                    Playwright smoke + a11y tests
docs/                   case study, video demo script, screenshots
```

## Roadmap

- [ ] Real WhatsApp Business API sending + template messages
- [ ] Payments (Paymob / Stripe) with deposits to reduce no-shows
- [ ] Google Calendar two-way sync
- [ ] Multi-branch businesses and staff-level permissions
- [ ] Cron-triggered reminder dispatch from the outbox (Cloudflare Cron Triggers)
- [ ] Public API keys with scoped rate limits

## License

MIT — see [LICENSE](LICENSE). Built by [Zeyad Sleem](https://zeyadsleem.github.io/).
