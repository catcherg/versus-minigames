import { Hono } from 'hono';
import type { WalletRefillResponse } from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { requireUser } from '../middleware.ts';

export function walletRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>().post('/refill', requireUser(deps), async (c) => {
    // No body is read: the caller comes from the verified token and claim_refill() decides the
    // amount, the threshold and the cooldown.
    const { data, error } = await deps.admin.rpc('claim_refill', {
      p_user_id: c.get('userId'),
    });
    if (error) throw failureFromDb(error);
    const row = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
    const { balance, next_refill_at: nextRefillAt } = row;
    if (typeof balance !== 'number' || typeof nextRefillAt !== 'string') {
      throw new ApiFailure('internal', 'internal error');
    }
    return c.json<WalletRefillResponse>({ balance, nextRefillAt });
  });
}
