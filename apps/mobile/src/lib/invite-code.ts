// Pure module. Mirrors isInviteCode() in supabase/functions/api/lib/invite-code.ts: 10 characters
// of lowercase Crockford base32 (no i, l, o or u). The server stays the authority.
const INVITE_CODE_PATTERN = /^[0-9a-hjkmnp-tv-z]{10}$/;

/**
 * Cleans up a code from a link or route parameter. Returns null when it cannot be an invite
 * code, so a broken or tampered link never reaches the API or storage.
 */
export function normalizeInviteCode(input: string | string[] | undefined): string | null {
  if (typeof input !== 'string') return null;
  const code = input.trim().toLowerCase();
  return INVITE_CODE_PATTERN.test(code) ? code : null;
}
