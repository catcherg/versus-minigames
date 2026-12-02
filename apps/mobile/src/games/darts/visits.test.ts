import type { DartsPublicState } from '@versus/game-core';
import { describe, expect, it } from 'vitest';

import { currentVisit, segmentName, visitSummaries } from './visits';

const dart = (i: number, segment: string, points: number): DartsPublicState['throws'][number] => ({
  dart: i,
  landing: { x: 0, y: 0 },
  ring: 'single',
  segment,
  points,
});
const seven = [
  dart(0, 'T20', 60),
  dart(1, 'S5', 5),
  dart(2, 'S1', 1),
  dart(3, 'BULL', 50),
  dart(4, 'MISS', 0),
  dart(5, 'D16', 32),
  dart(6, 'OUTER', 25),
];

describe('darts visits', () => {
  it('names a segment', () => {
    expect(['T20', 'D16', 'S5', 'BULL', 'OUTER', 'MISS'].map(segmentName)).toEqual([
      'Treble 20',
      'Double 16',
      'Single 5',
      'Bull',
      'Outer bull',
      'Miss',
    ]);
  });
  it('sums each visit of three', () => {
    expect(visitSummaries([])).toEqual([]);
    expect(visitSummaries(seven.slice(0, 3))).toEqual([
      { visit: 1, segments: ['T20', 'S5', 'S1'], points: 66 },
    ]);
    expect(visitSummaries(seven).map((v) => [v.visit, v.points, v.segments.length])).toEqual([
      [1, 66, 3],
      [2, 82, 3],
      [3, 25, 1],
    ]);
  });
  it('shows the visit in progress, and a full visit until the next dart', () => {
    expect(currentVisit([])).toEqual([]);
    expect(currentVisit(seven.slice(0, 2)).map((t) => t.segment)).toEqual(['T20', 'S5']);
    expect(currentVisit(seven.slice(0, 3)).map((t) => t.segment)).toEqual(['T20', 'S5', 'S1']);
    expect(currentVisit(seven.slice(0, 4)).map((t) => t.segment)).toEqual(['BULL']);
  });
});
