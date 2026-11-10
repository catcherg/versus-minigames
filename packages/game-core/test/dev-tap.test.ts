import { describe, expect, it } from 'vitest';
import { decideWinner, devTap, type DevTapState } from '../src/index.ts';

const config = devTap.createConfig('seed', null);
const tap = { type: 'tap' } as const;

/** Applies valid taps at the given server times and returns the final state. */
function play(times: number[]): DevTapState {
  let state = devTap.initialState(config);
  for (const elapsedMs of times) {
    if (devTap.validate(config, state, tap, { elapsedMs }).ok) {
      state = devTap.apply(config, state, tap, { elapsedMs }).state;
    }
  }
  return state;
}

describe('dev_tap', () => {
  it('has a 5 s round, inside the 2-minute cap', () => {
    expect(devTap.roundLimitMs).toBe(5_000);
    expect(config).toEqual({ windowMs: 5_000, minIntervalMs: 40 });
  });

  it('counts taps inside the window', () => {
    expect(devTap.score(play([0, 100, 200, 4_999]))).toBe(4);
  });

  it('rejects taps at or after 5 s, and taps with a negative time', () => {
    const state = devTap.initialState(config);
    expect(devTap.validate(config, state, tap, { elapsedMs: 4_999 })).toEqual({ ok: true });
    expect(devTap.validate(config, state, tap, { elapsedMs: 5_000 })).toMatchObject({
      ok: false,
      code: 'round_over',
    });
    expect(devTap.validate(config, state, tap, { elapsedMs: -1 }).ok).toBe(false);
    expect(devTap.validate(config, state, tap, { elapsedMs: Number.NaN }).ok).toBe(false);
  });

  it('rejects anything that is not a tap', () => {
    const bad = { type: 'score', value: 999 } as unknown as typeof tap;
    expect(
      devTap.validate(config, devTap.initialState(config), bad, { elapsedMs: 1 }),
    ).toMatchObject({ ok: false, code: 'invalid_action' });
  });

  it('does not count a tap less than 40 ms after the last counted tap', () => {
    expect(devTap.score(play([100, 139]))).toBe(1);
    expect(devTap.score(play([100, 140]))).toBe(2);
    // The interval is measured from the last COUNTED tap, so a burst counts at most every 40 ms.
    expect(devTap.score(play([100, 120, 139, 141, 181]))).toBe(3);
  });

  it('reports whether a tap counted', () => {
    const first = devTap.apply(config, devTap.initialState(config), tap, { elapsedMs: 10 });
    expect(first.outcome).toEqual({ counted: true, taps: 1 });
    expect(devTap.apply(config, first.state, tap, { elapsedMs: 20 }).outcome).toEqual({
      counted: false,
      taps: 1,
    });
  });

  it('finishes at 5 s', () => {
    const state = devTap.initialState(config);
    expect(devTap.isFinished(config, state, { elapsedMs: 4_999 })).toBe(false);
    expect(devTap.isFinished(config, state, { elapsedMs: 5_000 })).toBe(true);
  });

  it('is deterministic and does not mutate its input', () => {
    const state = Object.freeze(devTap.initialState(config));
    const a = devTap.apply(config, state, tap, { elapsedMs: 50 });
    const b = devTap.apply(config, state, tap, { elapsedMs: 50 });
    expect(a).toEqual(b);
    expect(state).toEqual({ taps: 0, lastTapMs: null });
  });

  it('higher score wins; equal scores are a draw (no tiebreak)', () => {
    expect(decideWinner(devTap, play([0, 100]), play([0]))).toBe('a');
    expect(decideWinner(devTap, play([0]), play([0, 100]))).toBe('b');
    expect(decideWinner(devTap, play([0, 100]), play([50, 300]))).toBe('draw');
  });
});
