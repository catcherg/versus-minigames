// Unit tests for the settle loop and the stake guardrail, with a scripted database: each SQL
// function answers from a list, and every call is recorded.
import { assert, assertEquals, assertRejects } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../app.ts';
import type { AppDeps } from '../deps.ts';
import { ApiFailure } from '../errors.ts';
import { devTap, GAMES } from '../../_shared/game-core.ts';
import { fakeDeps, recordingPush } from '../testing/fakes.ts';
import type { PlayerContext } from './match-context.ts';
import { afterRoundEnd, roundIsOver, trySettle } from './match-engine.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const M = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

type Answer = { data?: unknown; error?: { code: string; message: string } };
type Call = { fn: string; args: Record<string, unknown> };

/** A database whose SQL functions answer from a script and whose tables hold fixed rows. */
function scripted(script: Record<string, Answer[]>, tables: Record<string, unknown> = {}) {
  const calls: Call[] = [];
  const admin = {
    rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args });
      const next = script[fn]?.shift();
      if (!next) throw new Error(`unexpected call to ${fn}`);
      return Promise.resolve({ data: next.data ?? null, error: next.error ?? null });
    },
    from(table: string) {
      const result = { data: tables[table] ?? null, error: null };
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        maybeSingle: () => Promise.resolve(result),
        then: (resolve: (value: typeof result) => unknown) => resolve(result),
      };
      return query;
    },
  } as unknown as SupabaseClient;
  const push = recordingPush();
  const deps: AppDeps = fakeDeps({ admin, push });
  const named = (fn: string) => calls.filter((c) => c.fn === fn);
  return { deps, calls, push, named };
}

type SeatOpts = { status?: string; taps?: number | null; rating?: number; ratedGames?: number };
const seat = (userId: string, o: SeatOpts = {}) => {
  const taps = o.taps === undefined ? 0 : o.taps;
  return {
    user_id: userId,
    status: o.status ?? 'finished',
    state: taps === null ? null : { taps, lastTapMs: null },
    score: taps,
    rating: o.rating ?? 1200,
    rated_games: o.ratedGames ?? 0,
  };
};
const context = (a: SeatOpts = {}, b: SeatOpts = {}, status = 'active'): Answer => ({
  data: {
    status,
    game_id: 'dev_tap',
    stake: 50,
    challenger_id: A,
    opponent_id: B,
    config: { windowMs: 5000, minIntervalMs: 40 },
    players: [seat(A, a), seat(B, b)],
  },
});
const stale: Answer = { error: { code: 'P0001', message: 'rating_stale' } };

Deno.test('trySettle pays the higher score and sends one settled push', async () => {
  const db = scripted({
    settle_context: [context({ taps: 4 }, { taps: 2 })],
    settle_match: [{ data: true }],
  });
  assertEquals(await trySettle(db.deps, M), 'settled');
  assertEquals(db.named('settle_match')[0].args, {
    p_match_id: M,
    p_winner_id: A,
    p_result: { scores: { [A]: 4, [B]: 2 }, reason: 'score' },
    p_ratings: [
      { user_id: A, before: 1200, after: 1220 },
      { user_id: B, before: 1200, after: 1180 },
    ],
  });
  assertEquals(db.push.calls.length, 1);
  assertEquals(db.push.calls[0].userIds, [A, B]);
  assertEquals(db.push.calls[0].notification.data.url, `/match/${M}/results`);
});

Deno.test('trySettle reads again and retries when a rating went stale', async () => {
  const db = scripted({
    settle_context: [
      context({ taps: 4 }, { taps: 2 }),
      context({ taps: 4, rating: 1240, ratedGames: 1 }, { taps: 2 }),
    ],
    settle_match: [stale, { data: true }],
  });
  assertEquals(await trySettle(db.deps, M), 'settled');
  assertEquals(db.named('settle_context').length, 2);
  assertEquals(db.named('settle_match').length, 2);
  const ratings = db.named('settle_match')[1].args.p_ratings as { before: number }[];
  assertEquals(ratings[0].before, 1240, 'the retry uses the rating it read again');
  assertEquals(db.push.calls.length, 1);
});

Deno.test('trySettle gives up as internal after three stale ratings', async () => {
  const one = () => context({ taps: 4 }, { taps: 2 });
  const db = scripted({
    settle_context: [one(), one(), one()],
    settle_match: [stale, stale, stale],
  });
  const err = await assertRejects(() => trySettle(db.deps, M), ApiFailure);
  assertEquals(err.code, 'internal');
  assertEquals(db.named('settle_match').length, 3);
  assertEquals(db.push.calls.length, 0);
});

Deno.test('trySettle sends no push when another request settled first', async () => {
  const db = scripted({
    settle_context: [context({ taps: 4 }, { taps: 2 })],
    settle_match: [{ data: false }],
  });
  assertEquals(await trySettle(db.deps, M), 'settled');
  assertEquals(db.push.calls.length, 0);
});

Deno.test('trySettle writes nothing while a player still has to play', async () => {
  for (const other of ['waiting', 'playing']) {
    const db = scripted({ settle_context: [context({ taps: 4 }, { status: other, taps: null })] });
    assertEquals(await trySettle(db.deps, M), 'active');
    assertEquals(
      db.calls.map((c) => c.fn),
      ['settle_context'],
    );
    assertEquals(db.push.calls.length, 0);
  }
});

Deno.test('trySettle does nothing for a match that is not active', async () => {
  for (const status of ['settled', 'void']) {
    const db = scripted({ settle_context: [context({}, {}, status)] });
    assertEquals(await trySettle(db.deps, M), status);
    assertEquals(db.calls.length, 1);
  }
  const unknown = scripted({ settle_context: [{ data: null }] });
  const err = await assertRejects(() => trySettle(unknown.deps, M), ApiFailure);
  assertEquals(err.code, 'match_not_found');
});

Deno.test('trySettle: a draw has no winner and rates both at half a point', async () => {
  const db = scripted({
    settle_context: [
      context({ taps: 3, rating: 1000, ratedGames: 20 }, { taps: 3, rating: 1400, ratedGames: 20 }),
    ],
    settle_match: [{ data: true }],
  });
  assertEquals(await trySettle(db.deps, M), 'settled');
  const args = db.named('settle_match')[0].args;
  assertEquals(args.p_winner_id, null);
  assertEquals(args.p_result, { scores: { [A]: 3, [B]: 3 }, reason: 'draw' });
  // Expected scores 0.09 and 0.91, K = 20: the lower-rated player gains 8, the higher loses 8.
  assertEquals(args.p_ratings, [
    { user_id: A, before: 1000, after: 1008 },
    { user_id: B, before: 1400, after: 1392 },
  ]);
});

Deno.test('trySettle: a forfeit gives the match to the other player', async () => {
  const db = scripted({
    settle_context: [
      context({ status: 'forfeited', taps: null }, { status: 'waiting', taps: null }),
    ],
    settle_match: [{ data: true }],
  });
  assertEquals(await trySettle(db.deps, M), 'settled');
  const args = db.named('settle_match')[0].args;
  assertEquals(args.p_winner_id, B);
  assertEquals(args.p_result, { scores: { [A]: null, [B]: null }, reason: 'forfeit' });
});

Deno.test('trySettle: both forfeited is a void refund, pushed once', async () => {
  const both = () =>
    context({ status: 'forfeited', taps: null }, { status: 'forfeited', taps: null });
  const first = scripted({ settle_context: [both()], refund_match: [{ data: true }] });
  assertEquals(await trySettle(first.deps, M), 'void');
  assertEquals(first.named('refund_match')[0].args, { p_match_id: M, p_new_status: 'void' });
  assertEquals(first.named('settle_match').length, 0);
  assertEquals(first.push.calls.length, 1);

  const second = scripted({ settle_context: [both()], refund_match: [{ data: false }] });
  assertEquals(await trySettle(second.deps, M), 'void');
  assertEquals(second.push.calls.length, 0);
});

Deno.test('trySettle passes no ratings for an unrated game', async () => {
  const db = scripted({
    settle_context: [context({ taps: 4 }, { taps: 2 })],
    settle_match: [{ data: true }],
  });
  const deps = { ...db.deps, games: { dev_tap: { module: GAMES.dev_tap!.module, rated: false } } };
  assertEquals(await trySettle(deps, M), 'settled');
  assertEquals(db.named('settle_match')[0].args.p_ratings, null);
});

Deno.test('trySettle hides a database refusal and a failed push never fails it', async () => {
  const refused = scripted({
    settle_context: [context({ taps: 4 }, { taps: 2 })],
    settle_match: [
      { error: { code: 'P0001', message: 'settle_match: escrow holds 50, expected 100' } },
    ],
  });
  const err = await assertRejects(() => trySettle(refused.deps, M), ApiFailure);
  assertEquals([err.code, err.message], ['internal', 'internal error']);

  const db = scripted({
    settle_context: [context({ taps: 4 }, { taps: 2 })],
    settle_match: [{ data: true }],
  });
  const deps = {
    ...db.deps,
    push: { notifyUsers: () => Promise.reject(new Error('push service down')) },
  };
  assertEquals(await trySettle(deps, M), 'settled');
});

Deno.test('afterRoundEnd tells the other player it is their turn, without a score', async () => {
  const db = scripted(
    { settle_context: [context({ taps: 4 }, { status: 'waiting', taps: null })] },
    { profiles: { username: 'alice' } },
  );
  assertEquals(await afterRoundEnd(db.deps, M, A), 'active');
  assertEquals(db.push.calls.length, 1);
  assertEquals(db.push.calls[0].userIds, [B]);
  assertEquals(db.push.calls[0].notification, {
    title: 'Your turn',
    body: '@alice has played their round',
    data: { url: `/match/${M}` },
  });
});

const playing: PlayerContext = {
  gameId: 'dev_tap',
  matchStatus: 'active',
  playerStatus: 'playing',
  state: { taps: 0, lastTapMs: null },
  nextSeq: 0,
  score: 0,
  config: { windowMs: 5000, minIntervalMs: 40 },
  elapsedMs: 100,
  startedAt: 'x',
  deadlineAt: 'y',
  pastDeadline: false,
  serverNow: 'z',
};

Deno.test('roundIsOver follows the server clock and the game', () => {
  assertEquals(roundIsOver(playing, devTap as never), false);
  assertEquals(roundIsOver({ ...playing, elapsedMs: 4_999 }, devTap as never), false);
  assertEquals(roundIsOver({ ...playing, elapsedMs: 5_000 }, devTap as never), true);
  assertEquals(roundIsOver({ ...playing, pastDeadline: true }, devTap as never), true);
  // The countdown is still running: not over, whatever the game would say.
  assertEquals(roundIsOver({ ...playing, elapsedMs: -200 }, devTap as never), false);
  for (const other of [
    { playerStatus: 'waiting' as const, elapsedMs: null },
    { playerStatus: 'finished' as const, elapsedMs: 9_000 },
    { playerStatus: 'forfeited' as const, elapsedMs: 9_000 },
    { matchStatus: 'settled' as const, elapsedMs: 9_000 },
  ]) {
    assertEquals(roundIsOver({ ...playing, ...other }, devTap as never), false);
  }
});

// ---- the stake guardrail in the routes (ROADMAP §10.2-B). Integration tests cannot write
// ratings, so the ratings table is scripted here.

const GAME_ROW = { id: 'dev_tap', name: 'Tap Race', enabled: true, min_stake: 10, max_stake: 500 };
const rated = (a: number, b: number) => [
  { user_id: A, rating: a, rated_games: 30 },
  { user_id: B, rating: b, rated_games: 30 },
];

function appWith(db: ReturnType<typeof scripted>, userId: string) {
  return createApp({ ...db.deps, verifyAccessToken: () => Promise.resolve(userId) });
}
const post = (app: ReturnType<typeof createApp>, path: string, body: unknown) =>
  app.request(path, {
    method: 'POST',
    headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

Deno.test('POST /challenges: a 300 gap needs an explicit confirmation', async () => {
  const tables = { games: GAME_ROW, ratings: rated(1200, 1500), profiles: { username: 'alice' } };
  const body = { opponentId: B, gameId: 'dev_tap', stake: 200 };

  const refused = scripted({}, tables);
  const res = await post(appWith(refused, A), '/api/challenges', body);
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error.code, 'guardrail_confirmation_required');
  assertEquals(refused.calls.length, 0, 'nothing is written');

  for (const notYes of [false, undefined]) {
    const db = scripted({}, tables);
    const again = await post(appWith(db, A), '/api/challenges', {
      ...body,
      confirmGuardrail: notYes,
    });
    assertEquals(again.status, 409);
    await again.body?.cancel();
  }

  const confirmed = scripted({ create_challenge: [{ data: M }] }, tables);
  const ok = await post(appWith(confirmed, A), '/api/challenges', {
    ...body,
    confirmGuardrail: true,
  });
  assertEquals(ok.status, 200);
  assertEquals(await ok.json(), { matchId: M });
  assertEquals(confirmed.calls, [
    {
      fn: 'create_challenge',
      args: { p_challenger: A, p_opponent: B, p_game_id: 'dev_tap', p_stake: 200 },
    },
  ]);
});

Deno.test('POST /challenges: under a 300 gap no confirmation is asked', async () => {
  const db = scripted(
    { create_challenge: [{ data: M }] },
    { games: GAME_ROW, ratings: rated(1200, 1499), profiles: { username: 'alice' } },
  );
  const res = await post(appWith(db, A), '/api/challenges', {
    opponentId: B,
    gameId: 'dev_tap',
    stake: 500,
  });
  assertEquals(res.status, 200);
  await res.body?.cancel();
});

Deno.test('POST /challenges: a 500 gap caps the stake at the minimum', async () => {
  const tables = { games: GAME_ROW, ratings: rated(1200, 1700), profiles: { username: 'alice' } };
  const send = (db: ReturnType<typeof scripted>, stake: number) =>
    post(appWith(db, A), '/api/challenges', {
      opponentId: B,
      gameId: 'dev_tap',
      stake,
      confirmGuardrail: true,
    });

  const over = scripted({}, tables);
  const res = await send(over, 15);
  assertEquals(res.status, 422);
  assertEquals((await res.json()).error.code, 'stake_over_limit');
  assertEquals(over.calls.length, 0);

  const atMin = scripted({ create_challenge: [{ data: M }] }, tables);
  const ok = await send(atMin, 10);
  assertEquals(ok.status, 200);
  await ok.body?.cancel();
  assertEquals(atMin.named('create_challenge')[0].args.p_stake, 10);
});

Deno.test(
  'POST /challenges/:id/respond: accepting across a 300 gap needs confirmation too',
  async () => {
    const tables = {
      games: GAME_ROW,
      ratings: rated(1500, 1200),
      matches: { game_id: 'dev_tap', challenger_id: A, opponent_id: B },
      profiles: { username: 'bob' },
    };
    const path = `/api/challenges/${M}/respond`;

    const refused = scripted({}, tables);
    const res = await post(appWith(refused, B), path, { accept: true });
    assertEquals(res.status, 409);
    assertEquals((await res.json()).error.code, 'guardrail_confirmation_required');
    assertEquals(refused.calls.length, 0);

    const confirmed = scripted({ respond_challenge: [{ data: 'active' }] }, tables);
    const ok = await post(appWith(confirmed, B), path, { accept: true, confirmGuardrail: true });
    assertEquals(ok.status, 200);
    assertEquals(await ok.json(), { matchId: M, status: 'active' });
    const args = confirmed.named('respond_challenge')[0].args;
    assertEquals([args.p_match_id, args.p_user_id, args.p_accept], [M, B, true]);
    assert(/^[0-9a-f]{32}$/.test(args.p_seed as string), 'a fresh 16-byte seed');
    assertEquals(args.p_config, { windowMs: 5000, minIntervalMs: 40 });

    // Declining never needs a confirmation.
    const declined = scripted({ respond_challenge: [{ data: 'declined' }] }, tables);
    const no = await post(appWith(declined, B), path, { accept: false });
    assertEquals(no.status, 200);
    assertEquals(await no.json(), { matchId: M, status: 'declined' });
  },
);
