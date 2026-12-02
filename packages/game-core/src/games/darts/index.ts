// Darts, "9-Dart Shootout" (ROADMAP §9.2): nine darts, highest total wins, 90 s.
// The phone sends where the player aimed and how long they held; the landing and the score are
// computed here.
import { DARTS } from '../../config.ts';
import type { GameModule, Validation } from '../../types.ts';
import { type Ring, scoreAt } from './board.ts';
import { createSway, type Sway, swayOffset } from './sway.ts';

/** `roundMs` is DARTS.ROUND_LIMIT_MS; it is in the config so a test can shorten a round. */
export type DartsConfig = { sway: Sway; roundMs: number };
export type DartsThrow = {
  dart: number;
  releaseMs: number;
  /** mm, one decimal. */
  landing: { x: number; y: number };
  ring: Ring;
  segment: string;
  points: number;
};
export type DartsState = { throws: DartsThrow[] };
export type DartsPublicState = { throws: Omit<DartsThrow, 'releaseMs'>[]; total: number };
/** `releaseMs` is the time from touch-down to release for this dart (ADR 0005). */
export type DartsAction = {
  type: 'throw';
  dart: number;
  aimX: number;
  aimY: number;
  releaseMs: number;
};
export type DartsOutcome = { landing: { x: number; y: number }; segment: string; points: number };

const ACTION_KEYS = ['aimX', 'aimY', 'dart', 'releaseMs', 'type'];

/** Exactly the five keys of a throw, with numbers where numbers belong. Ranges are validate's. */
export function isDartsAction(value: unknown): value is DartsAction {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  if (keys.length !== ACTION_KEYS.length || keys.some((key, i) => key !== ACTION_KEYS[i])) {
    return false;
  }
  const a = value as Record<string, unknown>;
  return (
    a.type === 'throw' &&
    typeof a.dart === 'number' &&
    typeof a.aimX === 'number' &&
    typeof a.aimY === 'number' &&
    typeof a.releaseMs === 'number'
  );
}

const toTenth = (mm: number) => Math.round(mm * 10) / 10;

/** Where a throw lands: the aim plus the sway at release, rounded to 0.1 mm. */
export function landingFor(sway: Sway, action: DartsAction): { x: number; y: number } {
  const offset = swayOffset(sway, action.dart, action.releaseMs);
  // `+ 0` turns a -0 into 0, so a landing compares and serialises the same everywhere.
  return { x: toTenth(action.aimX + offset.x) + 0, y: toTenth(action.aimY + offset.y) + 0 };
}

const invalid = (message: string): Validation => ({ ok: false, code: 'invalid_action', message });

const isMark = (ring: Ring) => ring !== 'single' && ring !== 'miss';
const marks = (state: DartsState) => state.throws.filter((t) => isMark(t.ring)).length;
/** Summed distance from the bull in whole tenths of a mm; a dart not thrown counts as 250 mm. */
function distanceTenths(state: DartsState): number {
  const thrown = state.throws.reduce(
    (sum, t) => sum + Math.round(Math.hypot(t.landing.x * 10, t.landing.y * 10)),
    0,
  );
  const unthrown = Math.max(0, DARTS.DARTS_PER_ROUND - state.throws.length);
  return thrown + unthrown * DARTS.UNTHROWN_DISTANCE_TENTHS;
}

export const darts: GameModule<
  null,
  DartsConfig,
  DartsConfig,
  DartsState,
  DartsPublicState,
  DartsAction,
  DartsOutcome
> = {
  id: 'darts',
  rulesVersion: 1,
  roundLimitMs: DARTS.ROUND_LIMIT_MS,
  createConfig: (seed) => ({ sway: createSway(seed), roundMs: DARTS.ROUND_LIMIT_MS }),
  // The sway is the same for both players and the phone needs it to draw the reticle.
  publicConfig: (config) => config,
  initialState: () => ({ throws: [] }),
  publicState: (_config, state) => ({
    throws: state.throws.map((t) => ({
      dart: t.dart,
      landing: t.landing,
      ring: t.ring,
      segment: t.segment,
      points: t.points,
    })),
    total: state.throws.reduce((sum, t) => sum + t.points, 0),
  }),
  validate(config, state, action, ctx): Validation {
    // The action arrives as untrusted JSON, whatever its static type says.
    if (!isDartsAction(action)) {
      return invalid('action must be { type: "throw", dart, aimX, aimY, releaseMs }');
    }
    if (!(ctx.elapsedMs >= 0) || ctx.elapsedMs >= config.roundMs) {
      return { ok: false, code: 'round_over', message: 'the round is closed' };
    }
    if (action.dart !== state.throws.length || action.dart >= DARTS.DARTS_PER_ROUND) {
      return invalid('dart must be the number of darts already thrown');
    }
    if (!Number.isFinite(action.aimX) || !Number.isFinite(action.aimY)) {
      return invalid('aim must be a point');
    }
    if (Math.hypot(action.aimX, action.aimY) > DARTS.MAX_AIM_MM) {
      return invalid('aim is too far from the board');
    }
    if (
      !Number.isInteger(action.releaseMs) ||
      action.releaseMs < 0 ||
      action.releaseMs > DARTS.MAX_RELEASE_MS
    ) {
      return invalid('releaseMs must be a whole number from 0 to 10000');
    }
    return { ok: true };
  },
  apply(config, state, action) {
    const landing = landingFor(config.sway, action);
    const hit = scoreAt(landing.x, landing.y);
    const thrown: DartsThrow = {
      dart: action.dart,
      releaseMs: action.releaseMs,
      landing,
      ring: hit.ring,
      segment: hit.segment,
      points: hit.points,
    };
    return {
      state: { throws: [...state.throws, thrown] },
      outcome: { landing, segment: hit.segment, points: hit.points },
    };
  },
  isFinished: (config, state, ctx) =>
    state.throws.length >= DARTS.DARTS_PER_ROUND || ctx.elapsedMs >= config.roundMs,
  score: (state) => state.throws.reduce((sum, t) => sum + t.points, 0),
  /** More darts in a treble, a double or either bull; then the smaller summed distance. */
  tiebreak: (a, b) => marks(a) - marks(b) || distanceTenths(b) - distanceTenths(a),
};
