import { assertEquals, assertThrows } from '@std/assert';
import { ApiFailure } from '../errors.ts';
import { parsePlayerContext, parseSettleContext, toMatchView } from './match-context.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const M = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const T = '2026-11-11T12:00:00+00:00';

const playing = {
  game_id: 'dev_tap',
  match_status: 'active',
  play_by: T,
  player_status: 'playing',
  state: { taps: 2, lastTapMs: 300 },
  next_seq: 2,
  score: 2,
  config: { windowMs: 5000, minIntervalMs: 40 },
  elapsed_ms: 412,
  started_at: T,
  deadline_at: T,
  past_deadline: false,
  server_now: T,
};

const codeOf = (fn: () => unknown) => assertThrows(fn, ApiFailure).code;

Deno.test('parsePlayerContext reads a round in play', () => {
  assertEquals(parsePlayerContext(playing), {
    gameId: 'dev_tap',
    matchStatus: 'active',
    playerStatus: 'playing',
    state: { taps: 2, lastTapMs: 300 },
    nextSeq: 2,
    score: 2,
    config: { windowMs: 5000, minIntervalMs: 40 },
    elapsedMs: 412,
    startedAt: T,
    deadlineAt: T,
    pastDeadline: false,
    serverNow: T,
  });
});

Deno.test('parsePlayerContext reads a pending match: no player row yet', () => {
  const ctx = parsePlayerContext({
    ...playing,
    match_status: 'pending',
    play_by: null,
    player_status: null,
    state: null,
    next_seq: null,
    score: null,
    config: null,
    elapsed_ms: null,
    started_at: null,
    deadline_at: null,
  });
  assertEquals(ctx.playerStatus, null);
  assertEquals(ctx.nextSeq, 0);
  assertEquals(ctx.score, 0);
  assertEquals(ctx.elapsedMs, null);
  assertEquals(ctx.startedAt, null);
});

Deno.test('parsePlayerContext keeps a negative elapsed time (the countdown)', () => {
  assertEquals(parsePlayerContext({ ...playing, elapsed_ms: -2400 }).elapsedMs, -2400);
});

Deno.test('parsePlayerContext refuses anything malformed as internal', () => {
  const { game_id: _g, ...noGame } = playing;
  const bad: unknown[] = [
    null,
    'x',
    [],
    noGame,
    { ...playing, match_status: 'paused' },
    { ...playing, player_status: 'winning' },
    { ...playing, next_seq: '2' },
    { ...playing, next_seq: -1 },
    { ...playing, score: 1.5 },
    { ...playing, elapsed_ms: 'soon' },
    { ...playing, past_deadline: 'no' },
    { ...playing, server_now: null },
  ];
  for (const data of bad)
    assertEquals(
      codeOf(() => parsePlayerContext(data)),
      'internal',
    );
});

const seat = (user_id: string, score: number | null) => ({
  user_id,
  status: 'finished',
  state: { taps: score },
  score,
  rating: 1200,
  rated_games: 0,
});
const settle = {
  status: 'active',
  game_id: 'dev_tap',
  stake: 50,
  challenger_id: A,
  opponent_id: B,
  config: { windowMs: 5000 },
  // The database returns the players in no particular order.
  players: [seat(B, 2), seat(A, 4)],
};

Deno.test('parseSettleContext sorts the players into challenger and opponent', () => {
  const ctx = parseSettleContext(settle);
  assertEquals(ctx.status, 'active');
  assertEquals(ctx.stake, 50);
  assertEquals(ctx.challenger, {
    userId: A,
    status: 'finished',
    state: { taps: 4 },
    score: 4,
    rating: 1200,
    ratedGames: 0,
  });
  assertEquals(ctx.opponent?.userId, B);
  assertEquals(ctx.opponent?.score, 2);
});

Deno.test('parseSettleContext reads a pending match, which has no players', () => {
  const ctx = parseSettleContext({ ...settle, status: 'pending', config: null, players: null });
  assertEquals(ctx.status, 'pending');
  assertEquals(ctx.challenger, null);
  assertEquals(ctx.opponent, null);
});

Deno.test(
  'parseSettleContext: null is an unknown match, anything else malformed is internal',
  () => {
    assertEquals(
      codeOf(() => parseSettleContext(null)),
      'match_not_found',
    );
    const bad: unknown[] = [
      'x',
      { ...settle, status: 'done' },
      { ...settle, stake: '50' },
      { ...settle, challenger_id: 7 },
      { ...settle, players: [seat(A, 4)] },
      { ...settle, players: [seat(A, 4), seat(A, 2)] },
      { ...settle, players: [seat(A, 4), seat('33333333-3333-4333-8333-333333333333', 2)] },
      { ...settle, players: [seat(A, 4), { ...seat(B, 2), rating: null }] },
      { ...settle, players: [seat(A, 4), { ...seat(B, 2), status: 'winning' }] },
      { ...settle, players: null },
    ];
    for (const data of bad)
      assertEquals(
        codeOf(() => parseSettleContext(data)),
        'internal',
      );
  },
);

const view = {
  id: M,
  game_id: 'dev_tap',
  origin: 'challenge',
  play_mode: 'async',
  status: 'settled',
  stake: 50,
  rules_version: 1,
  challenger_id: A,
  opponent_id: B,
  respond_by: T,
  play_by: T,
  live_start_at: null,
  winner_id: A,
  result: {
    scores: { [A]: 4, [B]: 2 },
    reason: 'score',
    pot: 100,
    fee: 10,
    winner_receives: 90,
  },
  created_at: T,
  responded_at: T,
  settled_at: T,
  server_now: T,
  me: {
    user_id: A,
    status: 'finished',
    score: 4,
    started_at: T,
    deadline_at: T,
    finished_at: T,
    rating_before: 1200,
    rating_after: 1220,
  },
  opponent: {
    user_id: B,
    status: 'finished',
    score: 2,
    started_at: T,
    finished_at: T,
    rating_before: 1200,
    rating_after: 1180,
  },
};

Deno.test('toMatchView turns the SQL view into the contract type', () => {
  assertEquals(toMatchView(view), {
    id: M,
    gameId: 'dev_tap',
    origin: 'challenge',
    playMode: 'async',
    status: 'settled',
    stake: 50,
    rulesVersion: 1,
    challengerId: A,
    opponentId: B,
    respondBy: T,
    playBy: T,
    winnerId: A,
    result: { scores: { [A]: 4, [B]: 2 }, reason: 'score', pot: 100, fee: 10, winnerReceives: 90 },
    createdAt: T,
    settledAt: T,
    serverNow: T,
    me: {
      userId: A,
      status: 'finished',
      score: 4,
      startedAt: T,
      finishedAt: T,
      ratingBefore: 1200,
      ratingAfter: 1220,
      deadlineAt: T,
    },
    opponent: {
      userId: B,
      status: 'finished',
      score: 2,
      startedAt: T,
      finishedAt: T,
      ratingBefore: 1200,
      ratingAfter: 1180,
    },
  });
});

Deno.test('toMatchView reads a pending match and a draw', () => {
  const none = {
    status: null,
    score: null,
    started_at: null,
    finished_at: null,
    rating_before: null,
    rating_after: null,
  };
  const pending = toMatchView({
    ...view,
    status: 'pending',
    play_by: null,
    winner_id: null,
    result: null,
    settled_at: null,
    me: { user_id: A, ...none, deadline_at: null },
    opponent: { user_id: B, ...none },
  });
  assertEquals(pending.me.status, null);
  assertEquals(pending.result, null);
  const draw = toMatchView({
    ...view,
    winner_id: null,
    result: { scores: { [A]: 3, [B]: 3 }, reason: 'draw', pot: 100, fee: 0 },
  });
  assertEquals(draw.result?.winnerReceives, null);
  assertEquals(draw.result?.fee, 0);
});

Deno.test('toMatchView never copies a key it does not know', () => {
  const out = toMatchView({
    ...view,
    seed: 'secret-seed',
    config: { answers: [1, 2] },
    me: { ...view.me, state: { taps: 4 } },
    opponent: { ...view.opponent, state: { taps: 2 }, deadline_at: T },
    result: { ...view.result, seed: 'secret-seed' },
  });
  const text = JSON.stringify(out);
  for (const hidden of ['seed', 'secret', 'config', 'answers', 'state']) {
    assertEquals(text.includes(hidden), false, hidden);
  }
  assertEquals('deadlineAt' in out.opponent, false);
});

Deno.test('toMatchView refuses anything malformed as internal', () => {
  const bad: unknown[] = [
    null,
    { ...view, status: 'done' },
    { ...view, stake: null },
    { ...view, me: null },
    { ...view, opponent: { ...view.opponent, score: 'two' } },
    { ...view, result: { ...view.result, reason: 'luck' } },
    { ...view, result: { ...view.result, scores: { [A]: 'four' } } },
    { ...view, origin: 'gift' },
  ];
  for (const data of bad)
    assertEquals(
      codeOf(() => toMatchView(data)),
      'internal',
    );
});
