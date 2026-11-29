// Elo rating engine (ROADMAP §10.2-A). One rating per user per game.
import { ELO } from './config.ts';

export type Rated = { rating: number; ratedGames: number };
export type RatingChange = { before: number; after: number };

/** Probability that a player rated `rating` beats one rated `opponentRating`. */
export function expectedScore(rating: number, opponentRating: number): number {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

export function kFactor(ratedGames: number): number {
  return ratedGames < ELO.NEW_PLAYER_GAMES ? ELO.K_NEW : ELO.K_ESTABLISHED;
}

/** New ratings after one match. Each player moves by their own K. */
export function rateMatch(
  a: Rated,
  b: Rated,
  outcome: 'a' | 'b' | 'draw',
): { a: RatingChange; b: RatingChange } {
  const scoreA = outcome === 'a' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const change = (me: Rated, them: Rated, score: number): RatingChange => ({
    before: me.rating,
    after: Math.round(
      me.rating + kFactor(me.ratedGames) * (score - expectedScore(me.rating, them.rating)),
    ),
  });
  return { a: change(a, b, scoreA), b: change(b, a, 1 - scoreA) };
}
