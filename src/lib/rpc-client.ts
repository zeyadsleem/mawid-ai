/**
 * Typed oRPC client for the browser (contract: `src/lib/shared/contract.ts`).
 *
 * Every app data call goes through `rpc.*` — TanStack Query/Mutation wrap
 * these promises for caching. Same-origin `/api/rpc` is served by the Hono
 * app mounted in SvelteKit (`src/lib/server/api/app.ts`), so cookies
 * (Better Auth session) ride along automatically.
 */
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import type { Contract } from '#lib/shared/contract.ts';

const link = new RPCLink({
	url: () =>
		typeof window === 'undefined'
			? 'http://localhost/api/rpc'
			: `${window.location.origin}/api/rpc`,
	// Bounded wait per request: a hung connection surfaces as an error the
	// UI can retry (with the same idempotency key) instead of spinning
	// forever in a pending mutation.
	fetch: (request, init) => fetch(request, { ...init, signal: AbortSignal.timeout(20_000) })
});

export const rpc: ContractRouterClient<Contract> = createORPCClient(link);
