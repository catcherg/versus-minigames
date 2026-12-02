import { scoreAt, SECTORS } from '@versus/game-core';
import { describe, expect, it } from 'vitest';

import {
  boardLayout,
  boardWedges,
  clampAim,
  numberPositions,
  toBoard,
  toScreen,
} from './board-layout';

const layout = boardLayout(390, 600);

describe('board layout', () => {
  it('centres the board and fits it in the narrow side', () => {
    expect([layout.centerX, layout.centerY]).toEqual([195, 300]);
    expect(204 * layout.ptPerMm).toBeCloseTo(195, 6);
  });
  it('goes to the screen and back', () => {
    for (const [x, y] of [
      [0, 0],
      [0, 103],
      [-170, 12.5],
      [44.4, -99.9],
    ] as const) {
      const s = toScreen(layout, x, y);
      const b = toBoard(layout, s.x, s.y);
      expect(b.x).toBeCloseTo(x, 9);
      expect(b.y).toBeCloseTo(y, 9);
    }
  });
  it('puts board "up" at the top of the screen', () => {
    expect(toScreen(layout, 0, 100).y).toBeLessThan(layout.centerY);
    expect(toScreen(layout, 100, 0).x).toBeGreaterThan(layout.centerX);
  });
  it('keeps an aim inside what the server accepts', () => {
    expect(clampAim(0, 0)).toEqual({ x: 0, y: 0 });
    expect(clampAim(12.34, -56.78)).toEqual({ x: 12.3, y: -56.8 });
    for (const [x, y] of [
      [300, 0],
      [200, 0.04],
      [-900, 900],
      [141.5, 141.5],
    ] as const) {
      const aim = clampAim(x, y);
      expect(Math.hypot(aim.x, aim.y)).toBeLessThanOrEqual(200);
    }
  });
  it('draws 80 pieces and puts each number over its own sector', () => {
    expect(boardWedges(layout)).toHaveLength(80);
    const numbers = numberPositions(layout);
    expect(numbers.map((p) => p.value)).toEqual([...SECTORS]);
    for (const p of numbers) {
      // Pull the number's position in to the single band: it must score that number.
      const b = toBoard(layout, p.x, p.y);
      const k = 130 / Math.hypot(b.x, b.y);
      expect(scoreAt(b.x * k, b.y * k).sector).toBe(p.value);
    }
    expect(numbers[0]?.x).toBeCloseTo(195, 6); // 20 is straight up
    expect(numbers[0]?.y).toBeLessThan(300);
  });
});
