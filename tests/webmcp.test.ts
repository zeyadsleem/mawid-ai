import { describe, expect, it, vi } from 'vite-plus/test';
import { createWebMcpTools, registerWebMcpTools } from '../src/lib/webmcp';

const clinic = {
	business: {
		name: 'عيادات نور لطب الأسنان',
		nameEn: 'Noor Dental Clinics',
		slug: 'noor-clinic',
		description: 'demo',
		phone: '01001234567',
		whatsapp: '01001234567',
		email: 'hello@noor-clinic.example',
		city: 'القاهرة — مدينة نصر',
		address: '12 شارع مصطفى النحاس، الدور الثالث',
		timezone: 'Africa/Cairo',
		currency: 'EGP'
	},
	services: [
		{
			id: 'svc-1',
			name: 'كشف وتشخيص',
			nameEn: 'Checkup',
			description: null,
			durationMin: 30,
			price: 400
		}
	],
	staff: [{ id: 'staff-1', name: 'د. سارة النجار', title: 'استشاري' }]
};

function fakeFetch(url: string) {
	if (url.includes('/availability')) {
		return Promise.resolve({
			ok: true,
			json: async () => ({
				slots: [
					{ startMin: 600, label: '10:00', available: true, startsAt: '2026-12-22T08:00:00.000Z' },
					{ startMin: 630, label: '10:30', available: false, startsAt: '2026-12-22T08:30:00.000Z' }
				]
			})
		} as Response);
	}
	return Promise.resolve({ ok: true, json: async () => clinic } as Response);
}

function tools(navigate = vi.fn(async (_path: string) => {})) {
	const list = createWebMcpTools({ navigate, fetchFn: fakeFetch as typeof fetch });
	return { list, navigate, byName: (n: string) => list.find((t) => t.name === n)! };
}

const run = (t: WebMCP.ModelContextTool, input: Record<string, unknown> = {}) =>
	t.execute(input, { signal: new AbortController().signal }) as Promise<any>;

describe('WebMCP tools', () => {
	it('registers the expected safe tool set with readOnlyHint annotations', () => {
		const { list } = tools();
		expect(list.map((t) => t.name)).toEqual([
			'list_services',
			'get_pricing',
			'check_availability',
			'get_faq',
			'get_contact_info',
			'navigate',
			'book_demo',
			'open_demo_login'
		]);
		for (const t of list.slice(0, 5)) expect(t.annotations?.readOnlyHint).toBe(true);
		for (const t of list.slice(5)) {
			expect(t.annotations?.readOnlyHint).toBe(false);
			expect(t.annotations?.consequentialHint).toBe(false);
		}
		// No tool can submit a booking or sign in.
		expect(list.some((t) => /submit|create_booking|sign_in/.test(t.name))).toBe(false);
	});

	it('list_services and get_pricing read the public API / shared offer', async () => {
		const { byName } = tools();
		const services = await run(byName('list_services'));
		expect(services.services[0]).toMatchObject({ serviceId: 'svc-1', price: 400, currency: 'EGP' });
		const pricing = await run(byName('get_pricing'));
		expect(pricing.mawidOffer).toMatchObject({
			priceEgp: 4900,
			renewalPriceEgp: 2900,
			whatsappIncludedMonthly: 300,
			whatsappExtraEgp: 0.5,
			includesYear: true,
			monthlyPayments: false
		});
		expect(pricing.demoServicePrices[0].price).toBe(400);
	});

	it('check_availability defaults service/staff and returns only free slots', async () => {
		const { byName } = tools();
		const out = await run(byName('check_availability'), { date: '2026-12-22' });
		expect(out.availableCount).toBe(1);
		expect(out.availableSlots[0].label).toBe('10:00');
		expect(out.service.serviceId).toBe('svc-1');
		expect(await run(byName('check_availability'), { date: 'tomorrow' })).toMatchObject({
			error: 'invalid_date'
		});
		expect(
			await run(byName('check_availability'), { date: '2026-12-22', serviceId: 'nope' })
		).toMatchObject({ error: 'unknown_service' });
	});

	it('navigation tools only navigate (no booking, no sign-in)', async () => {
		const { byName, navigate } = tools();
		expect(await run(byName('book_demo'))).toMatchObject({ navigatedTo: '/book/noor-clinic' });
		expect(await run(byName('open_demo_login'))).toMatchObject({ navigatedTo: '/login' });
		expect(await run(byName('navigate'), { destination: 'pricing' })).toMatchObject({
			navigatedTo: '/#pricing'
		});
		expect(await run(byName('navigate'), { destination: 'https://evil.example' })).toMatchObject({
			error: 'unknown_destination'
		});
		expect(navigate.mock.calls.map((c) => c[0])).toEqual([
			'/book/noor-clinic',
			'/login',
			'/#pricing'
		]);
	});

	it('registerWebMcpTools is a no-op without a WebMCP surface', () => {
		// Node test env: no document.modelContext / navigator.modelContext.
		expect(registerWebMcpTools({ navigate: () => {} }, new AbortController().signal)).toBe(false);
	});
});
