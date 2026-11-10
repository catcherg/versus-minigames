import type { SupabaseClient } from '@supabase/supabase-js';
import { readServerEnv } from '../_shared/env.ts';
import { createAccessTokenVerifier, createAdminClient } from '../_shared/supabase.ts';

export interface AppDeps {
  /** Service-role client. Bypasses RLS: only ever act on the verified caller's id. */
  admin: SupabaseClient;
  /** Verified user id (JWT `sub`) for a valid, non-anonymous access token, else null. */
  verifyAccessToken(token: string): Promise<string | null>;
}

/** Hono env: `requireUser` sets `userId` for every protected route. */
export type ApiEnv = { Variables: { userId: string } };

/** Real dependencies from the Edge Function environment. Used only by index.ts. */
export function createDepsFromEnv(): AppDeps {
  const env = readServerEnv();
  return {
    admin: createAdminClient(env),
    verifyAccessToken: createAccessTokenVerifier(env),
  };
}
