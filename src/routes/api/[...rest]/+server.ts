import type { RequestHandler } from './$types';
import { createApi } from '#lib/server/api/app.ts';

const handler: RequestHandler = ({ request, platform }) => createApi(platform).fetch(request);

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const PUT = handler;
export const DELETE = handler;
