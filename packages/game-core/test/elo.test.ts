import { describe, expect, it } from 'vitest';
import { expectedScore, kFactor, rateMatch } from '../src/index.ts';

const fresh = { rating: 1200, ratedGames: 0 };

describe('expectedScore', () => {
  it('is 0.5 for equal ratings', () => expect(expectedScore(1200, 1200)).toBe(0.5));
  it('gives the underdog about 15% at a 300 gap', () =>
    expect(expectedScore(1200, 1500)).toBeCloseTo(0.151, 3));
  it('gives the underdog about 5% at a 500 gap', () =>
    expect(expectedScore(1200, 1700)).toBeCloseTo(0.053, 3));
  it('gives about 76% at a 200 gap (the Darts Bot calibration target)', () =>
    expect(expectedScore(1400, 1200)).toBeCloseTo(0.76, 2));
  it('sums to 1 for the two players', () =>
    expect(expectedScore(1310, 1275) + expectedScore(1275, 1310)).toBeCloseTo(1, 12));
});

describe('kFactor', () => {
  it('is 40 for the first 15 rated games, then 20', () => {
    expect([0, 14, 15, 99].map(kFactor)).toEqual([40, 40, 20, 20]);
  });
});

describe('rateMatch', () => {
  it('1200 vs 1200, a wins, K = 40 → 1220 / 1180', () => {
    expect(rateMatch(fresh, fresh, 'a')).toEqual({
      a: { before: 1200, after: 1220 },
      b: { before: 1200, after: 1180 },
    });
  });
  it('a draw between equals changes nothing', () => {
    expect(rateMatch(fresh, fresh, 'draw')).toEqual({
      a: { before: 1200, after: 1200 },
      b: { before: 1200, after: 1200 },
    });
  });
  it('a draw moves the lower-rated player up', () => {
    const r = rateMatch({ rating: 1000, ratedGames: 20 }, { rating: 1400, ratedGames: 20 }, 'draw');
    expect(r.a.after).toBeGreaterThan(1000);
    expect(r.b.after).toBeLessThan(1400);
  });
  it('each player uses their own K', () => {
    const r = rateMatch({ rating: 1200, ratedGames: 15 }, fresh, 'a');
    expect(r).toEqual({ a: { before: 1200, after: 1210 }, b: { before: 1200, after: 1180 } });
  });
  it('an upset moves more than an expected win', () => {
    const low = { rating: 1000, ratedGames: 30 };
    const high = { rating: 1400, ratedGames: 30 };
    const upset = rateMatch(low, high, 'a').a.after - 1000;
    const expected = rateMatch(high, low, 'a').a.after - 1400;
    expect(upset).toBeGreaterThan(expected);
  });
});
