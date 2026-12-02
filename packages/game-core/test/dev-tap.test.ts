import { describe, expect, it } from 'vitest';
import { devTap, GAMES, getGame } from '../src/index.ts';

const config = devTap.createConfig('any-seed', null);
const tap = { type: 'tap' } as const;
const play = (times: number[]) =>
  times.reduce(
    (state, elapsedMs) => devTap.apply(config, state, tap, { elapsedMs }).state,
    devTap.initialState(config),
  );

describe('dev_tap', () => {
  it('is a 5 s round inside the global limit', () => {
    expect(devTap.roundLimitMs).toBe(5_000);
    expect(config).toEqual({ windowMs: 5_000, minIntervalMs: 40 });
  });
  it('is the same for every seed', () =>
    expect(devTap.createConfig('other', null)).toEqual(config));
  it('counts taps', () => expect(devTap.score(play([0, 100, 200]))).toBe(3));
  it('ignores a tap less than 40 ms after the last counted one', () => {
    expect(devTap.score(play([100, 139]))).toBe(1);
    expect(devTap.score(play([100, 140]))).toBe(2);
  });
  it('measures the interval from the last counted tap, not the last tap', () =>
    expect(devTap.score(play([100, 130, 141]))).toBe(2));
  it('reports whether each tap counted', () => {
    const first = devTap.apply(config, devTap.initialState(config), tap, { elapsedMs: 10 });
    expect(first.outcome).toEqual({ counted: true, taps: 1 });
    expect(devTap.apply(config, first.state, tap, { elapsedMs: 20 }).outcome).toEqual({
      counted: false,
      taps: 1,
    });
  });
  it('accepts taps only inside the window', () => {
    const state = devTap.initialState(config);
    expect(devTap.validate(config, state, tap, { elapsedMs: 0 }).ok).toBe(true);
    expect(devTap.validate(config, state, tap, { elapsedMs: 4_999 }).ok).toBe(true);
    expect(devTap.validate(config, state, tap, { elapsedMs: 5_000 }).ok).toBe(false);
    expect(devTap.validate(config, state, tap, { elapsedMs: -1 }).ok).toBe(false);
  });
  it('refuses anything that is not a tap', () => {
    const state = devTap.initialState(config);
    for (const bad of [
      null,
      7,
      'tap',
      {},
      { type: 'score', value: 99 },
      { type: 'tap', taps: 99 },
    ]) {
      expect(devTap.validate(config, state, bad as never, { elapsedMs: 1 }).ok).toBe(false);
    }
  });
  it('is finished at 5 s, not before', () => {
    const state = devTap.initialState(config);
    expect(devTap.isFinished(config, state, { elapsedMs: 4_999 })).toBe(false);
    expect(devTap.isFinished(config, state, { elapsedMs: 5_000 })).toBe(true);
  });
  it('has no tiebreak', () => expect(devTap.tiebreak(play([1]), play([2]))).toBe(0));
  it('does not change the state it is given', () => {
    const before = devTap.initialState(config);
    devTap.apply(config, before, tap, { elapsedMs: 5 });
    expect(before).toEqual({ taps: 0, lastTapMs: null });
  });
  it('shows nothing hidden: public config and state equal the real ones', () => {
    expect(devTap.publicConfig(config)).toEqual(config);
    expect(devTap.publicState(config, play([1]))).toEqual(play([1]));
  });
});

describe('registry', () => {
  it('finds the games this server runs, and only those', () => {
    expect(getGame(GAMES, 'dev_tap')?.module.id).toBe('dev_tap');
    expect(getGame(GAMES, 'darts')?.rated).toBe(true);
    expect(getGame(GAMES, 'word_race')?.module.roundLimitMs).toBe(90_000);
    expect(getGame(GAMES, 'trivia')).toBeNull();
    expect(getGame(GAMES, '__proto__')).toBeNull();
  });
});
