// Match economy (ROADMAP §8, Appendix A). Pure arithmetic on whole coins.
import { ECONOMY } from './config.ts';

/** Pot, fee and payout for a match at this stake: fee = floor(pot × 10%). */
export function settleAmounts(stake: number): { pot: number; fee: number; winnerReceives: number } {
  const pot = stake * 2;
  const fee = Math.floor((pot * ECONOMY.FEE_BPS) / 10_000);
  return { pot, fee, winnerReceives: pot - fee };
}

/**
 * Expected coin result for a player with win probability p (§8). Informational only (§3.16):
 * nothing may turn this into a stake suggestion.
 */
export function expectedValue(stake: number, p: number): number {
  const { winnerReceives } = settleAmounts(stake);
  return p * (winnerReceives - stake) - (1 - p) * stake;
}

/** Win probability at which expectedValue(stake, p) = 0. */
export function breakEvenWinProbability(stake: number): number {
  return stake / settleAmounts(stake).winnerReceives;
}

/** A whole number in the game's range and a multiple of ECONOMY.STAKE_STEP. */
export function isValidStake(stake: number, minStake: number, maxStake: number): boolean {
  return (
    Number.isInteger(stake) &&
    stake >= minStake &&
    stake <= maxStake &&
    stake % ECONOMY.STAKE_STEP === 0
  );
}
