import { Hono } from 'hono';
import type { AcceptInviteResponse, CreateInviteResponse } from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { generateInviteCode, INVITE_TTL_DAYS, isInviteCode } from '../lib/invite-code.ts';
import { readJsonObject, requireUser } from '../middleware.ts';
import { toPublicProfile } from './profile.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Postgres unique_violation: the generated code already exists. */
const UNIQUE_VIOLATION = '23505';
// A loose cap that only rejects nonsense early.
const MAX_CODE_INPUT = 64;

// Phase 1 invites only create a friendship. Task 3.5 attaches a game and stake.
export function invitesRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>()
    .post('/', requireUser(deps), async (c) => {
      await readJsonObject(c);
      const expiresAt = new Date(deps.now().getTime() + INVITE_TTL_DAYS * DAY_MS);

      // 50-bit codes practically never collide. If one does, try once more with a new code.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const code = generateInviteCode(deps.randomBytes);
        const { error } = await deps.admin.rpc('create_invite', {
          p_inviter: c.get('userId'),
          p_code: code,
          p_expires_at: expiresAt.toISOString(),
        });
        if (error?.code === UNIQUE_VIOLATION) continue;
        if (error) throw failureFromDb(error);
        const url = deps.inviteBaseUrl ? `${deps.inviteBaseUrl}/i/${code}` : `versus://i/${code}`;
        return c.json<CreateInviteResponse>({ code, url, expiresAt: expiresAt.toISOString() });
      }
      throw new ApiFailure('internal', 'internal error');
    })
    .post('/accept', requireUser(deps), async (c) => {
      const { code: input } = await readJsonObject(c);
      if (typeof input !== 'string' || input.length > MAX_CODE_INPUT) {
        throw new ApiFailure('bad_request', 'code must be a string');
      }
      const code = input.trim().toLowerCase();
      // A malformed code gets the same answer as an unknown one: no hint about the format.
      if (!isInviteCode(code)) throw new ApiFailure('invite_not_found');

      const accepted = await deps.admin.rpc('accept_invite', {
        p_user: c.get('userId'),
        p_code: code,
      });
      if (accepted.error) throw failureFromDb(accepted.error);
      const inviterId: unknown = (accepted.data as Record<string, unknown> | null)?.inviter_id;
      if (typeof inviterId !== 'string') throw new ApiFailure('internal', 'internal error');

      // A read after the write: who the caller is now friends with.
      const inviter = await deps.admin
        .from('profiles')
        .select('id, username, display_name, avatar_url')
        .eq('id', inviterId)
        .single();
      if (inviter.error) throw new ApiFailure('internal', 'internal error');
      return c.json<AcceptInviteResponse>({
        inviter: toPublicProfile(inviter.data),
        status: 'accepted',
      });
    });
}
