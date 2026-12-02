import { describe, expect, it } from 'vitest';

import { extendPath, tileAt } from './trace';

describe('word race trace', () => {
  it('finds the tile under a touch', () => {
    expect(tileAt(400, 50, 50)).toBe(0);
    expect(tileAt(400, 350, 50)).toBe(3);
    expect(tileAt(400, 50, 150)).toBe(4);
    expect(tileAt(400, 350, 350)).toBe(15);
  });
  it('ignores a touch between tiles or off the grid', () => {
    expect(tileAt(400, 100, 100)).toBeNull(); // the corner four tiles share
    expect(tileAt(400, 95, 50)).toBeNull();
    expect(tileAt(400, -5, 50)).toBeNull();
    expect(tileAt(400, 50, 405)).toBeNull();
  });
  it('grows along touching tiles', () => {
    let path: readonly number[] = [];
    for (const tile of [0, 1, 6, 11]) path = extendPath(path, tile);
    expect(path).toEqual([0, 1, 6, 11]);
  });
  it('ignores a jump, a repeat and a gap', () => {
    expect(extendPath([0, 1], 3)).toEqual([0, 1]);
    expect(extendPath([0, 1, 5], 0)).toEqual([0, 1, 5]);
    expect(extendPath([0, 1], 1)).toEqual([0, 1]);
    expect(extendPath([0, 1], null)).toEqual([0, 1]);
  });
  it('steps back when the finger returns to the tile before', () => {
    expect(extendPath([0, 1, 6], 1)).toEqual([0, 1]);
    expect(extendPath([0], 0)).toEqual([0]);
  });
});
