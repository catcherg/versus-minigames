import { assert, assertEquals, assertMatch } from '@std/assert';
import {
  generateInviteCode,
  INVITE_CODE_ALPHABET,
  INVITE_CODE_LENGTH,
  isInviteCode,
} from './invite-code.ts';

const bytesOf =
  (...values: number[]) =>
  (n: number) =>
    Uint8Array.from(values.slice(0, n));

Deno.test('the alphabet is Crockford base32 in lowercase: 32 characters, no i, l, o or u', () => {
  assertEquals(INVITE_CODE_ALPHABET.length, 32);
  assertEquals(new Set(INVITE_CODE_ALPHABET).size, 32);
  for (const banned of 'ilou') assert(!INVITE_CODE_ALPHABET.includes(banned), banned);
  assertEquals(INVITE_CODE_ALPHABET, INVITE_CODE_ALPHABET.toLowerCase());
});

Deno.test('generateInviteCode returns 10 alphabet characters', () => {
  const code = generateInviteCode((n) => crypto.getRandomValues(new Uint8Array(n)));
  assertEquals(code.length, INVITE_CODE_LENGTH);
  assertMatch(code, /^[0-9a-hjkmnp-tv-z]{10}$/);
  assert(isInviteCode(code));
});

Deno.test('generateInviteCode is deterministic for fixed bytes and uses the low 5 bits', () => {
  assertEquals(generateInviteCode(bytesOf(0, 1, 2, 3, 4, 5, 6, 7, 8, 9)), '0123456789');
  // 31 → 'z', 32 wraps to index 0, 255 → index 31.
  assertEquals(generateInviteCode(bytesOf(31, 32, 255, 10, 18, 20, 22, 27, 0, 0)), 'z0zajmpv00');
});

Deno.test('generateInviteCode asks for exactly one byte per character', () => {
  let asked = 0;
  generateInviteCode((n) => {
    asked = n;
    return new Uint8Array(n);
  });
  assertEquals(asked, INVITE_CODE_LENGTH);
});

Deno.test('isInviteCode accepts only 10 lowercase alphabet characters', () => {
  assert(isInviteCode('0123456789'));
  assert(isInviteCode('abcdefghjk'));
  for (const bad of ['ABCDEFGHJK', 'abcdefghi0', 'abcdefghl0', 'abcdefgho0', 'abcdefghu0']) {
    assert(!isInviteCode(bad), bad);
  }
  assert(!isInviteCode('012345678'), '9 characters');
  assert(!isInviteCode('01234567890'), '11 characters');
  assert(!isInviteCode('01234 6789'));
  assert(!isInviteCode(''));
});
