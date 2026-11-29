// dev_tap: the engine test game (ROADMAP §9.1). Tap as many times as possible in 5 s.
import type { GameModule, Validation } from '../../types.ts';

export type DevTapConfig = { windowMs: number; minIntervalMs: number };
export type DevTapState = { taps: number; lastTapMs: number | null };
export type DevTapAction = { type: 'tap' };
export type DevTapOutcome = { counted: boolean; taps: number };

export const DEV_TAP_WINDOW_MS = 5_000;
export const DEV_TAP_MIN_INTERVAL_MS = 40;

/** Exactly `{ type: 'tap' }`: an action with any other key (a score, a count) is refused. */
export function isDevTapAction(value: unknown): value is DevTapAction {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === 'type' && (value as { type: unknown }).type === 'tap';
}

export const devTap: GameModule<
  null,
  DevTapConfig,
  DevTapConfig,
  DevTapState,
  DevTapState,
  DevTapAction,
  DevTapOutcome
> = {
  id: 'dev_tap',
  rulesVersion: 1,
  roundLimitMs: DEV_TAP_WINDOW_MS,
  createConfig: () => ({ windowMs: DEV_TAP_WINDOW_MS, minIntervalMs: DEV_TAP_MIN_INTERVAL_MS }),
  publicConfig: (config) => config,
  initialState: () => ({ taps: 0, lastTapMs: null }),
  publicState: (_config, state) => state,
  validate(config, _state, action, ctx): Validation {
    // The action arrives as untrusted JSON, whatever its static type says.
    if (!isDevTapAction(action)) {
      return { ok: false, code: 'invalid_action', message: 'action must be { type: "tap" }' };
    }
    if (!(ctx.elapsedMs >= 0) || ctx.elapsedMs >= config.windowMs) {
      return { ok: false, code: 'round_over', message: 'the tap window is closed' };
    }
    return { ok: true };
  },
  /** A tap less than `minIntervalMs` after the last counted tap is accepted but not counted. */
  apply(config, state, _action, ctx) {
    const tooSoon =
      state.lastTapMs !== null && ctx.elapsedMs - state.lastTapMs < config.minIntervalMs;
    if (tooSoon) return { state, outcome: { counted: false, taps: state.taps } };
    const next = { taps: state.taps + 1, lastTapMs: ctx.elapsedMs };
    return { state: next, outcome: { counted: true, taps: next.taps } };
  },
  isFinished: (config, _state, ctx) => ctx.elapsedMs >= config.windowMs,
  score: (state) => state.taps,
  tiebreak: () => 0,
};
