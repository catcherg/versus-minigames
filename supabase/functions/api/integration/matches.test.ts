// Tasks 3.5 / 3.8: playing and settling a match through the API, against the local stack.
// The game is the real dev_tap with a short window (match-helpers.ts).
import { assert, assertEquals } from '@std/assert';
import type { MatchActionResponse } from '../contract.ts';
import { adminClient, call, LOOSE, readStack, userClient } from './stack.ts';
import {
  activeMatch,
  balanceOf,
  challenge,
  delay,
  expectError,
  FAST_UNRATED_GAMES,
  friendsPair,
  get,
  houseBalance,
  newUser,
  type Pair,
  playRound,
  pushLog,
  ratingOf,
  start,
  tap,
  view,
  WINDOW_MS,
} from './match-helpers.ts';

const stack = readStack();
const admin = adminClient(stack);
const path = (matchId: string, rest = '') => `/api/matches/${matchId}${rest}`;

const forfeit = (p: Pair, token: string, matchId: string) =>
  call(p.app, path(matchId, '/forfeit'), token, {});

async function settleTxns(matchId: string) {
  const res = await admin.from('ledger_txns').select('kind').eq('match_id', matchId);
  if (res.error) throw res.error;
  return res.data.map((t) => t.kind as string).sort();
}

Deno.test('matches: a 50-coin match pays the winner 90 and the house 10', LOOSE, async () => {
  const p = await friendsPair(stack);
  const house = await houseBalance(stack);
  const matchId = await activeMatch(p, 50);

  const afterA = await playRound(p, p.a, matchId, 4);
  assertEquals([afterA.status, afterA.me.status, afterA.me.score], ['active', 'finished', 4]);
  const afterB = await playRound(p, p.b, matchId, 2);

  assertEquals(afterB.status, 'settled');
  assertEquals(afterB.winnerId, p.a.id);
  assertEquals(afterB.result, {
    scores: { [p.a.id]: 4, [p.b.id]: 2 },
    reason: 'score',
    pot: 100,
    fee: 10,
    winnerReceives: 90,
  });
  assertEquals(await balanceOf(stack, p.a.id), 1040, 'the winner nets +40');
  assertEquals(await balanceOf(stack, p.b.id), 950, 'the loser nets −50');
  assertEquals(await houseBalance(stack), house + 10, 'the house gets 10');
  assertEquals((await admin.rpc('ledger_invariant')).data, 0);

  // Ratings: 1200 vs 1200, K = 40.
  assertEquals(await ratingOf(stack, p.a.id), { rating: 1220, rated_games: 1 });
  assertEquals(await ratingOf(stack, p.b.id), { rating: 1180, rated_games: 1 });
  assertEquals([afterB.me.ratingBefore, afterB.me.ratingAfter], [1200, 1180]);
  assertEquals([afterB.opponent.ratingBefore, afterB.opponent.ratingAfter], [1200, 1220]);
  const forA = await view(p, p.a, matchId);
  assertEquals([forA.me.ratingBefore, forA.me.ratingAfter, forA.opponent.score], [1200, 1220, 2]);
  assertEquals(forA.rulesVersion, 1);

  // Each player can read their own input log, and only their own.
  for (const [user, taps] of [
    [p.a, 4],
    [p.b, 2],
  ] as const) {
    const log = await userClient(stack, user.token)
      .from('match_actions')
      .select('seq, user_id')
      .eq('match_id', matchId)
      .order('seq');
    assertEquals(log.error, null);
    assertEquals(
      log.data?.map((r) => r.seq),
      Array.from({ length: taps }, (_, i) => i),
    );
    assert(log.data?.every((r) => r.user_id === user.id));
  }

  assertEquals(pushLog(p), [
    { to: [p.b.id], url: `/challenge/${matchId}`, title: 'New challenge' },
    { to: [p.a.id], url: `/match/${matchId}`, title: 'Challenge accepted' },
    { to: [p.b.id], url: `/match/${matchId}`, title: 'Your turn' },
    { to: [p.a.id, p.b.id].sort(), url: `/match/${matchId}/results`, title: 'Match finished' },
  ]);
  assertEquals(await settleTxns(matchId), ['settle', 'stake_lock', 'stake_lock']);
});

Deno.test('matches: the opponent’s score stays hidden until you have played', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  const afterA = await playRound(p, p.a, matchId, 3);
  assertEquals([afterA.opponent.status, afterA.opponent.score], ['waiting', null]);

  const before = await view(p, p.b, matchId);
  assertEquals([before.opponent.status, before.opponent.score], ['finished', null]);
  assertEquals(before.result, null);
  // The same redaction when the app reads the view straight from the database.
  const direct = await userClient(stack, p.b.token).rpc('get_match_view', { p_match_id: matchId });
  assertEquals(direct.error, null);
  assertEquals(direct.data.opponent.score, null);
  assertEquals(direct.data.opponent.status, 'finished');
  assertEquals(JSON.stringify(direct.data).includes('"state"'), false);

  await start(p, p.b, matchId);
  const during = await view(p, p.b, matchId);
  assertEquals([during.me.status, during.opponent.score], ['playing', null]);
  await delay(WINDOW_MS + 80);

  const afterB = await view(p, p.b, matchId);
  assertEquals([afterB.status, afterB.me.score, afterB.opponent.score], ['settled', 0, 3]);
  const forA = await view(p, p.a, matchId);
  assertEquals([forA.me.score, forA.opponent.score], [3, 0]);
});

Deno.test('matches: equal scores are a draw and both stakes come back', LOOSE, async () => {
  const p = await friendsPair(stack);
  const house = await houseBalance(stack);
  const matchId = await activeMatch(p);
  await playRound(p, p.a, matchId, 0);
  const done = await playRound(p, p.b, matchId, 0);
  assertEquals([done.status, done.winnerId], ['settled', null]);
  assertEquals(done.result, {
    scores: { [p.a.id]: 0, [p.b.id]: 0 },
    reason: 'draw',
    pot: 100,
    fee: 0,
    winnerReceives: null,
  });
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals(await balanceOf(stack, p.b.id), 1000);
  assertEquals(await houseBalance(stack), house, 'no fee on a draw');
  assertEquals(await ratingOf(stack, p.a.id), { rating: 1200, rated_games: 1 });
  assertEquals(await ratingOf(stack, p.b.id), { rating: 1200, rated_games: 1 });
  assertEquals(await settleTxns(matchId), ['refund', 'stake_lock', 'stake_lock']);
});

Deno.test('matches: a forfeit gives the match to the other player', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await playRound(p, p.a, matchId, 3);
  const res = await forfeit(p, p.b.token, matchId);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { matchStatus: 'settled' });
  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId, done.result?.reason], ['settled', p.a.id, 'forfeit']);
  assertEquals(done.opponent.status, 'forfeited');
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  assertEquals(await balanceOf(stack, p.b.id), 950);
  await expectError(await forfeit(p, p.b.token, matchId), 409, 'match_not_active');
});

Deno.test('matches: a forfeit ends the match even if the other has not played', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  const res = await forfeit(p, p.b.token, matchId);
  assertEquals(await res.json(), { matchStatus: 'settled' });
  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId, done.me.status], ['settled', p.a.id, 'waiting']);
  assertEquals(done.result?.scores, { [p.a.id]: null, [p.b.id]: null });
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  await expectError(
    await call(p.app, path(matchId, '/start'), p.a.token, {}),
    409,
    'match_not_active',
  );
  // The winner cannot forfeit a match that is over.
  await expectError(await forfeit(p, p.a.token, matchId), 409, 'match_not_active');
});

Deno.test('matches: both forfeited is void and refunds both', LOOSE, async () => {
  // Through the API the first forfeit settles the match at once (ADR 0004), so both players
  // can only be forfeited together by the sweep (neither played in time). Do what it does.
  const p = await friendsPair(stack);
  const house = await houseBalance(stack);
  const matchId = await activeMatch(p);
  for (const user of [p.a, p.b]) {
    const res = await admin.rpc('forfeit_player', { p_match_id: matchId, p_user_id: user.id });
    assertEquals([res.error, res.data], [null, true]);
  }
  p.push.calls.length = 0;
  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId, done.result], ['void', null, null]);
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals(await balanceOf(stack, p.b.id), 1000);
  assertEquals(await houseBalance(stack), house);
  assertEquals(await ratingOf(stack, p.a.id), null, 'a void match is not rated');
  assertEquals(await ratingOf(stack, p.b.id), null);
  assertEquals(await settleTxns(matchId), ['refund', 'stake_lock', 'stake_lock']);
  assertEquals(
    pushLog(p).map((x) => x.title),
    ['Match finished'],
  );
  // Looking again changes nothing and sends nothing.
  assertEquals((await view(p, p.b, matchId)).status, 'void');
  assertEquals(p.push.calls.length, 1);
});

Deno.test('matches: two requests settling at once pay exactly once', LOOSE, async () => {
  const p = await friendsPair(stack);
  const house = await houseBalance(stack);
  const matchId = await activeMatch(p);
  await start(p, p.a, matchId);
  await start(p, p.b, matchId);
  assertEquals((await tap(p, p.a, matchId, 0)).status, 200);
  await delay(WINDOW_MS + 80);
  p.push.calls.length = 0;

  // Both rounds are over by the clock, and nobody has told the server yet.
  const [resA, resB] = await Promise.all([
    get(p.app, path(matchId), p.a.token),
    get(p.app, path(matchId), p.b.token),
  ]);
  assertEquals([resA.status, resB.status], [200, 200]);
  await resA.body?.cancel();
  await resB.body?.cancel();

  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId], ['settled', p.a.id]);
  assertEquals(await settleTxns(matchId), ['settle', 'stake_lock', 'stake_lock']);
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  assertEquals(await balanceOf(stack, p.b.id), 950);
  assertEquals(await houseBalance(stack), house + 10);
  assertEquals(
    pushLog(p).filter((x) => x.title === 'Match finished').length,
    1,
    'one settled push',
  );
  assertEquals(await ratingOf(stack, p.a.id), { rating: 1220, rated_games: 1 });
});

Deno.test('matches: a replayed or skipped seq is refused', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await start(p, p.a, matchId);
  assertEquals((await tap(p, p.a, matchId, 0)).status, 200);
  await delay(50);
  await expectError(await tap(p, p.a, matchId, 0), 409, 'seq_conflict');
  await expectError(await tap(p, p.a, matchId, 5), 409, 'seq_conflict');
  for (const seq of [-1, 1.5, '1', null]) {
    const res = await call(p.app, path(matchId, '/action'), p.a.token, {
      seq,
      action: { type: 'tap' },
    });
    await expectError(res, 400, 'bad_request');
  }
  const again = await start(p, p.a, matchId);
  assertEquals([again.score, again.nextSeq], [1, 1]);
});

Deno.test('matches: an action after the round is over is refused', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await start(p, p.a, matchId);
  assertEquals((await tap(p, p.a, matchId, 0)).status, 200);
  await delay(WINDOW_MS + 50);
  await expectError(await tap(p, p.a, matchId, 1), 409, 'round_over');
  const seen = await view(p, p.a, matchId);
  assertEquals([seen.me.status, seen.me.score, seen.status], ['finished', 1, 'active']);
  await expectError(await tap(p, p.a, matchId, 1), 409, 'not_playing');
  assertEquals(
    pushLog(p).filter((x) => x.title === 'Your turn').length,
    1,
    'the other player is told once',
  );
});

Deno.test('matches: an action during the countdown is refused', LOOSE, async () => {
  const p = await friendsPair(stack, { roundLeadMs: 400 });
  const matchId = await activeMatch(p);
  const begun = await start(p, p.a, matchId);
  const lead = Date.parse(begun.startedAt) - Date.parse(begun.serverNow);
  assert(lead > 300 && lead <= 400, `the round starts after the countdown (${lead} ms)`);
  await expectError(await tap(p, p.a, matchId, 0), 409, 'round_not_started');
  await delay(420);
  const res = await tap(p, p.a, matchId, 0);
  assertEquals(res.status, 200);
  assertEquals(((await res.json()) as MatchActionResponse).score, 1);
});

Deno.test('matches: someone outside the match gets match_not_found', LOOSE, async () => {
  const p = await friendsPair(stack);
  const other = await newUser(stack, p.app);
  const matchId = await activeMatch(p);
  const pending = await challenge(p);
  const post = (rest: string, body: unknown, id = matchId) =>
    call(p.app, path(id, rest), other.token, body);

  await expectError(await get(p.app, path(matchId), other.token), 404, 'match_not_found');
  await expectError(await post('/start', {}), 404, 'match_not_found');
  await expectError(
    await post('/action', { seq: 0, action: { type: 'tap' } }),
    404,
    'match_not_found',
  );
  await expectError(await post('/forfeit', {}), 404, 'match_not_found');
  for (const body of [{ accept: true }, { accept: false }]) {
    await expectError(
      await call(p.app, `/api/challenges/${pending}/respond`, other.token, body),
      404,
      'match_not_found',
    );
  }
  await expectError(
    await call(p.app, `/api/challenges/${pending}/cancel`, other.token, {}),
    404,
    'match_not_found',
  );
  // A malformed or unknown id gets the same answer as a match that exists.
  for (const id of ['abc', crypto.randomUUID()]) {
    await expectError(await get(p.app, path(id), p.a.token), 404, 'match_not_found');
    await expectError(await call(p.app, path(id, '/start'), p.a.token, {}), 404, 'match_not_found');
    await expectError(
      await call(p.app, path(id, '/forfeit'), p.a.token, {}),
      404,
      'match_not_found',
    );
  }
  assertEquals((await view(p, p.a, matchId)).status, 'active');
});

Deno.test('matches: no action before /start or before the match is accepted', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await expectError(await tap(p, p.a, matchId, 0), 409, 'not_playing');
  const pending = await challenge(p);
  await expectError(await tap(p, p.a, pending, 0), 409, 'match_not_active');
  await expectError(
    await call(p.app, path(pending, '/start'), p.a.token, {}),
    409,
    'match_not_active',
  );
  await expectError(await forfeit(p, p.a.token, pending), 409, 'match_not_active');
});

Deno.test('matches: a client cannot send a score', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await start(p, p.a, matchId);
  const send = (body: unknown) => call(p.app, path(matchId, '/action'), p.a.token, body);
  for (const action of [{ type: 'tap', taps: 99 }, { type: 'score', value: 99 }, 'tap', null, 7]) {
    await expectError(await send({ seq: 0, action }), 422, 'invalid_action');
  }
  const res = await send({ seq: 0, action: { type: 'tap' }, score: 999, finished: true });
  assertEquals(res.status, 200);
  const body = (await res.json()) as MatchActionResponse;
  assertEquals([body.score, body.finished, body.matchStatus], [1, false, 'active']);
  assertEquals(body.outcome, { counted: true, taps: 1 });
  assertEquals((await view(p, p.a, matchId)).me.score, 1);
});

Deno.test('matches: /start can be repeated and never restarts the clock', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  const first = await start(p, p.a, matchId);
  assertEquals([first.nextSeq, first.score, first.finished], [0, 0, false]);
  assertEquals(first.roundLimitMs, WINDOW_MS);
  assertEquals(first.publicConfig, { windowMs: WINDOW_MS, minIntervalMs: 40 });
  assertEquals(first.publicState, { taps: 0, lastTapMs: null });
  // deadline = start + round + 5 s grace
  assertEquals(Date.parse(first.deadlineAt) - Date.parse(first.startedAt), WINDOW_MS + 5_000);
  assertEquals((await tap(p, p.a, matchId, 0)).status, 200);
  const second = await start(p, p.a, matchId);
  assertEquals([second.startedAt, second.deadlineAt], [first.startedAt, first.deadlineAt]);
  assertEquals([second.nextSeq, second.score], [1, 1]);
  await delay(WINDOW_MS + 50);
  await view(p, p.a, matchId);
  const third = await start(p, p.a, matchId);
  assertEquals([third.finished, third.startedAt], [true, first.startedAt]);
});

Deno.test('matches: the /start response carries no seed', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  const secret = await admin.from('match_secrets').select('seed').eq('match_id', matchId).single();
  if (secret.error) throw secret.error;
  const seed = secret.data.seed as string;
  assert(/^[0-9a-f]{32}$/.test(seed), 'the seed is 16 random bytes as hex');
  const res = await call(p.app, path(matchId, '/start'), p.a.token, {});
  const text = await res.text();
  assertEquals(res.status, 200);
  assertEquals(text.includes('seed'), false);
  assertEquals(text.includes(seed), false);
  const seen = await get(p.app, path(matchId), p.a.token);
  assertEquals((await seen.text()).includes(seed), false);
});

Deno.test('matches: an unrated game settles without touching ratings', LOOSE, async () => {
  const p = await friendsPair(stack, { games: FAST_UNRATED_GAMES });
  const matchId = await activeMatch(p);
  await playRound(p, p.a, matchId, 2);
  const done = await playRound(p, p.b, matchId, 1);
  assertEquals([done.status, done.winnerId], ['settled', p.a.id]);
  assertEquals([done.me.ratingBefore, done.me.ratingAfter], [null, null]);
  assertEquals(await ratingOf(stack, p.a.id), null);
  assertEquals(await ratingOf(stack, p.b.id), null);
  assertEquals(await balanceOf(stack, p.a.id), 1040);
});

Deno.test('matches: an oversized action is 413', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await start(p, p.a, matchId);
  const res = await call(p.app, path(matchId, '/action'), p.a.token, {
    seq: 0,
    action: { type: 'tap', pad: 'x'.repeat(5_000) },
  });
  await expectError(res, 413, 'payload_too_large');
  assertEquals((await start(p, p.a, matchId)).nextSeq, 0);
});

Deno.test('matches: clients cannot write match data themselves', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  await start(p, p.a, matchId);
  const client = userClient(stack, p.a.token);
  const attempts = await Promise.all([
    client.rpc('settle_match', { p_match_id: matchId, p_winner_id: p.a.id, p_result: {} }),
    client.rpc('record_action', {
      p_match_id: matchId,
      p_user_id: p.a.id,
      p_seq: 0,
      p_action: { type: 'tap' },
      p_outcome: {},
      p_elapsed_ms: 1,
      p_state: { taps: 99 },
      p_score: 99,
      p_finished: true,
    }),
    client.rpc('forfeit_player', { p_match_id: matchId, p_user_id: p.b.id }),
    client.rpc('match_view_for', { p_match_id: matchId, p_user_id: p.b.id }),
    client
      .from('matches')
      .update({ winner_id: p.a.id, status: 'settled' })
      .eq('id', matchId)
      .select(),
    client.from('match_players').select('state'),
    client.from('ratings').insert({ user_id: p.a.id, game_id: 'dev_tap', rating: 3000 }),
  ]);
  for (const [i, res] of attempts.entries()) assert(res.error !== null, `attempt ${i} must fail`);
  const seen = await view(p, p.a, matchId);
  assertEquals([seen.status, seen.winnerId, seen.me.score], ['active', null, 0]);
  assertEquals(seen.opponent.status, 'waiting');
  assertEquals(await ratingOf(stack, p.a.id), null);
});

Deno.test('matches: every match stores the rules version', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await activeMatch(p);
  const [match, game] = await Promise.all([
    admin.from('matches').select('rules_version').eq('id', matchId).single(),
    admin.from('games').select('rules_version').eq('id', 'dev_tap').single(),
  ]);
  assertEquals(match.error ?? game.error, null);
  assertEquals(match.data?.rules_version, game.data?.rules_version);
});
