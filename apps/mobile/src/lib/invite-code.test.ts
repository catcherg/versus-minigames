import { describe, expect, it } from 'vitest';

import { normalizeInviteCode } from './invite-code';

describe('normalizeInviteCode', () => {
  it('accepts a 10-character code and trims and lower-cases it', () => {
    expect(normalizeInviteCode('0123456789')).toBe('0123456789');
    expect(normalizeInviteCode('  ABCDEFGHJK ')).toBe('abcdefghjk');
  });

  it('returns null for anything that is not an invite code', () => {
    for (const bad of [
      '',
      'short',
      '01234567890',
      'abcdefghi0',
      'abcdefghl0',
      'abc def ghj',
      '../../etc',
    ]) {
      expect(normalizeInviteCode(bad), bad).toBeNull();
    }
  });

  it('returns null for a missing or repeated route parameter', () => {
    expect(normalizeInviteCode(undefined)).toBeNull();
    expect(normalizeInviteCode(['0123456789', 'abcdefghjk'])).toBeNull();
  });
});
