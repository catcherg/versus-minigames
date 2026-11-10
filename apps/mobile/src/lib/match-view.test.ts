import { describe, expect, it } from 'vitest';

import { type MatchRow, outcomeFor, signed } from './match-view';

const base: MatchRow = {
  id: 'm',
  game_id: 'dev_tap',
  status: 'settled',
  challenger_id: 'ava',
  opponent_id: 'ben',
  stake: 50,
  winner_id: 'ava',
  result: { scores: { ava: 30, ben: 12 }, pot: 100, fee: 10, winner_receives: 90 },
  created_at: '',
};

describe('outcomeFor', () => {
  it('winner nets +40 and loser −50 at a 50-coin stake', () => {
    expect(outcomeFor(base, 'ava')).toMatchObject({ kind: 'won', coinChange: 40, myScore: 30 });
    expect(outcomeFor(base, 'ben')).toMatchObject({ kind: 'lost', coinChange: -50, myScore: 12 });
  });
  it('a draw changes nothing and has no fee', () => {
    const draw = { ...base, winner_id: null };
    expect(outcomeFor(draw, 'ava')).toMatchObject({ kind: 'draw', coinChange: 0, fee: 0 });
  });
  it('is null until the match is settled', () => {
    expect(outcomeFor({ ...base, status: 'active', result: null }, 'ava')).toBeNull();
  });
  it('formats signed coin changes', () => {
    expect([signed(40), signed(-50), signed(0)]).toEqual(['+40', '−50', '0']);
  });
});
