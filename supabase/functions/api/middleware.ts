import type { Context, MiddlewareHandler } from 'hono';
import type { ApiEnv, AppDeps } from './deps.ts';
import { ApiFailure } from './errors.ts';

const BEARER = /^Bearer +(\S+)$/i;

/**
 * Requires a valid user access token (ADR 0003) and sets `userId`. Attach it on every route
 * except GET /health: the route-table test in app.test.ts fails for a route that forgets.
 */
export function requireUser(deps: AppDeps): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const token = BEARER.exec(c.req.header('Authorization') ?? '')?.[1];
    const userId = token ? await deps.verifyAccessToken(token) : null;
    if (!userId) throw new ApiFailure('unauthorized');
    c.set('userId', userId);
    await next();
  };
}

/** Parses the request body, which must be a JSON object. */
export async function readJsonObject(c: Context): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ApiFailure('bad_request', 'body must be JSON');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new ApiFailure('bad_request', 'body must be a JSON object');
  }
  return body as Record<string, unknown>;
}
