export { GAME_CORE_VERSION } from './version.ts';
export {
  BOARD_SEARCH,
  BOT_ESTIMATE,
  DARTS,
  ECONOMY,
  ELO,
  GUARDRAIL,
  INTEGRITY,
  LIMITS,
  QUICKMATCH,
  RULES_VERSION,
  TIMERS,
  TRIVIA_CSP,
  WORD_RACE,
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
export { BOARD, scoreAt, SECTORS, type Hit, type Ring } from './games/darts/board.ts';
export { createSway, swayOffset, type Sway } from './games/darts/sway.ts';
export {
  darts,
  isDartsAction,
  landingFor,
  type DartsAction,
  type DartsConfig,
  type DartsOutcome,
  type DartsPublicState,
  type DartsState,
  type DartsThrow,
} from './games/darts/index.ts';
export {
  areAdjacent,
  neighbours,
  TILE_COUNT,
  tileText,
  wordFromPath,
  wordPoints,
} from './games/word-race/grid.ts';
export { buildTrie, solveBoard, type Trie } from './games/word-race/solver.ts';
export {
  isWordRaceAction,
  wordRace,
  type WordRaceAction,
  type WordRaceBoard,
  type WordRaceConfig,
  type WordRaceFound,
  type WordRaceOutcome,
  type WordRacePublicConfig,
  type WordRaceState,
} from './games/word-race/index.ts';
export { GAMES, getGame } from './games/registry.ts';
