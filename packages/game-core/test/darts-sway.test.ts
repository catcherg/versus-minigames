import { describe, expect, it } from 'vitest';
import { createRng, createSway, swayOffset, type Sway } from '../src/index.ts';

describe('darts sway', () => {
  it('is the same for the same seed and differs between seeds', () => {
    expect(createSway('s')).toEqual(createSway('s'));
    expect(createSway('s')).not.toEqual(createSway('t'));
  });
  it('holds whole numbers in range, so it survives jsonb', () => {
    for (const seed of ['a', 'b', 'c', 'versus']) {
      const sway = createSway(seed);
      expect(sway.amplitudeMm).toBe(14);
      for (const f of [sway.f1MilliHz, sway.f2MilliHz]) {
        expect(Number.isInteger(f)).toBe(true);
        expect(f).toBeGreaterThanOrEqual(400);
        expect(f).toBeLessThanOrEqual(700);
      }
      expect(sway.phasesMrad).toHaveLength(9);
      for (const phase of sway.phasesMrad.flat()) {
        expect(Number.isInteger(phase)).toBe(true);
        expect(phase).toBeGreaterThanOrEqual(0);
        expect(phase).toBeLessThanOrEqual(6283);
      }
      expect(JSON.parse(JSON.stringify(sway))).toEqual(sway);
    }
  });
  it('follows the formula', () => {
    const sway: Sway = {
      amplitudeMm: 14,
      f1MilliHz: 500,
      f2MilliHz: 500,
      phasesMrad: Array.from({ length: 9 }, (): [number, number] => [0, 0]),
    };
    expect(swayOffset(sway, 0, 500).x).toBeCloseTo(14, 9);
    expect(swayOffset(sway, 0, 0).x).toBeCloseTo(0, 9);
    expect(swayOffset(sway, 0, 1000).x).toBeCloseTo(0, 9);
  });
  it('stays inside the amplitude', () => {
    const rng = createRng('bounds');
    for (let i = 0; i < 1000; i++) {
      const o = swayOffset(createSway(`seed-${rng.int(0, 50)}`), rng.int(0, 8), rng.int(0, 10_000));
      expect(Math.abs(o.x)).toBeLessThanOrEqual(14);
      expect(Math.abs(o.y)).toBeLessThanOrEqual(14);
    }
  });
  it('gives each dart its own phases', () => {
    const { phasesMrad } = createSway('versus');
    expect(new Set(phasesMrad.map((p) => p.join(','))).size).toBe(9);
  });
  it('keeps its draw order: stored matches must replay', () => {
    expect(createSway('versus')).toMatchInlineSnapshot(`
      {
        "amplitudeMm": 14,
        "f1MilliHz": 505,
        "f2MilliHz": 678,
        "phasesMrad": [
          [
            4079,
            3104,
          ],
          [
            5147,
            613,
          ],
          [
            5137,
            4243,
          ],
          [
            4304,
            287,
          ],
          [
            2631,
            29,
          ],
          [
            6144,
            1141,
          ],
          [
            5678,
            3252,
          ],
          [
            1921,
            4562,
          ],
          [
            4930,
            2052,
          ],
        ],
      }
    `);
  });
});
