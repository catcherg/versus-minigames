import { describe, expect, it } from 'vitest';
import {
  darts,
  type DartsAction,
  type DartsConfig,
  type DartsState,
  isDartsAction,
  landingFor,
  swayOffset,
} from '../src/index.ts';

const seeded = darts.createConfig('seed-1', null);
const flat: DartsConfig = { ...seeded, sway: { ...seeded.sway, amplitudeMm: 0 } };
const at = { elapsedMs: 1_000 };

/** The aim that lands on `target` when released at `releaseMs`. */
function aimFor(config: DartsConfig, dart: number, target: [number, number], releaseMs: number) {
  const o = swayOffset(config.sway, dart, releaseMs);
  return { type: 'throw', dart, aimX: target[0] - o.x, aimY: target[1] - o.y, releaseMs } as const;
}
function play(config: DartsConfig, targets: [number, number][]): DartsState {
  return targets.reduce(
    (state, target, dart) =>
      darts.apply(config, state, aimFor(config, dart, target, 700), at).state,
    darts.initialState(config),
  );
}
const first: DartsAction = { type: 'throw', dart: 0, aimX: 0, aimY: 103, releaseMs: 500 };
const T20: [number, number] = [0, 103];

describe('darts', () => {
  it('is a 90 s round', () => {
    expect(seeded.roundMs).toBe(90_000);
    expect([darts.id, darts.rulesVersion, darts.roundLimitMs]).toEqual(['darts', 1, 90_000]);
  });
  it('accepts exactly the five keys of a throw', () => {
    expect(isDartsAction(first)).toBe(true);
    const missing = { type: first.type, dart: 0, aimX: 0, aimY: 103 };
    for (const bad of [
      missing,
      { ...first, points: 60 },
      null,
      [first],
      { ...first, aimX: '0' },
      { ...first, type: 'score' },
    ]) {
      expect(isDartsAction(bad)).toBe(false);
    }
  });
  it('refuses a throw that is out of order or out of range', () => {
    const state = darts.initialState(flat);
    const bad: unknown[] = [
      { ...first, dart: 1 },
      { ...first, dart: -1 },
      { ...first, aimX: Number.NaN },
      { ...first, aimY: Number.POSITIVE_INFINITY },
      { ...first, aimX: 200.1, aimY: 0 },
      { ...first, aimX: 150, aimY: 150 },
      { ...first, releaseMs: -1 },
      { ...first, releaseMs: 10_001 },
      { ...first, releaseMs: 1.5 },
      { ...first, points: 180 },
    ];
    for (const action of bad) {
      const v = darts.validate(flat, state, action as never, at);
      expect(v).toMatchObject({ ok: false, code: 'invalid_action' });
    }
    expect(darts.validate(flat, state, { ...first, aimX: 200, aimY: 0 }, at).ok).toBe(true);
    const one = darts.apply(flat, state, first, at).state;
    expect(darts.validate(flat, one, first, at).ok).toBe(false); // a repeat
    expect(darts.validate(flat, one, { ...first, dart: 1 }, at).ok).toBe(true);
  });
  it('accepts throws only while the round runs', () => {
    const state = darts.initialState(flat);
    expect(darts.validate(flat, state, first, { elapsedMs: 89_999 }).ok).toBe(true);
    for (const elapsedMs of [-1, 90_000]) {
      expect(darts.validate(flat, state, first, { elapsedMs })).toMatchObject({
        code: 'round_over',
      });
    }
  });
  it('lands at the aim plus the sway, rounded to 0.1 mm', () => {
    const state = darts.initialState(flat);
    expect(darts.apply(flat, state, first, at).outcome).toEqual({
      landing: { x: 0, y: 103 },
      segment: 'T20',
      points: 60,
    });
    const near = { ...first, aimX: 0.04, aimY: 103.04 };
    expect(darts.apply(flat, state, near, at).outcome.landing).toEqual({ x: 0, y: 103 });

    const action: DartsAction = { type: 'throw', dart: 0, aimX: 10, aimY: -20, releaseMs: 1234 };
    const o = swayOffset(seeded.sway, 0, 1234);
    const expected = { x: Math.round((10 + o.x) * 10) / 10, y: Math.round((-20 + o.y) * 10) / 10 };
    expect(landingFor(seeded.sway, action)).toEqual(expected);
    expect(darts.apply(seeded, darts.initialState(seeded), action, at).outcome.landing).toEqual(
      expected,
    );
  });
  it('does not change the state it is given', () => {
    const before = darts.initialState(flat);
    darts.apply(flat, before, first, at);
    expect(before).toEqual({ throws: [] });
  });
  it('tops out at 540 and finishes on the ninth dart', () => {
    const state = play(
      seeded,
      Array.from({ length: 9 }, () => T20),
    );
    expect(darts.score(state)).toBe(540);
    expect(darts.isFinished(seeded, state, at)).toBe(true);
    expect(darts.validate(seeded, state, { ...first, dart: 9 }, at).ok).toBe(false);
  });
  it('gives both players the same round from one seed', () => {
    const targets: [number, number][] = [T20, [30, 30], [-80, 5]];
    expect(play(darts.createConfig('x', null), targets)).toEqual(
      play(darts.createConfig('x', null), targets),
    );
  });
  it('finishes on nine darts or on time', () => {
    const eight = play(
      flat,
      Array.from({ length: 8 }, () => T20),
    );
    expect(darts.isFinished(flat, eight, { elapsedMs: 60_000 })).toBe(false);
    expect(darts.isFinished(flat, play(flat, [T20, T20, T20]), { elapsedMs: 90_000 })).toBe(true);
  });
  it('shows the throws without the release times', () => {
    const state = play(flat, [T20, [0, 0]]);
    const pub = darts.publicState(flat, state);
    expect(pub.total).toBe(110);
    expect(pub.throws.map((t) => t.segment)).toEqual(['T20', 'BULL']);
    expect(pub.throws.every((t) => !('releaseMs' in t))).toBe(true);
    expect(darts.publicConfig(seeded)).toEqual(seeded);
    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
  it('breaks a tie on marks, then on distance from the bull', () => {
    // 60 each: one treble against three singles.
    const treble = play(flat, [T20, [0, 180], [0, 180]]);
    const singles = play(flat, [
      [0, 130],
      [0, 130],
      [0, 130],
    ]);
    expect(darts.score(treble)).toBe(darts.score(singles));
    expect(darts.tiebreak(treble, singles)).toBeGreaterThan(0);
    expect(darts.tiebreak(singles, treble)).toBeLessThan(0);
    // Equal marks: the closer single wins.
    const close = play(flat, [[0, 20]]);
    const far = play(flat, [[0, 150]]);
    expect(darts.tiebreak(close, far)).toBeGreaterThan(0);
    expect(darts.tiebreak(far, close)).toBeLessThan(0);
    // A dart that was not thrown is worse than any thrown dart.
    const eight = play(
      flat,
      Array.from({ length: 8 }, (): [number, number] => [0, 130]),
    );
    const nine = play(flat, [
      ...Array.from({ length: 8 }, (): [number, number] => [0, 130]),
      [0, 219],
    ]);
    expect(darts.tiebreak(nine, eight)).toBeGreaterThan(0);
    expect(darts.tiebreak(close, close)).toBe(0);
  });
});
