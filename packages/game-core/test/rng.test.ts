import { describe, expect, it } from 'vitest';
import { createRng } from '../src/index.ts';

const take = (seed: string, n: number) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe('createRng', () => {
  it('gives the same sequence for the same seed', () => {
    expect(take('match-1', 50)).toEqual(take('match-1', 50));
  });
  it('gives a different sequence for a different seed', () => {
    expect(take('match-1', 5)).not.toEqual(take('match-2', 5));
  });
  it('stays in [0, 1)', () => {
    for (const x of take('range', 10_000)) expect(x >= 0 && x < 1).toBe(true);
  });
  it('is roughly uniform', () => {
    const mean = take('mean', 20_000).reduce((a, b) => a + b, 0) / 20_000;
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.01);
  });
  it('int() covers both ends and nothing else', () => {
    const rng = createRng('int');
    const seen = new Set(Array.from({ length: 2_000 }, () => rng.int(3, 6)));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });
  it('shuffle() keeps every item, does not change its input, and is seeded', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const once = createRng('s').shuffle(items);
    expect([...once].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(createRng('s').shuffle(items)).toEqual(once);
  });
  it('pins the algorithm: the first value for a fixed seed never changes', () => {
    expect(createRng('versus').next()).toMatchInlineSnapshot(`0.34929247735999525`);
  });
});
