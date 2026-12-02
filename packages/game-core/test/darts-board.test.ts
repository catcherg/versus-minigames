import { describe, expect, it } from 'vitest';
import { scoreAt, SECTORS } from '../src/index.ts';

const hit = (x: number, y: number) => {
  const h = scoreAt(x, y);
  return `${h.segment} ${h.points}`;
};
const polar = (r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return scoreAt(r * Math.cos(rad), r * Math.sin(rad)).segment;
};

describe('darts board', () => {
  it('scores the bulls', () => {
    expect(hit(0, 0)).toBe('BULL 50');
    expect(hit(0, 6.3)).toBe('BULL 50');
    expect(hit(0, 6.4)).toBe('OUTER 25');
    expect(hit(0, 15.9)).toBe('OUTER 25');
    expect(hit(0, 16)).toBe('S20 20');
  });
  it('gives a ring edge to the higher-scoring ring', () => {
    expect(hit(0, 98.9)).toBe('S20 20');
    expect(hit(0, 99)).toBe('T20 60');
    expect(hit(0, 107)).toBe('T20 60');
    expect(hit(0, 107.1)).toBe('S20 20');
    expect(hit(0, 161.9)).toBe('S20 20');
    expect(hit(0, 162)).toBe('D20 40');
    expect(hit(0, 170)).toBe('D20 40');
    expect(hit(0, 170.1)).toBe('MISS 0');
  });
  it('orders the sectors clockwise from 20 at the top', () => {
    SECTORS.forEach((sector, k) => expect(polar(130, 90 - 18 * k)).toBe(`S${sector}`));
    expect(hit(130, 0)).toBe('S6 6');
    expect(hit(0, -130)).toBe('S3 3');
    expect(hit(-130, 0)).toBe('S11 11');
  });
  it('splits sectors 9 degrees either side of their centre', () => {
    expect([81.5, 80.5, 98.5, 99.5].map((a) => polar(130, a))).toEqual(['S20', 'S1', 'S20', 'S5']);
    expect([81.5, 80.5, 98.5, 99.5].map((a) => polar(103, a))).toEqual(['T20', 'T1', 'T20', 'T5']);
  });
  it('scores nothing off the board', () => {
    for (const [x, y] of [
      [0, 200],
      [150, 150],
      [-171, 0],
    ] as const) {
      expect(hit(x, y)).toBe('MISS 0');
    }
  });
  it('rounds to 0.1 mm before scoring', () => {
    expect(scoreAt(0, 98.96)).toEqual(scoreAt(0, 99));
    expect(scoreAt(0, 98.94)).toEqual(scoreAt(0, 98.9));
    expect(scoreAt(0.04, 0.04).segment).toBe('BULL');
  });
  it('never scores more than 60, and only real dart scores', () => {
    for (let x = -180; x <= 180; x += 7.3) {
      for (let y = -180; y <= 180; y += 7.3) {
        const h = scoreAt(x, y);
        const ok =
          [0, 25, 50].includes(h.points) ||
          (h.sector !== null && [1, 2, 3].includes(h.points / h.sector));
        expect(ok).toBe(true);
        expect(h.points).toBeLessThanOrEqual(60);
      }
    }
  });
});
