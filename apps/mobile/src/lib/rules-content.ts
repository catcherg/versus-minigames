// The in-app rules (ROADMAP §8 and §10.2) as data, so the text can be tested. Numbers come from
// game-core's ECONOMY, never typed by hand. Bump RULES_VERSION in game-core when a rule changes
// meaning. Task 7.4 adds the break-even and expected-value explanation.
import { ECONOMY } from '@versus/game-core';

import { formatCoins } from './wallet';

export type RulesSection = { title: string; body: readonly string[] };

/** What a match at this stake pays. Task 3.1 moves this to game-core as settleAmounts(). */
export function feeExample(stake: number) {
  const pot = stake * 2;
  const fee = Math.floor((pot * ECONOMY.FEE_BPS) / 10_000);
  const winnerReceives = pot - fee;
  return { pot, fee, winnerReceives, winnerNet: winnerReceives - stake };
}

const FEE_PERCENT = ECONOMY.FEE_BPS / 100;
const EXAMPLE_STAKE = 50;
const example = feeExample(EXAMPLE_STAKE);

export const RULES_SECTIONS: readonly RulesSection[] = [
  {
    title: 'Coins',
    body: [
      "Coins are virtual. They have no cash value and can't be bought, sold, cashed out or sent to another player.",
      `You start with ${formatCoins(ECONOMY.STARTER_GRANT)} coins.`,
      `When you have fewer than ${ECONOMY.REFILL_THRESHOLD} coins you can get ${ECONOMY.REFILL_AMOUNT} more, once every ${ECONOMY.REFILL_COOLDOWN_H} hours.`,
    ],
  },
  {
    title: 'Stakes',
    body: [
      `Both players put in the same amount: from 10 to 500 coins, in steps of ${ECONOMY.STAKE_STEP}.`,
      'Both stakes are locked before anyone plays. You get yours back if the challenge is declined, cancelled or not answered in time.',
    ],
  },
  {
    title: 'Winning and the fee',
    body: [
      `The two stakes make the pot. The winner gets the pot minus a ${FEE_PERCENT}% fee.`,
      `Example: at a stake of ${EXAMPLE_STAKE}, the pot is ${example.pot}, the fee is ${example.fee} and the winner receives ${example.winnerReceives}. The winner ends up ${example.winnerNet} coins ahead and the loser ${EXAMPLE_STAKE} behind.`,
    ],
  },
  {
    title: 'Ties and forfeits',
    body: [
      "If the scores are equal, the game's tiebreak decides. If that is equal too, it is a draw: both stakes are returned in full and there is no fee.",
      "If one player forfeits or doesn't play in time, the other player wins.",
      'If neither player plays, the match is cancelled and both stakes are returned.',
    ],
  },
  {
    title: 'Time limits',
    body: [
      'You have 24 hours to answer a challenge.',
      'Once it is accepted, each player has 24 hours to play their round.',
      'A round lasts two minutes or less. When your time runs out, the score you have stands.',
    ],
  },
  {
    title: 'Fair play',
    body: [
      'Both players get exactly the same round, so the result depends on skill and not on luck.',
      'The server works out every score. Your phone only sends what you did.',
      "You can't see your opponent's score until you have finished your own round, unless you are playing live.",
    ],
  },
  {
    title: 'Ratings and fair matches',
    body: [
      'You have a rating for each game. It starts at 1200, goes up when you win and down when you lose. Practice games do not count.',
      'When you pick a friend to challenge, each one is labelled Even, Tough or Long shot from the difference between your ratings.',
      'If the difference is large you see a warning with your chance of winning, and for a very large difference the stake is limited to the smallest amount.',
      'Until both players have 5 rated games in a game, the stake is limited to 100.',
    ],
  },
];
