import { describe, expect, it } from 'vitest';

import {
  isValidDisplayName,
  isValidUsername,
  normalizeDisplayName,
  normalizeUsername,
} from './username';

describe('username rules (mirror of the SQL check, which stays the authority)', () => {
  it('normalizeUsername trims and lower-cases', () => {
    expect(normalizeUsername('  Al_ICE ')).toBe('al_ice');
  });

  it('accepts 3 to 20 lowercase letters, digits and underscores', () => {
    for (const ok of ['abc', 'a_1', '___', 'a'.repeat(20), 'player_42']) {
      expect(isValidUsername(ok), ok).toBe(true);
    }
  });

  it('rejects everything else', () => {
    for (const bad of ['', 'ab', 'a'.repeat(21), 'a-b', 'ALICE', 'a b', 'émile', 'abc\n']) {
      expect(isValidUsername(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('display name rules', () => {
  it('normalizeDisplayName trims', () => {
    expect(normalizeDisplayName('  Ada L  ')).toBe('Ada L');
  });

  it('accepts 1 to 40 characters after trimming', () => {
    for (const ok of ['A', 'Ada Lovelace', 'Zoë 🎯', 'x'.repeat(40), `  ${'x'.repeat(40)}  `]) {
      expect(isValidDisplayName(ok), ok).toBe(true);
    }
  });

  it('rejects empty, too long and control characters', () => {
    for (const bad of ['', '   ', 'x'.repeat(41), 'a\nb', 'a\tb', 'a\u0000b']) {
      expect(isValidDisplayName(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});
