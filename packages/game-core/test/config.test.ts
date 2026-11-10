import { describe, expect, it } from 'vitest';
import { ECONOMY, RULES_VERSION } from '../src/index.ts';

describe('config', () => {
  it('matches the economy table in ROADMAP §8', () => {
    expect(ECONOMY).toEqual({
      STARTER_GRANT: 1000,
      REFILL_AMOUNT: 500,
      REFILL_THRESHOLD: 50,
      REFILL_COOLDOWN_H: 24,
      FEE_BPS: 1000,
      STAKE_STEP: 5,
    });
  });

  it('has a positive integer rules version', () => {
    expect(Number.isInteger(RULES_VERSION) && RULES_VERSION >= 1).toBe(true);
  });
});
