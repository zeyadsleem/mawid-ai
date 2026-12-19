# Mawid — 60–90s Narrated Demo Video Script

Record at 1440×900 (desktop) with the demo seeded (`demo@mawid.app` / `demo1234`,
booking page `/book/noor-clinic`). Keep cursor movements slow; pause ~0.5s after each
click so cuts land cleanly. Total target: ~75 seconds.

## Shot list

| # | Time | Screen / action | On-screen text |
| --- | --- | --- | --- |
| 1 | 0:00–0:08 | Landing page hero, slow scroll to features | Mawid \| موعد |
| 2 | 0:08–0:20 | `/book/noor-clinic`: pick service → staff → day → free slot | Real availability, no double-booking |
| 3 | 0:20–0:28 | Fill name/phone, submit, show success + reference code | Booked in under a minute |
| 4 | 0:28–0:42 | Open AI chat widget, ask «بكام تبييض الأسنان؟», then «عايز احجز بكرة» with phone; show booking code reply | AI receptionist, 24/7 |
| 5 | 0:42–0:55 | Login (demo) → dashboard KPIs/charts, then appointments list | Dashboard + analytics |
| 6 | 0:55–1:05 | Clients CRM: search a name, open profile with history | Client CRM |
| 7 | 1:05–1:15 | Automations: reminder rules + outbox; toggle language AR/EN + dark mode | Reminders · RTL/LTR · Dark mode |
| 8 | 1:15–1:25 | Back to landing/pricing, end card | Built on Cloudflare free tier |

## Arabic voiceover (Egyptian-friendly MSA, ~75s)

> دي «موعد» — منصة حجز ذكية وإدارة عملاء للعيادات والصالونات والمستشارين.
> كل نشاط ليه رابط حجز خاص، العميل بيختار الخدمة والموظف والوقت المتاح فعليًا،
> والنظام بيمنع الحجز المزدوج تلقائيًا. الحجز بيخلص في أقل من دقيقة وبيطلع كود تأكيد.
> ولو العميل عنده سؤال الساعة ١١ بالليل؟ المساعد الذكي بيرد على الأسعار وساعات
> العمل، وبيحجز مواعيد بنفسه على مدار الساعة، وبيحوّل المحادثة لإنسان عند الحاجة.
> من لوحة التحكم صاحب النشاط بيشوف مؤشرات الأداء والمواعيد، ويدير عملاءه وسجل
> زياراتهم، ويظبط تذكيرات واتساب التلقائية عشان يقلل الغياب.
> المنصة عربية أولًا مع دعم الإنجليزية والوضع الليلي، وبتشتغل بالكامل على
> الطبقة المجانية من كلاودفلير — يعني تكلفة تشغيل شبه صفر.

## English voiceover (~75s)

> This is Mawid — an AI booking and client CRM platform for clinics, salons, and
> consultants. Every business gets its own booking link where clients pick a
> service, a staff member, and a genuinely free slot — double-booking is prevented
> automatically. Booking takes under a minute and returns a confirmation code.
> And when a client has a question at 11pm? The AI receptionist answers prices and
> hours, books appointments by itself around the clock, and hands off to a human
> when needed. From the dashboard, owners track KPIs and appointments, manage
> clients and their visit history, and automate WhatsApp reminders to cut no-shows.
> Arabic-first with full English and dark-mode support, running entirely on
> Cloudflare's free tier — near-zero running cost.

## Production notes

- Screenshots for thumbnails/end card: `docs/screenshots/`.
- If recording against production, confirm `SEED_DEMO=true` and reset demo data
  first (Settings → reset demo) so numbers look clean.
- Suggested title: "Mawid | موعد — AI Booking + CRM SaaS (SvelteKit · Hono · Cloudflare D1)".
