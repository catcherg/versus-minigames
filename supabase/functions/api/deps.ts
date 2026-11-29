import type { SupabaseClient } from '@supabase/supabase-js';
import { readServerEnv } from '../_shared/env.ts';
import { GAMES, type GameRegistry, TIMERS } from '../_shared/game-core.ts';
import {
  createExpoPushSender,
  createSupabaseTokenStore,
  type PushSender,
} from '../_shared/push.ts';
import { createAccessTokenVerifier, createAdminClient } from '../_shared/supabase.ts';

export interface AppDeps {
  /** Service-role client. Bypasses RLS: only ever act on the verified caller's id. */
  admin: SupabaseClient;
  /** Verified user id (JWT `sub`) for a valid, non-anonymous access token, else null. */
  verifyAccessToken(token: string): Promise<string | null>;
  /** e.g. https://<invite host>. Null means invite links use the versus:// scheme. */
  inviteBaseUrl: string | null;
  /** Cryptographically secure random bytes. Injected so tests can fix invite codes. */
  randomBytes(length: number): Uint8Array;
  /** The current time. Injected so tests can fix invite expiry. */
  now(): Date;
  /** Best-effort push. Never throws. */
  push: PushSender;
  /** The games this server can run. Injected so tests can shorten a round or switch rating off. */
  games: GameRegistry;
  /** Countdown between /start and the round (TIMERS.LIVE_COUNTDOWN_MS). Tests use 0 or 150. */
  roundLeadMs: number;
  /** The secret pg_cron sends to /internal/sweep. Null: the route refuses every caller. */
  sweepSecret: string | null;
}

/** Hono env: `requireUser` sets `userId` for every protected route. */
export type ApiEnv = { Variables: { userId: string } };

/** Real dependencies from the Edge Function environment. Used only by index.ts. */
export function createDepsFromEnv(): AppDeps {
  const env = readServerEnv();
  const admin = createAdminClient(env);
  return {
    admin,
    verifyAccessToken: createAccessTokenVerifier(env),
    inviteBaseUrl: env.inviteBaseUrl,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    now: () => new Date(),
    push: createExpoPushSender({
      tokens: createSupabaseTokenStore(admin),
      accessToken: env.expoAccessToken,
    }),
    games: GAMES,
    roundLeadMs: TIMERS.LIVE_COUNTDOWN_MS,
    sweepSecret: env.sweepSecret,
  };
}
