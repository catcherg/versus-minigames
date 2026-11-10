// Pure module (no React Native imports): how a match row reads for the signed-in user.
import type { MatchResult } from '@/api/types';

export type MatchRow = {
  id: string;
  game_id: string;
  status: 'pending' | 'declined' | 'cancelled' | 'expired' | 'active' | 'settled' | 'void';
  challenger_id: string;
  opponent_id: string;
  stake: number;
  winner_id: string | null;
  result: MatchResult | null;
  created_at: string;
};

export const otherPlayer = (m: MatchRow, myId: string): string =>
  m.challenger_id === myId ? m.opponent_id : m.challenger_id;

export type Outcome = {
  kind: 'won' | 'lost' | 'draw';
  myScore: number;
  theirScore: number;
  /** Net coins for me: +(payout − stake), −stake, or 0 for a draw. */
  coinChange: number;
  pot: number;
  fee: number;
};

/** What a settled match meant for me. Every number comes from the server's `result`. */
export function outcomeFor(m: MatchRow, myId: string): Outcome | null {
  if (m.status !== 'settled' || !m.result) return null;
  const { scores, pot, fee, winner_receives: winnerReceives } = m.result;
  const kind = m.winner_id === null ? 'draw' : m.winner_id === myId ? 'won' : 'lost';
  return {
    kind,
    myScore: scores[myId] ?? 0,
    theirScore: scores[otherPlayer(m, myId)] ?? 0,
    coinChange: kind === 'won' ? winnerReceives - m.stake : kind === 'lost' ? -m.stake : 0,
    pot,
    fee: kind === 'draw' ? 0 : fee,
  };
}

export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
