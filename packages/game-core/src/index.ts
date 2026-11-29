export { GAME_CORE_VERSION } from './version.ts';
export {
  BOARD_SEARCH,
  BOT_ESTIMATE,
  ECONOMY,
  ELO,
  GUARDRAIL,
  INTEGRITY,
  LIMITS,
  QUICKMATCH,
  RULES_VERSION,
  TIMERS,
  TRIVIA_CSP,
} from './config.ts';
export type {
  ActionContext,
  AnyGameModule,
  GameEntry,
  GameId,
  GameModule,
  GameRegistry,
  Validation,
} from './types.ts';
export { createRng, type Rng } from './rng.ts';
export { breakEvenWinProbability, expectedValue, isValidStake, settleAmounts } from './economy.ts';
export { expectedScore, kFactor, rateMatch, type Rated, type RatingChange } from './elo.ts';
export { gapLabel, stakeGuardrail, type GapLabel, type Guardrail } from './guardrail.ts';
export { decideSettlement, type Seat, type SeatStatus, type Settlement } from './settlement.ts';
export {
  DEV_TAP_MIN_INTERVAL_MS,
  DEV_TAP_WINDOW_MS,
  devTap,
  isDevTapAction,
  type DevTapAction,
  type DevTapConfig,
  type DevTapOutcome,
  type DevTapState,
} from './games/dev-tap/index.ts';
export { GAMES, getGame } from './games/registry.ts';
