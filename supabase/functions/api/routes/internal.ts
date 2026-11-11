import { Hono, type MiddlewareHandler } from 'hono';
import type { SweepResponse } from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure } from '../errors.ts';
import { rpc, trySettle } from '../lib/match-engine.ts';

const BEARER = /^Bearer +(\S+)$/i;
/** Matches handled per call. The job runs every minute, so a backlog drains over a few runs. */
const BATCH = 200;

/** Compares without stopping at the first different character. */
export function sameSecret(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  if (b.length === 0) return false;
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i % b.length] ?? 0);
  return diff === 0;
}

/**
 * Only pg_cron calls this route, with a secret of its own (ADR 0004). A user token is not
 * accepted, and with no secret configured nothing is.
 */
function requireSweepSecret(deps: AppDeps): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const token = BEARER.exec(c.req.header('Authorization') ?? '')?.[1];
    if (!deps.sweepSecret || !token || !sameSecret(token, deps.sweepSecret)) {
      throw new ApiFailure('unauthorized');
    }
    await next();
  };
}

export function internalRoutes(deps: AppDeps) {
  // Everything time decides on its own (ROADMAP §8 timers): sweep_due() expires, finishes and
  // forfeits by the database clock, then each match that can now close is settled or voided
  // with the same rules as an inline settle.
  return new Hono<ApiEnv>().post('/sweep', requireSweepSecret(deps), async (c) => {
    const due = (await rpc(deps, 'sweep_due', { p_limit: BATCH })) as {
      expired?: unknown;
      settle?: unknown;
    } | null;
    const expired = Array.isArray(due?.expired) ? due.expired.length : 0;
    const ids = Array.isArray(due?.settle)
      ? due.settle.filter((id): id is string => typeof id === 'string')
      : [];
    const result: SweepResponse = { expired, settled: 0, voided: 0, failed: 0 };
    for (const id of ids) {
      try {
        const status = await trySettle(deps, id);
        if (status === 'settled') result.settled += 1;
        else if (status === 'void') result.voided += 1;
      } catch {
        // One broken match must not block the others. Ids only: no state in the logs.
        console.error('sweep: could not settle', id);
        result.failed += 1;
      }
    }
    return c.json<SweepResponse>(result);
  });
}
