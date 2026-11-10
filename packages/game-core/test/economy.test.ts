import { describe, expect, it } from 'vitest';
import { settleAmounts } from '../src/index.ts';

describe('settleAmounts (ROADMAP §8 table)', () => {
  it.each([
    [10, 20, 2, 18],
    [50, 100, 10, 90],
    [500, 1000, 100, 900],
  ])('stake %i → pot %i, fee %i, winner receives %i', (stake, pot, fee, winnerReceives) => {
    expect(settleAmounts(stake)).toEqual({ pot, fee, winnerReceives });
  });

  it('a 50-coin match nets the winner +40 and the loser −50', () => {
    const { winnerReceives } = settleAmounts(50);
    expect(winnerReceives - 50).toBe(40);
  });

  it('floors the fee', () => {
    expect(settleAmounts(15).fee).toBe(3); // pot 30 → 3
    expect(settleAmounts(2.5).fee).toBe(0); // pot 5 → floor(0.5)
  });
});
