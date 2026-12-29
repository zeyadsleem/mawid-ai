import { offer, faqs } from './shared/site-content.ts';

/**
 * WebMCP tools for Mawid (https://webmachinelearning.github.io/webmcp).
 *
 * Exposes safe, agent-callable tools on every page so an AI agent in the
 * browser understands what this site does without scraping it:
 * reading the demo clinic's services/prices/availability from the existing
 * public API, Mawid's own plan pricing and FAQ from the shared landing
 * content, and navigation to the booking demo / login page.
 *
 * Safety: no tool submits a booking, signs anyone in, or mutates data.
 * `book_demo` only opens the booking page — the user reviews and confirms
 * there. Read tools carry `readOnlyHint: true`.
 *
 * Registration is feature-detected: `document.modelContext` first, then the
 * older `navigator.modelContext` fallback. Browsers without WebMCP simply
 * skip registration. Tools unregister when the caller's AbortSignal fires.
 */

declare global {
	interface Navigator {
		/** Older WebMCP surface; superseded by `document.modelContext`. */
		readonly modelContext?: WebMCP.ModelContext;
	}
}

/** Public demo clinic shown across the site (seeded workspace). */
export const DEMO_SLUG = 'noor-clinic';
export const BOOK_DEMO_PATH = `/book/${DEMO_SLUG}`;
export const LOGIN_PATH = '/login';

const DESTINATIONS = {
	home: '/',
	features: '/#features',
	pricing: '/#pricing',
	faq: '/#faq',
	book_demo: BOOK_DEMO_PATH,
	login: LOGIN_PATH,
	signup: '/signup'
} as const;
export type Destination = keyof typeof DESTINATIONS;

interface PublicBusiness {
	name: string;
	nameEn: string | null;
	slug: string;
	description: string | null;
	phone: string | null;
	whatsapp: string | null;
	email: string | null;
	city: string | null;
	address: string | null;
	timezone: string;
	currency: string;
}
interface PublicService {
	id: string;
	name: string;
	nameEn: string | null;
	description: string | null;
	durationMin: number;
	price: number;
}
interface PublicStaff {
	id: string;
	name: string;
	title: string | null;
}
interface PublicClinic {
	business: PublicBusiness;
	services: PublicService[];
	staff: PublicStaff[];
}

export interface WebMcpDeps {
	/** Client-side navigation (SvelteKit `goto`), injected by the layout. */
	navigate: (path: string) => Promise<void> | void;
	/** Injectable for tests; defaults to the global fetch. */
	fetchFn?: typeof fetch;
}

async function fetchClinic(fetchFn: typeof fetch): Promise<PublicClinic> {
	const res = await fetchFn(`/api/public/${DEMO_SLUG}`);
	if (!res.ok) throw new Error(`public clinic request failed (${res.status})`);
	return (await res.json()) as PublicClinic;
}

function clinicSummary(b: PublicBusiness) {
	return {
		name: b.name,
		nameEn: b.nameEn,
		slug: b.slug,
		bookingPage: BOOK_DEMO_PATH,
		currency: b.currency,
		timezone: b.timezone
	};
}

const emptyInput = { type: 'object', properties: {}, additionalProperties: false } as const;

/** Build the tool definitions (pure; registration is separate). */
export function createWebMcpTools(deps: WebMcpDeps): WebMCP.ModelContextTool[] {
	const fetchFn = deps.fetchFn ?? fetch;

	const go = async (path: string, note: string) => {
		await deps.navigate(path);
		return { navigatedTo: path, note };
	};

	return [
		{
			name: 'list_services',
			title: 'List demo clinic services',
			description:
				'List the bookable services (Arabic + English names, duration, price in EGP) and staff of the Noor Dental Clinics demo workspace on Mawid, from the live public API. Use the returned serviceId/staffId with check_availability.',
			inputSchema: emptyInput,
			annotations: { readOnlyHint: true },
			execute: async () => {
				const { business, services, staff } = await fetchClinic(fetchFn);
				return {
					clinic: clinicSummary(business),
					services: services.map((s) => ({
						serviceId: s.id,
						name: s.name,
						nameEn: s.nameEn,
						description: s.description,
						durationMin: s.durationMin,
						price: s.price,
						currency: business.currency
					})),
					staff: staff.map((m) => ({ staffId: m.id, name: m.name, title: m.title }))
				};
			}
		},
		{
			name: 'get_pricing',
			title: 'Get Mawid pricing',
			description:
				"Mawid's single offer (4,900 EGP first year including setup for one institution/branch, renewal 2,900 EGP/year, 300 WhatsApp utility messages/month included and extra messages 0.50 EGP each, no monthly payments, as shown on the landing page) plus the demo clinic's service prices from the live public API.",
			inputSchema: emptyInput,
			annotations: { readOnlyHint: true },
			execute: async () => {
				const { business, services } = await fetchClinic(fetchFn);
				return {
					mawidOffer: {
						priceEgp: offer.priceEgp,
						renewalPriceEgp: offer.renewalPriceEgp,
						whatsappIncludedMonthly: offer.whatsappIncludedMonthly,
						whatsappExtraEgp: offer.whatsappExtraEgp,
						includesYear: true,
						monthlyPayments: false,
						description: offer.en.d,
						features: offer.en.f
					},
					demoClinic: clinicSummary(business),
					demoServicePrices: services.map((s) => ({
						serviceId: s.id,
						name: s.name,
						nameEn: s.nameEn,
						durationMin: s.durationMin,
						price: s.price,
						currency: business.currency
					}))
				};
			}
		},
		{
			name: 'check_availability',
			title: 'Check appointment availability',
			description:
				'Check free appointment slots at the demo clinic on a date (YYYY-MM-DD, Africa/Cairo). Optionally pass serviceId and/or staffId from list_services; defaults to the first service and first staff member. Read-only: this never books anything.',
			inputSchema: {
				type: 'object',
				properties: {
					date: {
						type: 'string',
						pattern: '^\\d{4}-\\d{2}-\\d{2}$',
						description: 'Date, YYYY-MM-DD'
					},
					serviceId: { type: 'string', description: 'Optional, from list_services' },
					staffId: { type: 'string', description: 'Optional, from list_services' }
				},
				required: ['date'],
				additionalProperties: false
			},
			annotations: { readOnlyHint: true },
			execute: async (input) => {
				const date = typeof input.date === 'string' ? input.date : '';
				if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00Z`))) {
					return { error: 'invalid_date', message: 'Pass date as YYYY-MM-DD.' };
				}
				const { business, services, staff } = await fetchClinic(fetchFn);
				const service = input.serviceId
					? services.find((s) => s.id === input.serviceId)
					: services[0];
				if (!service) {
					return {
						error: 'unknown_service',
						availableServiceIds: services.map((s) => s.id),
						message: 'Call list_services for valid serviceId values.'
					};
				}
				const member = input.staffId ? staff.find((m) => m.id === input.staffId) : staff[0];
				if (!member) {
					return {
						error: 'unknown_staff',
						availableStaffIds: staff.map((m) => m.id),
						message: 'Call list_services for valid staffId values.'
					};
				}
				const qs = new URLSearchParams({ serviceId: service.id, staffId: member.id, date });
				const res = await fetchFn(`/api/public/${DEMO_SLUG}/availability?${qs}`);
				if (!res.ok) throw new Error(`availability request failed (${res.status})`);
				const data = (await res.json()) as {
					slots: { startMin: number; label: string; available: boolean; startsAt: string }[];
				};
				const free = data.slots.filter((s) => s.available);
				return {
					clinic: clinicSummary(business),
					date,
					timezone: business.timezone,
					service: { serviceId: service.id, name: service.name, nameEn: service.nameEn },
					staff: { staffId: member.id, name: member.name },
					availableCount: free.length,
					availableSlots: free.map((s) => ({ label: s.label, startsAt: s.startsAt })),
					note: 'Availability only — nothing was booked. Open the booking page with book_demo and let the user confirm.'
				};
			}
		},
		{
			name: 'get_faq',
			title: 'Get Mawid FAQ',
			description:
				'Frequently asked questions about Mawid, exactly as shown on the landing page (Arabic and English).',
			inputSchema: emptyInput,
			annotations: { readOnlyHint: true },
			execute: async () => ({
				faqs: faqs.map((f) => ({
					question: f.en.q,
					answer: f.en.a,
					questionAr: f.ar.q,
					answerAr: f.ar.a
				}))
			})
		},
		{
			name: 'get_contact_info',
			title: 'Get contact info',
			description:
				'Public contact details of the demo clinic (phone, WhatsApp, email, address) from the live public API, plus Mawid login/signup paths. Mawid itself publishes no contact email on the site.',
			inputSchema: emptyInput,
			annotations: { readOnlyHint: true },
			execute: async () => {
				const { business } = await fetchClinic(fetchFn);
				return {
					demoClinic: {
						...clinicSummary(business),
						description: business.description,
						phone: business.phone,
						whatsapp: business.whatsapp,
						email: business.email,
						city: business.city,
						address: business.address
					},
					mawid: { login: LOGIN_PATH, signup: '/signup', pricing: '/#pricing', faq: '/#faq' }
				};
			}
		},
		{
			name: 'navigate',
			title: 'Navigate Mawid',
			description:
				'Navigate the current tab to a Mawid page: home, features, pricing, faq, book_demo (demo clinic booking page), login, or signup. Navigation only — submits nothing.',
			inputSchema: {
				type: 'object',
				properties: {
					destination: { type: 'string', enum: Object.keys(DESTINATIONS) }
				},
				required: ['destination'],
				additionalProperties: false
			},
			annotations: { readOnlyHint: false, consequentialHint: false },
			execute: async (input) => {
				const destination = input.destination as Destination;
				const path = DESTINATIONS[destination];
				if (!path) {
					return { error: 'unknown_destination', destinations: Object.keys(DESTINATIONS) };
				}
				return go(path, `Opened ${destination}.`);
			}
		},
		{
			name: 'book_demo',
			title: 'Open demo booking page',
			description:
				'Open the Noor Dental Clinics demo booking page (/book/noor-clinic) so the user can pick a service, time, and confirm themselves. This tool never submits a booking.',
			inputSchema: emptyInput,
			annotations: { readOnlyHint: false, consequentialHint: false },
			execute: async () =>
				go(
					BOOK_DEMO_PATH,
					'Booking page opened. No booking was submitted — the user chooses and confirms on the page.'
				)
		},
		{
			name: 'open_demo_login',
			title: 'Open login page',
			description:
				'Open the Mawid login page (/login), where the user can sign in or tap the one-click demo dashboard entry. This tool does not sign anyone in.',
			inputSchema: emptyInput,
			annotations: { readOnlyHint: false, consequentialHint: false },
			execute: async () =>
				go(LOGIN_PATH, 'Login page opened. Nobody was signed in — the user chooses how to enter.')
		}
	];
}

/**
 * Register all tools with the browser's model context, if present.
 * Returns true when a WebMCP surface was found. Never throws: a browser
 * that blocks registration (e.g. permissions policy) must not break the page.
 */
export function registerWebMcpTools(deps: WebMcpDeps, signal: AbortSignal): boolean {
	if (typeof document === 'undefined') return false;
	const modelContext = document.modelContext ?? navigator.modelContext;
	if (!modelContext || typeof modelContext.registerTool !== 'function') return false;
	for (const tool of createWebMcpTools(deps)) {
		try {
			// registerTool may reject asynchronously (duplicate name, policy);
			// one failing tool must not take down the rest or the page.
			Promise.resolve(modelContext.registerTool(tool, { signal })).catch(() => {});
		} catch {
			/* feature-detected surface refused a tool; keep the page working */
		}
	}
	return true;
}
