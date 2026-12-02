// The dartboard (ROADMAP §9.2): standard geometry in mm, origin at the bull, +y up.
// Everything is computed on whole tenths of a millimetre, so a landing is never "almost" on a
// ring edge, and a ring edge belongs to the higher-scoring ring (ADR 0005).

/** Clockwise from the top. Each sector is 18° wide and 20 is centred straight up. */
export const SECTORS = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const;

/** Ring radii in mm. */
export const BOARD = {
  INNER_BULL: 6.35,
  OUTER_BULL: 15.9,
  TREBLE_INNER: 99,
  TREBLE_OUTER: 107,
  DOUBLE_INNER: 162,
  DOUBLE_OUTER: 170,
} as const;

export type Ring = 'inner_bull' | 'outer_bull' | 'treble' | 'double' | 'single' | 'miss';
export type Hit = {
  ring: Ring;
  sector: number | null;
  /** 'T20' | 'D20' | 'S20' | 'BULL' | 'OUTER' | 'MISS' */
  segment: string;
  points: number;
};

const sq = (tenths: number) => tenths * tenths;

function sectorAt(xT: number, yT: number): number {
  const degrees = (Math.atan2(yT, xT) * 180) / Math.PI;
  const clockwiseFromTop = (((90 - degrees) % 360) + 360) % 360;
  return SECTORS[Math.floor(((clockwiseFromTop + 9) % 360) / 18) % 20] as number;
}

/** What a dart at (x, y) mm scores. The point is rounded to 0.1 mm first. */
export function scoreAt(x: number, y: number): Hit {
  const xT = Math.round(x * 10);
  const yT = Math.round(y * 10);
  const r2 = sq(xT) + sq(yT);
  // 6.35 mm is 63.5 tenths: compare 4·r² with 127² to stay in whole numbers.
  if (4 * r2 <= sq(127)) return { ring: 'inner_bull', sector: null, segment: 'BULL', points: 50 };
  if (r2 <= sq(159)) return { ring: 'outer_bull', sector: null, segment: 'OUTER', points: 25 };
  if (r2 > sq(1700)) return { ring: 'miss', sector: null, segment: 'MISS', points: 0 };
  const sector = sectorAt(xT, yT);
  if (r2 >= sq(1620)) {
    return { ring: 'double', sector, segment: `D${sector}`, points: sector * 2 };
  }
  if (r2 >= sq(990) && r2 <= sq(1070)) {
    return { ring: 'treble', sector, segment: `T${sector}`, points: sector * 3 };
  }
  return { ring: 'single', sector, segment: `S${sector}`, points: sector };
}
