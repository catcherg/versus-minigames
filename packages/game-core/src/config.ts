// Tunable constants (ROADMAP Appendix A). The appendix's three functions live in economy.ts.
// The SQL money functions in supabase/migrations/0002_wallet_ledger.sql repeat the economy
// numbers as literals; the API integration tests fail if the two ever disagree.

/** Version of the in-app rules page (ROADMAP §3.15). Bump it when the rules change meaning. */
export const RULES_VERSION = 1;

export const ECONOMY = {
  STARTER_GRANT: 1000,
  REFILL_AMOUNT: 500,
  REFILL_THRESHOLD: 50,
  REFILL_COOLDOWN_H: 24,
  FEE_BPS: 1000, // 10%
  STAKE_STEP: 5,
} as const;

export const TIMERS = {
  RESPOND_BY_H: 24,
  PLAY_BY_H: 24,
  DEADLINE_GRACE_MS: 5_000,
  LIVE_READY_WINDOW_S: 120,
  LIVE_COUNTDOWN_MS: 3_000, // also the lead-in before every round (ADR 0004)
} as const;

export const ELO = {
  INITIAL: 1200,
  K_NEW: 40,
  K_ESTABLISHED: 20,
  NEW_PLAYER_GAMES: 15,
} as const;

export const GUARDRAIL = {
  EVEN_GAP: 100,
  WARN_GAP: 300,
  BLOCK_GAP: 500, // stake capped at the game's min_stake
  NEWCOMER_GAMES: 5,
  NEWCOMER_MAX_STAKE: 100,
} as const;

export const QUICKMATCH = {
  START_WINDOW: 150,
  WIDEN_BY: 50,
  WIDEN_EVERY_S: 10,
  MAX_WINDOW: 400,
  TTL_S: 60,
} as const;

export const LIMITS = {
  MAX_ACTION_BYTES: 4_096,
  MAX_ROUND_MS: 120_000,
} as const;

export const TRIVIA_CSP = {
  DIFFICULTY_RAMP: [1, 1, 1, 2, 2, 2, 2, 3, 3, 3],
  MAX_PER_CATEGORY: 3,
  RECENT_MATCHES: 20,
  MAX_NODES: 10_000,
} as const;

export const BOARD_SEARCH = {
  TARGET_MIN_WORDS: 50,
  TARGET_MAX_WORDS: 80,
  MIN_VOWELS: 4,
  STEPS: 3_000,
  T0: 5,
  COOLING: 0.995,
} as const;

export const BOT_ESTIMATE = {
  GRID_MM: 2,
  COARSE_SAMPLES: 200,
  TOP_K: 20,
  REFINE_SAMPLES: 5_000,
  REPORT_SAMPLES: 20_000,
} as const;

export const INTEGRITY = {
  PRIOR_CHEAT: 0.01,
  REVIEW_THRESHOLD: 0.5,
} as const;
