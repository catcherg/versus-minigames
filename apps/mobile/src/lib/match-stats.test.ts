import { describe, expect, it } from 'vitest';

import type { MatchView } from '@/api/types';

import { headToHeadLine, matchRecord } from './match-stats';

const ME = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const CAT = '33333333-3333-4333-8333-333333333333';

let n = 0;
function match(over: {
  them?: string;
  status?: MatchView['status'];
  winner?: string | null;
  stake?: number;
  settledAt?: string;
}): MatchView {
  const them = over.them ?? BOB;
  const stake = over.stake ?? 10;
  const status = over.status ?? 'settled';
  const winner = over.winner === undefined ? ME : over.winner;
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    gameId: 'dev_tap',
    origin: 'challenge',
    playMode: 'async',
    status,
    stake,
    rulesVersion: 1,
    challengerId: ME,
    opponentId: them,
    respondBy: '2026-11-12T00:00:00Z',
    playBy: null,
    winnerId: status === 'settled' ? winner : null,
    result:
      status === 'settled'
        ? {
            scores: {},
            reason: winner === null ? 'draw' : 'score',
            pot: stake * 2,
            fee: winner === null ? 0 : (stake * 2) / 10,
            winnerReceives: winner === null ? null : stake * 2 - (stake * 2) / 10,
          }
        : null,
    createdAt: '2026-11-11T00:00:00Z',
    settledAt: status === 'settled' ? (over.settledAt ?? '2026-11-11T01:00:00Z') : null,
    serverNow: '2026-11-11T02:00:00Z',
    me: {
      userId: ME,
      status: 'finished',
      score: 1,
      startedAt: null,
      finishedAt: null,
      ratingBefore: null,
      ratingAfter: null,
      deadlineAt: null,
    },
    opponent: {
      userId: them,
      status: 'finished',
      score: 0,
      startedAt: null,
      finishedAt: null,
      ratingBefore: null,
      ratingAfter: null,
    },
  };
}

describe('matchRecord', () => {
  it('is all zeros with no matches', () => {
    expect(matchRecord([])).toEqual({ played: 0, won: 0, lost: 0, drawn: 0, coins: 0, streak: 0 });
  });

  it('counts settled matches only, and sums the coin change the server recorded', () => {
    const views = [
      match({ stake: 50 }), // won: +40
      match({ winner: BOB, stake: 10 }), // lost: −10
      match({ winner: null }), // draw: 0
      match({ status: 'void' }),
      match({ status: 'active' }),
      match({ status: 'declined' }),
    ];
    expect(matchRecord(views)).toMatchObject({ played: 3, won: 1, lost: 1, drawn: 1, coins: 30 });
  });

  it('can be limited to one opponent', () => {
    const views = [match({}), match({ them: CAT, winner: CAT }), match({ winner: BOB })];
    expect(matchRecord(views, BOB)).toMatchObject({ played: 2, won: 1, lost: 1 });
    expect(matchRecord(views, CAT)).toMatchObject({ played: 1, won: 0, lost: 1 });
  });

  it('gives the current run of wins as a streak, newest first, whatever the list order', () => {
    const views = [
      match({ winner: BOB, settledAt: '2026-11-11T01:00:00Z' }),
      match({ settledAt: '2026-11-11T03:00:00Z' }),
      match({ settledAt: '2026-11-11T02:00:00Z' }),
    ];
    expect(matchRecord(views).streak).toBe(2);
  });

  it('has no streak when the latest match was not a win', () => {
    const views = [
      match({ settledAt: '2026-11-11T01:00:00Z' }),
      match({ winner: null, settledAt: '2026-11-11T02:00:00Z' }),
    ];
    expect(matchRecord(views).streak).toBe(0);
  });
});

describe('headToHeadLine', () => {
  const rec = (won: number, lost: number, drawn = 0) => ({
    played: won + lost + drawn,
    won,
    lost,
    drawn,
    coins: 0,
    streak: 0,
  });

  it('says who leads, with the larger number first', () => {
    expect(headToHeadLine(rec(2, 1), 'Bob')).toBe('You lead 2–1');
    expect(headToHeadLine(rec(1, 3), 'Bob')).toBe('Bob leads 3–1');
  });

  it('says level when wins are equal', () => {
    expect(headToHeadLine(rec(1, 1), 'Bob')).toBe('Level at 1–1');
    expect(headToHeadLine(rec(0, 0, 2), 'Bob')).toBe('Level at 0–0');
  });

  it('says so when the two have not finished a match', () => {
    expect(headToHeadLine(rec(0, 0), 'Bob')).toBe('No matches yet');
  });
});
