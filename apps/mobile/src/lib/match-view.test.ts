import { describe, expect, it } from 'vitest';

import type { MatchView } from '@/api/types';

import {
  challengeErrorMessage,
  homeSections,
  matchRoute,
  outcomeFor,
  stakeRange,
  statusLine,
  toMatchView,
} from './match-view';

const ME = '11111111-1111-4111-8111-111111111111';
const THEM = '22222222-2222-4222-8222-222222222222';
const T = '2026-11-11T14:39:54.506166+00:00';

// What get_match_view() returned for the settled match of the Phase 3 PR 4 smoke test.
const settledRow = {
  id: '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b',
  game_id: 'dev_tap',
  origin: 'challenge',
  play_mode: 'async',
  status: 'settled',
  stake: 50,
  rules_version: 1,
  challenger_id: ME,
  opponent_id: THEM,
  respond_by: '2026-11-12T14:39:54.506166+00:00',
  play_by: '2026-11-12T14:39:54.543678+00:00',
  live_start_at: null,
  winner_id: ME,
  result: {
    scores: { [ME]: 5, [THEM]: 3 },
    reason: 'score',
    pot: 100,
    fee: 10,
    winner_receives: 90,
  },
  created_at: T,
  responded_at: '2026-11-11T14:39:54.543678+00:00',
  settled_at: '2026-11-11T14:40:08.166847+00:00',
  server_now: '2026-11-11T14:40:08.192532+00:00',
  me: {
    user_id: ME,
    status: 'finished',
    score: 5,
    started_at: '2026-11-11T14:39:57.571543+00:00',
    deadline_at: '2026-11-11T14:40:07.571543+00:00',
    finished_at: '2026-11-11T14:40:07.571543+00:00',
    rating_before: 1200,
    rating_after: 1220,
  },
  opponent: {
    user_id: THEM,
    status: 'finished',
    score: 3,
    started_at: '2026-11-11T14:40:01.49846+00:00',
    finished_at: '2026-11-11T14:40:08.158886+00:00',
    rating_before: 1200,
    rating_after: 1180,
  },
};

const settled = toMatchView(settledRow) as MatchView;
const settledResult = settled.result as NonNullable<MatchView['result']>;

/** A view built from the settled one. `asChallenger: false` swaps who sent the challenge. */
function view(overrides: Partial<MatchView> = {}, asChallenger = true): MatchView {
  return {
    ...settled,
    challengerId: asChallenger ? ME : THEM,
    opponentId: asChallenger ? THEM : ME,
    ...overrides,
  };
}
const seat = (status: MatchView['me']['status']) => ({ ...settled.me, status });
const pending = (o: Partial<MatchView> = {}, asChallenger = true) =>
  view(
    {
      status: 'pending',
      playBy: null,
      winnerId: null,
      result: null,
      settledAt: null,
      me: { ...seat(null), score: null, ratingBefore: null, ratingAfter: null },
      opponent: {
        ...settled.opponent,
        status: null,
        score: null,
        ratingBefore: null,
        ratingAfter: null,
      },
      ...o,
    },
    asChallenger,
  );
const active = (mine: MatchView['me']['status'], o: Partial<MatchView> = {}) =>
  view({
    status: 'active',
    winnerId: null,
    result: null,
    settledAt: null,
    me: { ...seat(mine), ratingBefore: null, ratingAfter: null },
    ...o,
  });

describe('toMatchView', () => {
  it('maps every field of a real view', () => {
    expect(settled).toEqual({
      id: settledRow.id,
      gameId: 'dev_tap',
      origin: 'challenge',
      playMode: 'async',
      status: 'settled',
      stake: 50,
      rulesVersion: 1,
      challengerId: ME,
      opponentId: THEM,
      respondBy: settledRow.respond_by,
      playBy: settledRow.play_by,
      winnerId: ME,
      result: {
        scores: { [ME]: 5, [THEM]: 3 },
        reason: 'score',
        pot: 100,
        fee: 10,
        winnerReceives: 90,
      },
      createdAt: T,
      settledAt: settledRow.settled_at,
      serverNow: settledRow.server_now,
      me: {
        userId: ME,
        status: 'finished',
        score: 5,
        startedAt: settledRow.me.started_at,
        finishedAt: settledRow.me.finished_at,
        ratingBefore: 1200,
        ratingAfter: 1220,
        deadlineAt: settledRow.me.deadline_at,
      },
      opponent: {
        userId: THEM,
        status: 'finished',
        score: 3,
        startedAt: settledRow.opponent.started_at,
        finishedAt: settledRow.opponent.finished_at,
        ratingBefore: 1200,
        ratingAfter: 1180,
      },
    });
  });

  it('reads a pending match and a draw', () => {
    const none = {
      status: null,
      score: null,
      started_at: null,
      finished_at: null,
      rating_before: null,
      rating_after: null,
    };
    const p = toMatchView({
      ...settledRow,
      status: 'pending',
      play_by: null,
      winner_id: null,
      result: null,
      settled_at: null,
      me: { user_id: ME, ...none, deadline_at: null },
      opponent: { user_id: THEM, ...none },
    });
    expect(p?.status).toBe('pending');
    expect(p?.me.status).toBeNull();
    expect(p?.result).toBeNull();
    const draw = toMatchView({
      ...settledRow,
      winner_id: null,
      result: { scores: { [ME]: 2, [THEM]: 2 }, reason: 'draw', pot: 100, fee: 0 },
    });
    expect(draw?.result).toEqual({
      scores: { [ME]: 2, [THEM]: 2 },
      reason: 'draw',
      pot: 100,
      fee: 0,
      winnerReceives: null,
    });
  });

  it('returns null for anything that is not a view', () => {
    const bad: unknown[] = [
      null,
      undefined,
      {},
      'x',
      [],
      { ...settledRow, status: 'done' },
      { ...settledRow, stake: '50' },
      { ...settledRow, me: null },
      { ...settledRow, opponent: { ...settledRow.opponent, score: 'three' } },
      { ...settledRow, result: { ...settledRow.result, reason: 'luck' } },
    ];
    for (const row of bad) expect(toMatchView(row), JSON.stringify(row)?.slice(0, 40)).toBeNull();
  });

  it('copies nothing it does not know', () => {
    const out = toMatchView({
      ...settledRow,
      seed: 'secret',
      me: { ...settledRow.me, state: { taps: 5 } },
    });
    expect(JSON.stringify(out)).not.toMatch(/secret|state/);
  });
});

describe('homeSections', () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

  it('puts each match in exactly one section', () => {
    const views = [
      pending({ id: id(1) }, false), // they challenged me
      pending({ id: id(2) }, true), // I challenged them
      active('waiting', { id: id(3) }),
      active('playing', { id: id(4) }),
      active('finished', { id: id(5) }),
      view({ id: id(6) }),
      view({ id: id(7), status: 'void', winnerId: null, result: null }),
      pending({ id: id(8), status: 'declined' }),
      pending({ id: id(9), status: 'cancelled' }),
      pending({ id: id(10), status: 'expired' }, false),
    ];
    const s = homeSections(views);
    expect(s.incoming.map((v) => v.id)).toEqual([id(1)]);
    expect(s.yourTurn.map((v) => v.id)).toEqual([id(3), id(4)]);
    expect(s.waiting.map((v) => v.id).sort()).toEqual([id(2), id(5)].sort());
    expect(s.recent.map((v) => v.id).sort()).toEqual([id(6), id(7), id(8), id(9), id(10)].sort());
    const all = [...s.incoming, ...s.yourTurn, ...s.waiting, ...s.recent];
    expect(all.length).toBe(views.length);
    expect(new Set(all.map((v) => v.id)).size).toBe(views.length);
  });

  it('orders incoming challenges by the soonest deadline', () => {
    const s = homeSections([
      pending({ id: id(1), respondBy: '2026-11-12T12:00:00+00:00' }, false),
      pending({ id: id(2), respondBy: '2026-11-12T08:00:00+00:00' }, false),
      pending({ id: id(3), respondBy: '2026-11-12T10:00:00+00:00' }, false),
    ]);
    expect(s.incoming.map((v) => v.id)).toEqual([id(2), id(3), id(1)]);
  });

  it('orders my turn by the soonest play-by time', () => {
    const s = homeSections([
      active('waiting', { id: id(1), playBy: '2026-11-13T12:00:00+00:00' }),
      active('waiting', { id: id(2), playBy: '2026-11-12T12:00:00+00:00' }),
    ]);
    expect(s.yourTurn.map((v) => v.id)).toEqual([id(2), id(1)]);
  });

  it('shows the 10 newest closed matches, newest first', () => {
    const views = Array.from({ length: 14 }, (_, i) =>
      view({
        id: id(i),
        settledAt: `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00+00:00`,
        createdAt: `2026-11-${String(i + 1).padStart(2, '0')}T09:00:00+00:00`,
      }),
    );
    const s = homeSections(views.reverse().concat());
    expect(s.recent.length).toBe(10);
    expect(s.recent[0]?.id).toBe(id(13));
    expect(s.recent[9]?.id).toBe(id(4));
  });

  it('is empty for no matches', () => {
    expect(homeSections([])).toEqual({ incoming: [], yourTurn: [], waiting: [], recent: [] });
  });
});

describe('matchRoute', () => {
  it('opens the challenge, the match or the results', () => {
    const id = settled.id;
    expect(matchRoute(pending())).toBe(`/challenge/${id}`);
    expect(matchRoute(pending({}, false))).toBe(`/challenge/${id}`);
    expect(matchRoute(active('waiting'))).toBe(`/match/${id}`);
    expect(matchRoute(active('playing'))).toBe(`/match/${id}`);
    expect(matchRoute(active('finished'))).toBe(`/match/${id}/results`);
    expect(matchRoute(active('forfeited'))).toBe(`/match/${id}/results`);
    expect(matchRoute(settled)).toBe(`/match/${id}/results`);
    for (const status of ['void', 'declined', 'cancelled', 'expired'] as const) {
      expect(matchRoute(pending({ status }))).toBe(`/match/${id}/results`);
    }
  });
});

describe('outcomeFor', () => {
  it('a 50-coin win is +40, from the server’s result', () => {
    expect(outcomeFor(settled)).toEqual({
      kind: 'won',
      myScore: 5,
      theirScore: 3,
      coinChange: 40,
      ratingChange: 20,
    });
  });

  it('uses winnerReceives from the result, not a fee worked out on the phone', () => {
    // If the server ever said the winner receives 95, the app shows +45: it never recomputes.
    const odd = view({ result: { ...settledResult, winnerReceives: 95, fee: 5 } });
    expect(outcomeFor(odd)?.coinChange).toBe(45);
  });

  it('a loss is minus the stake', () => {
    const lost = view({
      winnerId: THEM,
      me: { ...settled.me, score: 3, ratingAfter: 1180 },
      opponent: { ...settled.opponent, score: 5 },
    });
    expect(outcomeFor(lost)).toEqual({
      kind: 'lost',
      myScore: 3,
      theirScore: 5,
      coinChange: -50,
      ratingChange: -20,
    });
  });

  it('a draw and a void change no coins', () => {
    const draw = view({
      winnerId: null,
      result: { ...settledResult, reason: 'draw', fee: 0, winnerReceives: null },
    });
    expect(outcomeFor(draw)).toMatchObject({ kind: 'draw', coinChange: 0 });
    const voided = view({
      status: 'void',
      winnerId: null,
      result: null,
      me: { ...settled.me, score: null, ratingBefore: null, ratingAfter: null },
    });
    expect(outcomeFor(voided)).toEqual({
      kind: 'void',
      myScore: null,
      theirScore: 3,
      coinChange: 0,
      ratingChange: null,
    });
  });

  it('has no rating change when the game is unrated', () => {
    const unrated = view({ me: { ...settled.me, ratingBefore: null, ratingAfter: null } });
    expect(outcomeFor(unrated)?.ratingChange).toBeNull();
  });

  it('is null while a match is open, or was never played', () => {
    for (const v of [
      pending(),
      active('waiting'),
      active('finished'),
      pending({ status: 'declined' }),
      pending({ status: 'expired' }),
    ]) {
      expect(outcomeFor(v)).toBeNull();
    }
  });
});

describe('statusLine', () => {
  const at = (iso: string) => `<${iso.slice(11, 16)}>`;
  const line = (v: MatchView) => statusLine(v, 'bob', at);

  it('says what each open match is waiting for', () => {
    expect(line(pending({ respondBy: '2026-11-12T08:30:00+00:00' }, false))).toBe(
      'Wants to play · answer by <08:30>',
    );
    expect(line(pending())).toBe('Waiting for @bob to answer');
    expect(line(active('waiting', { playBy: '2026-11-12T09:15:00+00:00' }))).toBe(
      'Your turn · play by <09:15>',
    );
    expect(line(active('playing', { playBy: '2026-11-12T09:15:00+00:00' }))).toBe(
      'Your turn · play by <09:15>',
    );
    expect(line(active('finished'))).toBe('Waiting for @bob to play');
  });

  it('says how each closed match ended', () => {
    expect(line(settled)).toBe('Won +40');
    expect(line(view({ winnerId: THEM }))).toBe('Lost −50');
    expect(
      line(
        view({
          winnerId: null,
          result: { ...settledResult, reason: 'draw', winnerReceives: null },
        }),
      ),
    ).toBe('Draw');
    expect(line(view({ status: 'void', winnerId: null, result: null }))).toBe(
      'Void · stakes returned',
    );
    expect(line(pending({ status: 'declined' }))).toBe('Declined');
    expect(line(pending({ status: 'cancelled' }))).toBe('Cancelled');
    expect(line(pending({ status: 'expired' }))).toBe('Expired');
  });
});

describe('stakeRange', () => {
  const game = { minStake: 10, maxStake: 500 };

  it('runs from the game minimum to the lowest of the cap, the game maximum and the balance', () => {
    expect(stakeRange(game, 500, 1000)).toEqual({ min: 10, max: 500 });
    expect(stakeRange(game, 100, 1000)).toEqual({ min: 10, max: 100 });
    expect(stakeRange(game, 500, 137)).toEqual({ min: 10, max: 135 });
    expect(stakeRange(game, 10, 1000)).toEqual({ min: 10, max: 10 });
    expect(stakeRange({ minStake: 10, maxStake: 50 }, 100, 1000)).toEqual({ min: 10, max: 50 });
  });

  it('is null when the balance does not cover the minimum', () => {
    expect(stakeRange(game, 500, 9)).toBeNull();
    expect(stakeRange(game, 500, 0)).toBeNull();
    expect(stakeRange(game, 500, 10)).toEqual({ min: 10, max: 10 });
  });
});

describe('challengeErrorMessage', () => {
  it('has one plain line for each expected refusal', () => {
    expect(challengeErrorMessage('insufficient_funds')).toBe(
      "You don't have enough coins for this stake.",
    );
    for (const code of [
      'stake_over_limit',
      'not_friends',
      'game_not_available',
      'challenge_expired',
      'match_not_pending',
      'invalid_stake',
      'network',
    ] as const) {
      const text = challengeErrorMessage(code);
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toBe(challengeErrorMessage('internal'));
    }
  });

  it('never suggests a stake', () => {
    for (const code of ['stake_over_limit', 'insufficient_funds', 'invalid_stake'] as const) {
      expect(challengeErrorMessage(code)).not.toMatch(/try \d|stake \d|bet|more coins/i);
    }
  });
});
