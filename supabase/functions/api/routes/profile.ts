import { Hono } from 'hono';
import type { ClaimProfileResponse, PublicProfile } from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { readJsonObject, requireUser } from '../middleware.ts';

// Loose caps that only reject nonsense early. The real rules live in claim_profile().
const MAX_USERNAME_INPUT = 64;
const MAX_DISPLAY_NAME_INPUT = 100;

/** Maps a `profiles` row to the public shape. Anything unexpected is an internal error. */
export function toPublicProfile(row: unknown): PublicProfile {
  const r = (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>;
  const { id, username, display_name: displayName, avatar_url: avatarUrl } = r;
  if (typeof id !== 'string' || typeof username !== 'string' || typeof displayName !== 'string') {
    throw new ApiFailure('internal', 'internal error');
  }
  return { id, username, displayName, avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : null };
}

export function profileRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>().post('/claim', requireUser(deps), async (c) => {
    const body = await readJsonObject(c);
    const { username, displayName } = body;
    if (typeof username !== 'string' || username.length > MAX_USERNAME_INPUT) {
      throw new ApiFailure('bad_request', 'username must be a string');
    }
    if (
      displayName !== undefined &&
      (typeof displayName !== 'string' || displayName.length > MAX_DISPLAY_NAME_INPUT)
    ) {
      throw new ApiFailure('bad_request', 'displayName must be a string');
    }

    // The caller's id comes from the verified token, never from the body.
    const { data, error } = await deps.admin.rpc('claim_profile', {
      p_user_id: c.get('userId'),
      p_username: username,
      p_display_name: displayName ?? null,
    });
    if (error) throw failureFromDb(error);
    // DEMO SLICE: the wallet and its 1,000-coin starter grant. Idempotent, so a retried claim
    // heals a profile whose grant failed. Phase 2 (task 2.2) should do both in one transaction.
    const wallet = await deps.admin.rpc('open_user_account', { p_user_id: c.get('userId') });
    if (wallet.error) throw failureFromDb(wallet.error);
    return c.json<ClaimProfileResponse>({ profile: toPublicProfile(data) });
  });
}
