/** Crockford base32 in lowercase: no i, l, o or u, so codes survive being read aloud or retyped. */
export const INVITE_CODE_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz';
/** 10 characters of 5 bits each: 50 bits, which is not guessable. */
export const INVITE_CODE_LENGTH = 10;
export const INVITE_TTL_DAYS = 7;

const INVITE_CODE_PATTERN = /^[0-9a-hjkmnp-tv-z]{10}$/;

/**
 * Builds a code from random bytes. Taking the low 5 bits of each byte is unbiased, because 256
 * is a multiple of 32. Pass crypto.getRandomValues in production; tests pass fixed bytes.
 */
export function generateInviteCode(randomBytes: (length: number) => Uint8Array): string {
  const bytes = randomBytes(INVITE_CODE_LENGTH);
  if (bytes.length !== INVITE_CODE_LENGTH) throw new Error('randomBytes returned the wrong length');
  let code = '';
  for (const byte of bytes) code += INVITE_CODE_ALPHABET[byte & 31];
  return code;
}

export function isInviteCode(value: string): boolean {
  return INVITE_CODE_PATTERN.test(value);
}
