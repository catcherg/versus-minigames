import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { ServerEnv } from './env.ts';

const SERVER_AUTH = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

/** Service-role client: bypasses RLS. Callers must scope every query to the verified user. */
export function createAdminClient(
  env: Pick<ServerEnv, 'supabaseUrl' | 'secretKey'>,
): SupabaseClient {
  return createClient(env.supabaseUrl, env.secretKey, { auth: SERVER_AUTH });
}

/**
 * Verifies a user access token with auth.getClaims(): locally via the cached JWKS for asymmetric
 * signing keys, or by asking the Auth server for symmetric (HS256) keys. Returns the user id, or
 * null for anything that is not a valid token of a signed-in, non-anonymous user.
 */
export function createAccessTokenVerifier(
  env: Pick<ServerEnv, 'supabaseUrl' | 'publishableKey'>,
): (token: string) => Promise<string | null> {
  const client = createClient(env.supabaseUrl, env.publishableKey, { auth: SERVER_AUTH });
  return async (token) => {
    const { data, error } = await client.auth.getClaims(token);
    if (error || !data) return null;
    const { sub, role, is_anonymous: isAnonymous } = data.claims;
    if (role !== 'authenticated' || isAnonymous === true || typeof sub !== 'string' || !sub) {
      return null;
    }
    return sub;
  };
}
