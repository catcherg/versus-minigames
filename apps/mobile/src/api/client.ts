import { clientEnv } from '@/lib/env';
import { supabase } from '@/lib/supabase';

import { ApiError, toApiError } from './api-error';

/** Routes of the `api` Edge Function, relative to EXPO_PUBLIC_API_URL. Later PRs add theirs. */
export type ApiPath =
  | '/profile/claim'
  | '/friends/request'
  | '/friends/respond'
  | '/friends/remove'
  | '/invites'
  | '/invites/accept'
  // DEMO SLICE (demo/mvp)
  | '/challenges'
  | `/challenges/${string}/respond`
  | `/matches/${string}/start`
  | `/matches/${string}/action`;

const API_TIMEOUT_MS = 10_000;

/**
 * POSTs JSON to the `api` Edge Function as the signed-in user. Every write in the app goes
 * through here. Throws ApiError for a non-2xx response, a timeout or a network failure.
 */
export async function apiPost<TRes>(path: ApiPath, body: unknown): Promise<TRes> {
  // getSession() returns the stored session and refreshes it first if it has expired.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'unauthorized', 'You are signed out. Please sign in again.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${clientEnv.apiUrl}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw ApiError.network();
  } finally {
    clearTimeout(timer);
  }

  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    // Not JSON (for example a gateway error page): handled below.
  }
  if (!res.ok) throw toApiError(res.status, parsed);
  return parsed as TRes;
}
