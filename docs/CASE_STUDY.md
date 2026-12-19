# Mawid | موعد — Case Study

## The problem

Service businesses across MENA — dental clinics, salons, consultants, coaches — still
run bookings through phone calls and WhatsApp threads. That means double-bookings,
no-shows with no reminders, no client history, and a receptionist bottleneck for
questions like "how much is teeth whitening?" at 11pm.

Off-the-shelf booking tools are usually English-first, priced per seat in USD, and
don't speak Arabic or handle RTL. Mawid is built Arabic-first for this market.

## The product

One link per business (`/book/<slug>`) where clients see real availability and book
in under a minute. Behind it: a dashboard with KPIs, appointment management, a client
CRM, services/team/working-hours settings, reminder automation with a message outbox
and webhooks, and an **AI receptionist** that answers from the business's own data
(prices, hours, location), offers free slots, creates pending bookings, and escalates
to a human when needed.

## Engineering highlights

- **One Worker, free tier.** SvelteKit 3 (SSR + form actions) with a typed Hono API
  mounted at `/api/*`, deployed to Cloudflare Workers with D1 (SQLite) via Alchemy
  infrastructure-as-code. No servers, no per-seat SaaS bills for the operator.
- **Correct scheduling.** Timezone-aware slot generation from working hours, service
  duration, and existing appointments; overlap checks on booking and rescheduling;
  unit-tested (`tests/slots.test.ts`).
- **AI with a zero-key fallback.** With an OpenAI-compatible key, the receptionist is
  an LLM grounded in live business data. Without one, a deterministic engine answers
  the same intents and books real slots — the demo never breaks for lack of a key.
- **Self-provisioning demo.** First request applies migrations and seeds a full demo
  clinic (services, staff, clients, ~90 appointments, conversations), so a fresh
  deploy is instantly explorable. `SEED_DEMO=false` turns this off for production.
- **Arabic RTL + English LTR**, dark/light, responsive — shadcn-svelte-style owned
  components on Bits UI, Tailwind CSS v4, Lucide icons.
- **TanStack everywhere it earns its place:** Query for cache-aware dashboard/booking
  data, Table for the CRM grid, Form for validated booking/settings flows.
- **Security basics done right:** Better Auth sessions in D1, hashed API keys,
  audit log, secrets only via environment/bindings.

## Stack

SvelteKit 3 · Svelte 5 · Hono · Better Auth · Drizzle ORM · Cloudflare D1 + Workers ·
TanStack Query/Table/Form · Tailwind CSS v4 · Bits UI · Alchemy v2 · TypeScript

## ملخص بالعربية

**موعد** منصة حجز ذكية + إدارة عملاء (CRM) موجهة للعيادات والصالونات والمستشارين
في المنطقة العربية. كل نشاط تجاري يحصل على رابط حجز خاص يعرض المواعيد المتاحة
فعليًا حسب ساعات العمل والخدمة والموظف، مع منع الحجز المزدوج. تشمل المنصة لوحة
تحكم بمؤشرات ورسوم بيانية، إدارة مواعيد وعملاء وخدمات وفريق عمل، تذكيرات
تلقائية عبر واتساب/البريد، و**مساعد استقبال ذكي** يرد على الأسعار وساعات العمل
ويحجز مواعيد على مدار الساعة — ويعمل حتى بدون مفتاح ذكاء اصطناعي عبر محرك تجريبي
مدمج. المنصة عربية أولًا (RTL) مع دعم الإنجليزية، وتعمل بالكامل على الطبقة
المجانية من Cloudflare باستخدام SvelteKit وHono وBetter Auth وDrizzle/D1 وTanStack.

## Freelance service packages this project proves

1. **AI booking SaaS for clinics/salons** — public booking page, availability engine,
   double-booking prevention, dashboard, reminders. (Mawid core, rebranded per client.)
2. **WhatsApp AI receptionist** — chat widget/inbox that answers from business data
   and books appointments, with human escalation and an outbox for reminders.
3. **Arabic RTL SaaS dashboards & CRM** — bilingual RTL/LTR admin panels with
   TanStack tables, charts, search/filter, and client profiles.
4. **Cloudflare edge deployment** — SvelteKit/Hono on Workers + D1 with Alchemy IaC,
   free-tier friendly, one-command deploys.
5. **Auth + multi-tenant workspaces** — Better Auth email/password, onboarding,
   hashed API keys, audit logs, webhook integrations.
