import { describe, expect, it } from 'vitest';

import { isEmail, isOtpCode, normalizeEmail } from './email-otp';

describe('email and code helpers', () => {
  it('normalizeEmail trims and lower-cases', () => {
    expect(normalizeEmail(' A@B.co ')).toBe('a@b.co');
  });

  it('isEmail accepts plain addresses and rejects incomplete ones', () => {
    expect(isEmail('a@b.co')).toBe(true);
    expect(isEmail('first.last+tag@sub.example.org')).toBe(true);
    for (const bad of ['', 'a@b', 'a b@c.co', '@b.co', 'a@.co', 'a@b.', 'a@@b.co']) {
      expect(isEmail(bad), bad).toBe(false);
    }
  });

  it('isOtpCode accepts exactly six digits', () => {
    expect(isOtpCode('123456')).toBe(true);
    for (const bad of ['12345', '1234567', '12a456', ' 123456', '']) {
      expect(isOtpCode(bad), bad).toBe(false);
    }
  });
});
