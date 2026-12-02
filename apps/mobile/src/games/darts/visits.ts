// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
import { DARTS, type DartsPublicState } from '@versus/game-core';

type Throws = DartsPublicState['throws'];

/** "T20" → "Treble 20", for a label or a screen reader. */
export function segmentName(segment: string): string {
  if (segment === 'BULL') return 'Bull';
  if (segment === 'OUTER') return 'Outer bull';
  if (segment === 'MISS') return 'Miss';
  const ring = { T: 'Treble', D: 'Double', S: 'Single' }[segment[0] ?? ''];
  return ring ? `${ring} ${segment.slice(1)}` : segment;
}

/** The darts of the visit being thrown now. After the third dart it stays until the next throw. */
export function currentVisit(throws: Throws): Throws {
  if (throws.length === 0) return [];
  const start = Math.floor((throws.length - 1) / DARTS.DARTS_PER_VISIT) * DARTS.DARTS_PER_VISIT;
  return throws.slice(start);
}

export function visitSummaries(
  throws: Throws,
): { visit: number; segments: string[]; points: number }[] {
  const out: { visit: number; segments: string[]; points: number }[] = [];
  for (let i = 0; i < throws.length; i += DARTS.DARTS_PER_VISIT) {
    const darts = throws.slice(i, i + DARTS.DARTS_PER_VISIT);
    out.push({
      visit: i / DARTS.DARTS_PER_VISIT + 1,
      segments: darts.map((t) => t.segment),
      points: darts.reduce((sum, t) => sum + t.points, 0),
    });
  }
  return out;
}
