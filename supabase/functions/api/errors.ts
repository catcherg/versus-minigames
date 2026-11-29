import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody, ApiErrorCode } from './contract.ts';

export const ERROR_STATUS = {
  bad_request: 400,
  unauthorized: 401,
  profile_required: 403,
  not_recipient: 403,
  not_friends: 403,
  not_challenger: 403,
  not_found: 404,
  user_not_found: 404,
  request_not_found: 404,
  invite_not_found: 404,
  match_not_found: 404,
  username_taken: 409,
  profile_exists: 409,
  already_friends: 409,
  invite_used: 409,
  refill_not_needed: 409,
  refill_cooldown: 409,
  rules_version_mismatch: 409,
  game_not_available: 409,
  insufficient_funds: 409,
  guardrail_confirmation_required: 409,
  match_not_pending: 409,
  match_not_active: 409,
  play_window_closed: 409,
  not_playing: 409,
  round_not_started: 409,
  round_over: 409,
  seq_conflict: 409,
  invite_expired: 410,
  challenge_expired: 410,
  payload_too_large: 413,
  invalid_username: 422,
  invalid_display_name: 422,
  self_request: 422,
  own_invite: 422,
  invalid_stake: 422,
  stake_over_limit: 422,
  invalid_action: 422,
  internal: 500,
} as const satisfies Record<ApiErrorCode, ContentfulStatusCode>;

const KNOWN = new Set<string>(Object.keys(ERROR_STATUS));

export class ApiFailure extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string = code.replaceAll('_', ' '),
  ) {
    super(message);
  }
}

/**
 * Maps a PostgREST/Postgres error from an rpc() call. Our SQL functions raise P0001 with an API
 * error code as the message; anything else is `internal` and never leaks database details.
 */
export function failureFromDb(error: { code?: string; message?: string }): ApiFailure {
  if (error.code === 'P0001' && error.message && KNOWN.has(error.message)) {
    return new ApiFailure(error.message as ApiErrorCode);
  }
  return new ApiFailure('internal', 'internal error');
}

export function errorResponse(c: Context, failure: ApiFailure): Response {
  const body: ApiErrorBody = { error: { code: failure.code, message: failure.message } };
  return c.json(body, ERROR_STATUS[failure.code]);
}
