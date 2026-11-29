import { describe, expect, it } from 'vitest';
import { gapLabel, stakeGuardrail } from '../src/index.ts';

const seasoned = (rating: number) => ({ rating, ratedGames: 30 });
const range = { minStake: 10, maxStake: 500 };
const at = (gap: number) =>
  stakeGuardrail({ a: seasoned(1200), b: seasoned(1200 + gap), ...range });

describe('gapLabel', () => {
  it.each([
    [0, 'even'],
    [99, 'even'],
    [100, 'tough'],
    [299, 'tough'],
    [300, 'long_shot'],
    [900, 'long_shot'],
  ] as const)('%i → %s', (gap, label) => expect(gapLabel(gap)).toBe(label));
});

describe('stakeGuardrail', () => {
  it('299: no warning, full range', () =>
    expect(at(299)).toMatchObject({ gap: 299, needsConfirmation: false, maxStake: 500 }));
  it('300: warning, full range', () =>
    expect(at(300)).toMatchObject({ gap: 300, needsConfirmation: true, maxStake: 500 }));
  it('499: warning, full range', () =>
    expect(at(499)).toMatchObject({ needsConfirmation: true, maxStake: 500 }));
  it('500: warning, stake capped at the minimum', () =>
    expect(at(500)).toMatchObject({ needsConfirmation: true, maxStake: 10 }));
  it('does not depend on which player is stronger', () => {
    const flipped = stakeGuardrail({ a: seasoned(1700), b: seasoned(1200), ...range });
    expect(flipped).toEqual(at(500));
  });
  it('reports the underdog win probability', () =>
    expect(at(300).underdogWinProbability).toBeCloseTo(0.151, 3));
  it('caps at 100 when either player has fewer than 5 rated games', () => {
    const newcomer = { rating: 1200, ratedGames: 4 };
    expect(stakeGuardrail({ a: newcomer, b: seasoned(1200), ...range })).toMatchObject({
      newcomer: true,
      maxStake: 100,
    });
    expect(stakeGuardrail({ a: seasoned(1200), b: newcomer, ...range }).maxStake).toBe(100);
    expect(
      stakeGuardrail({ a: { rating: 1200, ratedGames: 5 }, b: seasoned(1200), ...range }).maxStake,
    ).toBe(500);
  });
  it('the 500-gap cap wins over the newcomer cap', () =>
    expect(
      stakeGuardrail({ a: { rating: 1200, ratedGames: 0 }, b: seasoned(1700), ...range }).maxStake,
    ).toBe(10));
  it('never raises a game maximum that is already lower', () =>
    expect(
      stakeGuardrail({
        a: { rating: 1200, ratedGames: 0 },
        b: seasoned(1200),
        minStake: 10,
        maxStake: 50,
      }).maxStake,
    ).toBe(50));
});
