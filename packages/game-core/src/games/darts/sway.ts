// The reticle's drift (ROADMAP §9.2). It is a pure function of the match seed, the dart number
// and the time since that dart's touch-down, so both players face the same pattern and the
// server can compute a landing from the inputs alone.
import { DARTS } from '../../config.ts';
import { createRng } from '../../rng.ts';

/** Whole numbers only: the config is stored as jsonb and read back for every throw. */
export type Sway = {
  amplitudeMm: number;
  f1MilliHz: number;
  f2MilliHz: number;
  /** One [φ1, φ2] pair per dart, in milliradians. */
  phasesMrad: [number, number][];
};

const TWO_PI_MRAD = 6283;

/** Draw order is f1, f2, then φ1 and φ2 for darts 0 to 8. A snapshot test pins it. */
export function createSway(seed: string): Sway {
  const rng = createRng(seed);
  const f1MilliHz = rng.int(DARTS.SWAY_MIN_MILLIHZ, DARTS.SWAY_MAX_MILLIHZ);
  const f2MilliHz = rng.int(DARTS.SWAY_MIN_MILLIHZ, DARTS.SWAY_MAX_MILLIHZ);
  const phasesMrad: [number, number][] = [];
  for (let dart = 0; dart < DARTS.DARTS_PER_ROUND; dart++) {
    phasesMrad.push([rng.int(0, TWO_PI_MRAD), rng.int(0, TWO_PI_MRAD)]);
  }
  return { amplitudeMm: DARTS.SWAY_AMPLITUDE_MM, f1MilliHz, f2MilliHz, phasesMrad };
}

/**
 * The offset in mm, `tMs` after the dart's touch-down:
 * (A·sin(2π·f1·t + φ1), A·sin(2π·f2·t + φ2)).
 * The app's reticle repeats this formula in a worklet; a test keeps the two the same.
 */
export function swayOffset(sway: Sway, dart: number, tMs: number): { x: number; y: number } {
  const phases = sway.phasesMrad[dart] ?? [0, 0];
  const turn = (2 * Math.PI * tMs) / 1_000_000; // milliHz × ms
  return {
    x: sway.amplitudeMm * Math.sin(turn * sway.f1MilliHz + phases[0] / 1000),
    y: sway.amplitudeMm * Math.sin(turn * sway.f2MilliHz + phases[1] / 1000),
  };
}
