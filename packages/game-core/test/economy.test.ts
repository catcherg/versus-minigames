import { describe, expect, it } from 'vitest';
import {
  breakEvenWinProbability,
  expectedValue,
  isValidStake,
  settleAmounts,
} from '../src/index.ts';

describe('settleAmounts (ROADMAP §8 table)', () => {
  it.each([
    [10, 20, 2, 18],
    [50, 100, 10, 90],
    [500, 1000, 100, 900],
    [15, 30, 3, 27],
  ])('stake %i', (stake, pot, fee, winnerReceives) => {
    expect(settleAmounts(stake)).toEqual({ pot, fee, winnerReceives });
  });
  it('never creates or destroys a coin', () => {
    for (let stake = 10; stake <= 500; stake += 5) {
      const { pot, fee, winnerReceives } = settleAmounts(stake);
      expect(fee + winnerReceives).toBe(pot);
    }
  });
});

describe('expectedValue (ROADMAP §8, §10.4-A)', () => {
  it('an even match loses 5 coins per 50 staked', () => expect(expectedValue(50, 0.5)).toBe(-5));
  it('is zero at break-even', () => expect(expectedValue(50, 1 / 1.8)).toBeCloseTo(0, 9));
  it('heavy underdog', () => expect(expectedValue(50, 0.15)).toBeCloseTo(-36.5, 9));
  it('clear favorite', () => expect(expectedValue(50, 0.65)).toBeCloseTo(8.5, 9));
  it('equals stake × (1.8p − 1) for multiples of 5', () => {
    for (const stake of [10, 55, 500]) {
      for (const p of [0, 0.3, 0.5, 0.9, 1]) {
        expect(expectedValue(stake, p)).toBeCloseTo(stake * (1.8 * p - 1), 9);
      }
    }
  });
  it('rises with p', () => {
    let last = -Infinity;
    for (let p = 0; p <= 1; p += 0.05) {
      const ev = expectedValue(100, p);
      expect(ev).toBeGreaterThan(last);
      last = ev;
    }
  });
});

describe('breakEvenWinProbability', () => {
  it('is 1 / 1.8', () => expect(breakEvenWinProbability(50)).toBeCloseTo(0.5556, 4));
  it('is an Elo edge of about 38.8 points', () => {
    const p = breakEvenWinProbability(50);
    expect(400 * Math.log10(p / (1 - p))).toBeCloseTo(38.8, 1);
  });
});

describe('isValidStake', () => {
  it.each([
    [10, true],
    [500, true],
    [55, true],
    [5, false],
    [505, false],
    [12, false],
    [10.5, false],
    [-10, false],
    [Number.NaN, false],
  ])('%s → %s', (stake, ok) => expect(isValidStake(stake as number, 10, 500)).toBe(ok));
});
