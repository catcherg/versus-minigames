// Fair-match facts for two players (ROADMAP §10.2-B). This module reports limits and
// probabilities only. It never suggests a stake (§3.16).
import { GUARDRAIL } from './config.ts';
import { expectedScore, type Rated } from './elo.ts';

export type GapLabel = 'even' | 'tough' | 'long_shot';

export type Guardrail = {
  gap: number;
  label: GapLabel;
  /** The highest stake allowed, already limited to the game's own range. */
  maxStake: number;
  needsConfirmation: boolean;
  /** Win probability of the lower-rated player. */
  underdogWinProbability: number;
  newcomer: boolean;
};

export function gapLabel(gap: number): GapLabel {
  if (gap < GUARDRAIL.EVEN_GAP) return 'even';
  if (gap < GUARDRAIL.WARN_GAP) return 'tough';
  return 'long_shot';
}

export function stakeGuardrail(input: {
  a: Rated;
  b: Rated;
  minStake: number;
  maxStake: number;
}): Guardrail {
  const { a, b, minStake, maxStake } = input;
  const gap = Math.abs(a.rating - b.rating);
  const newcomer = Math.min(a.ratedGames, b.ratedGames) < GUARDRAIL.NEWCOMER_GAMES;
  const cap =
    gap >= GUARDRAIL.BLOCK_GAP
      ? minStake
      : newcomer
        ? Math.min(maxStake, GUARDRAIL.NEWCOMER_MAX_STAKE)
        : maxStake;
  return {
    gap,
    label: gapLabel(gap),
    maxStake: cap,
    needsConfirmation: gap >= GUARDRAIL.WARN_GAP,
    underdogWinProbability: expectedScore(
      Math.min(a.rating, b.rating),
      Math.max(a.rating, b.rating),
    ),
    newcomer,
  };
}
