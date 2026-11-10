// Mirrors the checks in claim_profile() (migration 0001) so the form can give feedback while
// typing. The SQL function stays the authority.

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
export const USERNAME_MAX_LENGTH = 20;
export const DISPLAY_NAME_MAX_LENGTH = 40;

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

/** True for an already-normalized username. `ALICE` is false until it is normalized. */
export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

export function normalizeDisplayName(input: string): string {
  return input.trim();
}

/** 1 to 40 characters after trimming, with no control characters. */
export function isValidDisplayName(input: string): boolean {
  const name = normalizeDisplayName(input);
  // Count code points, like Postgres char_length(), so an emoji counts once.
  const length = [...name].length;
  return length >= 1 && length <= DISPLAY_NAME_MAX_LENGTH && !/\p{Cc}/u.test(name);
}
