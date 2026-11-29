import { Hono } from 'hono';
import type { ClaimProfileResponse, PublicProfile } from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { readJsonObject, requireUser } from '../middleware.ts';
import { RULES_VERSION } from '../../_shared/game-core.ts';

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
    const { username, displayName, rulesVersion } = body;
    if (typeof username !== 'string' || username.length > MAX_USERNAME_INPUT) {
      throw new ApiFailure('bad_request', 'username must be a string');
    }
    if (
      displayName !== undefined &&
      (typeof displayName !== 'string' || displayName.length > MAX_DISPLAY_NAME_INPUT)
    ) {
      throw new ApiFailure('bad_request', 'displayName must be a string');
    }

    if (typeof rulesVersion !== 'number' || !Number.isInteger(rulesVersion)) {
      throw new ApiFailure('bad_request', 'rulesVersion must be an integer');
    }
    if (rulesVersion !== RULES_VERSION) throw new ApiFailure('rules_version_mismatch');

    // The caller's id comes from the verified token, never from the body. One call creates the
    // profile, opens the wallet, posts the starter grant and records the accepted rules version.
    const { data, error } = await deps.admin.rpc('claim_profile', {
      p_user_id: c.get('userId'),
      p_username: username,
      p_display_name: displayName ?? null,
      p_rules_version: rulesVersion,
    });
    if (error) throw failureFromDb(error);
    return c.json<ClaimProfileResponse>({ profile: toPublicProfile(data) });
  });
}
