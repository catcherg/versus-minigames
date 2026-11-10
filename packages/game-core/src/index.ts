export { GAME_CORE_VERSION } from './version.ts';
export { ECONOMY, LIMITS, settleAmounts, TIMERS } from './config.ts';
export { decideWinner } from './types.ts';
export type { ActionContext, GameId, GameModule, Validation } from './types.ts';
export {
  DEV_TAP_MIN_INTERVAL_MS,
  DEV_TAP_WINDOW_MS,
  devTap,
  isDevTapAction,
} from './games/dev-tap/index.ts';
export type {
  DevTapAction,
  DevTapConfig,
  DevTapOutcome,
  DevTapState,
} from './games/dev-tap/index.ts';
