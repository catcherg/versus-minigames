import { describe, expect, it } from 'vitest';
import { GAME_CORE_VERSION } from '../src/index.ts';
import pkg from '../package.json' with { type: 'json' };

describe('GAME_CORE_VERSION', () => {
  it('matches package.json version', () => {
    expect(GAME_CORE_VERSION).toBe(pkg.version);
  });

  it('is semver', () => {
    expect(GAME_CORE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
