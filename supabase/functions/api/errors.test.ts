import { assert, assertEquals } from '@std/assert';
import { ApiFailure, ERROR_STATUS, failureFromDb } from './errors.ts';

Deno.test('failureFromDb maps a known P0001 message to its API code', () => {
  const failure = failureFromDb({ code: 'P0001', message: 'username_taken' });
  assertEquals(failure.code, 'username_taken');
  assertEquals(ERROR_STATUS[failure.code], 409);
});

Deno.test('failureFromDb maps an unknown P0001 message to internal', () => {
  assertEquals(failureFromDb({ code: 'P0001', message: 'something_else' }).code, 'internal');
});

Deno.test('failureFromDb never lets a database code pose as an API code', () => {
  // Only P0001 (raise exception) carries API codes; any other SQLSTATE is internal.
  assertEquals(failureFromDb({ code: '23505', message: 'username_taken' }).code, 'internal');
});

Deno.test('failureFromDb hides database text', () => {
  const text =
    'insert or update on table "profiles" violates foreign key constraint "profiles_id_fkey"';
  const failure = failureFromDb({ code: '23503', message: text });
  assertEquals(failure.code, 'internal');
  assert(!failure.message.includes('profiles'));
  assertEquals(failure.message, 'internal error');
});

Deno.test('ApiFailure defaults its message to the code in words', () => {
  assertEquals(new ApiFailure('invalid_username').message, 'invalid username');
});

Deno.test('ERROR_STATUS has exactly the statuses listed in contract.ts', () => {
  assertEquals(ERROR_STATUS, {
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
  });
});

Deno.test('failureFromDb maps the refill codes', () => {
  assertEquals(
    failureFromDb({ code: 'P0001', message: 'refill_cooldown' }).code,
    'refill_cooldown',
  );
  assertEquals(
    failureFromDb({ code: 'P0001', message: 'refill_not_needed' }).code,
    'refill_not_needed',
  );
});

Deno.test('failureFromDb hides ledger-internal codes', () => {
  assertEquals(failureFromDb({ code: 'P0001', message: 'ledger_unbalanced' }).code, 'internal');
  assertEquals(failureFromDb({ code: 'P0001', message: 'ledger_bad_entry' }).code, 'internal');
});

Deno.test('failureFromDb maps the match codes', () => {
  for (const code of ['seq_conflict', 'insufficient_funds', 'match_not_found', 'round_over']) {
    assertEquals(failureFromDb({ code: 'P0001', message: code }).code, code);
  }
});

Deno.test('failureFromDb hides the match functions own refusals', () => {
  // A plain plpgsql `raise exception` is P0001 too: only a known message is an API code.
  for (const message of [
    'rating_stale',
    'match_actions_append_only',
    'settle_match: the scores and statuses do not allow this winner',
    'respond_challenge: accepting needs a seed and a config',
  ]) {
    const failure = failureFromDb({ code: 'P0001', message });
    assertEquals(failure.code, 'internal');
    assertEquals(failure.message, 'internal error');
  }
});
