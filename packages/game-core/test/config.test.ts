import { describe, expect, it } from 'vitest';
import {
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
} from '../src/index.ts';

describe('config', () => {
  it('matches the economy table in ROADMAP §8', () => {
    expect(ECONOMY).toEqual({
      STARTER_GRANT: 1000,
      REFILL_AMOUNT: 500,
      REFILL_THRESHOLD: 50,
      REFILL_COOLDOWN_H: 24,
      FEE_BPS: 1000,
      STAKE_STEP: 5,
    });
  });

  it('has a positive integer rules version', () => {
    expect(Number.isInteger(RULES_VERSION) && RULES_VERSION >= 1).toBe(true);
  });

  // One assertion per constant, copied from ROADMAP Appendix A.
  it('TIMERS', () => {
    expect(TIMERS).toEqual({
      RESPOND_BY_H: 24,
      PLAY_BY_H: 24,
      DEADLINE_GRACE_MS: 5_000,
      LIVE_READY_WINDOW_S: 120,
      LIVE_COUNTDOWN_MS: 3_000,
    });
  });
  it('ELO', () => {
    expect(ELO).toEqual({ INITIAL: 1200, K_NEW: 40, K_ESTABLISHED: 20, NEW_PLAYER_GAMES: 15 });
  });
  it('GUARDRAIL', () => {
    expect(GUARDRAIL).toEqual({
      EVEN_GAP: 100,
      WARN_GAP: 300,
      BLOCK_GAP: 500,
      NEWCOMER_GAMES: 5,
      NEWCOMER_MAX_STAKE: 100,
    });
  });
  it('QUICKMATCH', () => {
    expect(QUICKMATCH).toEqual({
      START_WINDOW: 150,
      WIDEN_BY: 50,
      WIDEN_EVERY_S: 10,
      MAX_WINDOW: 400,
      TTL_S: 60,
    });
  });
  it('LIMITS', () => {
    expect(LIMITS).toEqual({ MAX_ACTION_BYTES: 4_096, MAX_ROUND_MS: 120_000 });
  });
  it('TRIVIA_CSP', () => {
    expect(TRIVIA_CSP).toEqual({
      DIFFICULTY_RAMP: [1, 1, 1, 2, 2, 2, 2, 3, 3, 3],
      MAX_PER_CATEGORY: 3,
      RECENT_MATCHES: 20,
      MAX_NODES: 10_000,
    });
  });
  it('BOARD_SEARCH', () => {
    expect(BOARD_SEARCH).toEqual({
      TARGET_MIN_WORDS: 50,
      TARGET_MAX_WORDS: 80,
      MIN_VOWELS: 4,
      STEPS: 3_000,
      T0: 5,
      COOLING: 0.995,
    });
  });
  it('BOT_ESTIMATE', () => {
    expect(BOT_ESTIMATE).toEqual({
      GRID_MM: 2,
      COARSE_SAMPLES: 200,
      TOP_K: 20,
      REFINE_SAMPLES: 5_000,
      REPORT_SAMPLES: 20_000,
    });
  });
  it('INTEGRITY', () => {
    expect(INTEGRITY).toEqual({ PRIOR_CHEAT: 0.01, REVIEW_THRESHOLD: 0.5 });
  });
  it('DARTS', () => {
    expect(DARTS).toEqual({
      DARTS_PER_ROUND: 9,
      DARTS_PER_VISIT: 3,
      ROUND_LIMIT_MS: 90_000,
      SWAY_AMPLITUDE_MM: 14,
      SWAY_MIN_MILLIHZ: 400,
      SWAY_MAX_MILLIHZ: 700,
      MAX_AIM_MM: 200,
      MAX_RELEASE_MS: 10_000,
      UNTHROWN_DISTANCE_TENTHS: 2_500,
    });
  });
  it('WORD_RACE', () => {
    expect(WORD_RACE).toEqual({
      ROUND_LIMIT_MS: 90_000,
      GRID_SIZE: 4,
      MIN_WORD_LENGTH: 3,
      MAX_WORD_LENGTH: 17,
      POINTS_BY_LENGTH: { 3: 100, 4: 150, 5: 250, 6: 400, 7: 600, 8: 1000 },
    });
  });
  it('keeps every round inside the two-minute limit', () => {
    expect(DARTS.ROUND_LIMIT_MS).toBeLessThanOrEqual(LIMITS.MAX_ROUND_MS);
    expect(WORD_RACE.ROUND_LIMIT_MS).toBeLessThanOrEqual(LIMITS.MAX_ROUND_MS);
  });
});
