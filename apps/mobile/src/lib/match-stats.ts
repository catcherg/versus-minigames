// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
// My record over a list of matches. It only counts what the server already decided: who won,
// and the coin change `outcomeFor` reads from the server's result. Nothing here is a rating,
// a ranking or a prediction.
import type { MatchView } from '@/api/types';

import { outcomeFor } from './match-view';

export type MatchRecord = {
  /** Settled matches: won + lost + drawn. Void and unplayed matches are not counted. */
  played: number;
  won: number;
  lost: number;
  drawn: number;
  /** My coins after those matches minus before them. */
  coins: number;
  /** How many of my latest settled matches in a row I won. 0 when the latest was not a win. */
  streak: number;
};

/** My record over `views`, or against one opponent when `opponentId` is given. */
export function matchRecord(views: readonly MatchView[], opponentId?: string): MatchRecord {
  const settled = views
    .filter((v) => v.status === 'settled')
    .filter((v) => opponentId === undefined || v.opponent.userId === opponentId)
    // Newest first, for the streak. ISO times from one server sort as text.
    .sort((a, b) => (b.settledAt ?? '').localeCompare(a.settledAt ?? ''));

  const record: MatchRecord = { played: 0, won: 0, lost: 0, drawn: 0, coins: 0, streak: 0 };
  let streakOpen = true;
  for (const view of settled) {
    const outcome = outcomeFor(view);
    if (!outcome || outcome.kind === 'void') continue;
    record.played += 1;
    record.coins += outcome.coinChange;
    if (outcome.kind === 'won') record.won += 1;
    else if (outcome.kind === 'lost') record.lost += 1;
    else record.drawn += 1;
    if (streakOpen && outcome.kind === 'won') record.streak += 1;
    else streakOpen = false;
  }
  return record;
}

/** One line on where two players stand, e.g. "You lead 2–1". */
export function headToHeadLine(record: MatchRecord, opponentName: string): string {
  if (record.played === 0) return 'No matches yet';
  if (record.won > record.lost) return `You lead ${record.won}–${record.lost}`;
  if (record.lost > record.won) return `${opponentName} leads ${record.lost}–${record.won}`;
  return `Level at ${record.won}–${record.lost}`;
}
