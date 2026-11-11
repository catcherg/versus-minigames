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
  | '/wallet/refill'
  | '/challenges'
  | `/challenges/${string}/respond`
  | `/challenges/${string}/cancel`
  | `/matches/${string}/start`
  | `/matches/${string}/action`
  | `/matches/${string}/forfeit`;

/** Routes read with GET. */
export type ApiGetPath = `/matches/${string}`;

const API_TIMEOUT_MS = 10_000;

/**
 * POSTs JSON to the `api` Edge Function as the signed-in user. Every write in the app goes
 * through here. Throws ApiError for a non-2xx response, a timeout or a network failure.
 */
export function apiPost<TRes>(path: ApiPath, body: unknown): Promise<TRes> {
  return apiRequest<TRes>('POST', path, body);
}

/** GETs from the `api` Edge Function as the signed-in user. Same errors as apiPost. */
export function apiGet<TRes>(path: ApiGetPath): Promise<TRes> {
  return apiRequest<TRes>('GET', path, undefined);
}

async function apiRequest<TRes>(
  method: 'GET' | 'POST',
  path: string,
  body: unknown,
): Promise<TRes> {
  // getSession() returns the stored session and refreshes it first if it has expired.
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'unauthorized', 'You are signed out. Please sign in again.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${clientEnv.apiUrl}${path}`, {
      method,
      headers:
        method === 'POST'
          ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
          : { Authorization: `Bearer ${token}` },
      ...(method === 'POST' ? { body: JSON.stringify(body) } : {}),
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
