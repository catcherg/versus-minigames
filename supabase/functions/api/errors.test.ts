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
    not_found: 404,
    user_not_found: 404,
    request_not_found: 404,
    invite_not_found: 404,
    username_taken: 409,
    profile_exists: 409,
    already_friends: 409,
    invite_used: 409,
    refill_not_needed: 409,
    refill_cooldown: 409,
    rules_version_mismatch: 409,
    invite_expired: 410,
    payload_too_large: 413,
    invalid_username: 422,
    invalid_display_name: 422,
    self_request: 422,
    own_invite: 422,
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
  assertEquals(failureFromDb({ code: 'P0001', message: 'insufficient_funds' }).code, 'internal');
  assertEquals(failureFromDb({ code: 'P0001', message: 'ledger_unbalanced' }).code, 'internal');
});
