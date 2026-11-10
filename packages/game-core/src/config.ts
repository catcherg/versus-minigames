// Tunable constants (ROADMAP Appendix A). DEMO SLICE: only what the dev_tap match needs.
export const ECONOMY = {
  STARTER_GRANT: 1000,
  FEE_BPS: 1000, // 10%
  STAKE_STEP: 5,
} as const;

export const TIMERS = {
  DEADLINE_GRACE_MS: 5_000,
} as const;

export const LIMITS = {
  MAX_ACTION_BYTES: 4_096,
  MAX_ROUND_MS: 120_000,
} as const;

/** Pot, house fee and payout for a match where both players staked `stake` (ROADMAP §8). */
export function settleAmounts(stake: number): { pot: number; fee: number; winnerReceives: number } {
  const pot = stake * 2;
  const fee = Math.floor((pot * ECONOMY.FEE_BPS) / 10_000);
  return { pot, fee, winnerReceives: pot - fee };
}
