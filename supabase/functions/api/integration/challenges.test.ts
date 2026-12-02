// Task 3.5 / 3.8: the challenge routes against the local stack.
import { assert, assertEquals } from '@std/assert';
import { call, LOOSE, readStack, userClient } from './stack.ts';
import {
  accept,
  balanceOf,
  challenge,
  drainTo,
  expectError,
  friendsPair,
  newUser,
  pushLog,
  view,
} from './match-helpers.ts';

const stack = readStack();
const CHALLENGES = '/api/challenges';
const DAY_MS = 24 * 3_600_000;

async function matchesOf(token: string) {
  const { data, error } = await userClient(stack, token)
    .from('matches')
    .select('id, status, stake, rules_version, challenger_id, opponent_id');
  assertEquals(error, null);
  return data ?? [];
}

Deno.test('challenges: create locks the challenger’s stake', LOOSE, async () => {
  const p = await friendsPair(stack);
  const res = await call(p.app, CHALLENGES, p.a.token, {
    opponentId: p.b.id,
    gameId: 'dev_tap',
    stake: 50,
  });
  assertEquals(res.status, 200);
  const { matchId } = await res.json();
  assertEquals(await balanceOf(stack, p.a.id), 950);
  assertEquals(await balanceOf(stack, p.b.id), 1000);
  assertEquals(await matchesOf(p.a.token), [
    {
      id: matchId,
      status: 'pending',
      stake: 50,
      rules_version: 1,
      challenger_id: p.a.id,
      opponent_id: p.b.id,
    },
  ]);
  assertEquals((await matchesOf(p.b.token)).length, 1, 'the opponent sees it too');
  assertEquals(pushLog(p), [
    { to: [p.b.id], url: `/challenge/${matchId}`, title: 'New challenge' },
  ]);
  assertEquals(
    p.push.calls[0].notification.body,
    `@${p.a.username} challenges you to Tap Race for 50 coins`,
  );
  const seen = await view(p, p.b, matchId);
  assertEquals([seen.status, seen.me.status, seen.playBy], ['pending', null, null]);
  const respondIn = Date.parse(seen.respondBy) - Date.parse(seen.serverNow);
  assert(Math.abs(respondIn - DAY_MS) < 60_000, 'respond_by is 24 h away');
});

Deno.test('challenges: the stake must be a valid amount', LOOSE, async () => {
  const p = await friendsPair(stack);
  const send = (stake: unknown) =>
    call(p.app, CHALLENGES, p.a.token, { opponentId: p.b.id, gameId: 'dev_tap', stake });
  for (const stake of [12, 5, 505, 10.5, 0, -50]) {
    await expectError(await send(stake), 422, 'invalid_stake');
  }
  for (const stake of ['50', null, undefined, [50]]) {
    await expectError(await send(stake), 400, 'bad_request');
  }
  assertEquals(await matchesOf(p.a.token), []);
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals(p.push.calls.length, 0);
});

Deno.test('challenges: wrong field types are 400 bad_request', LOOSE, async () => {
  const p = await friendsPair(stack);
  const good = { opponentId: p.b.id, gameId: 'dev_tap', stake: 50 };
  for (const body of [
    { ...good, opponentId: 'bob' },
    { ...good, opponentId: undefined },
    { ...good, gameId: 7 },
    { ...good, gameId: 'x'.repeat(33) },
    { ...good, confirmGuardrail: 'yes' },
  ]) {
    await expectError(await call(p.app, CHALLENGES, p.a.token, body), 400, 'bad_request');
  }
  assertEquals(await matchesOf(p.a.token), []);
});

Deno.test('challenges: two new players are capped at 100', LOOSE, async () => {
  const p = await friendsPair(stack);
  const send = (stake: number) =>
    call(p.app, CHALLENGES, p.a.token, { opponentId: p.b.id, gameId: 'dev_tap', stake });
  await expectError(await send(105), 422, 'stake_over_limit');
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals((await send(100)).status, 200);
  assertEquals(await balanceOf(stack, p.a.id), 900);
});

Deno.test('challenges: a stake above the balance is refused', LOOSE, async () => {
  const p = await friendsPair(stack);
  await drainTo(stack, p.a.id, 20);
  await expectError(
    await call(p.app, CHALLENGES, p.a.token, { opponentId: p.b.id, gameId: 'dev_tap', stake: 50 }),
    409,
    'insufficient_funds',
  );
  assertEquals(await matchesOf(p.a.token), [], 'no match row is left behind');
  assertEquals(await balanceOf(stack, p.a.id), 20);
  assertEquals(p.push.calls.length, 0);
});

Deno.test('challenges: only friends can be challenged', LOOSE, async () => {
  const p = await friendsPair(stack);
  const stranger = await newUser(stack, p.app);
  const send = (opponentId: string) =>
    call(p.app, CHALLENGES, p.a.token, { opponentId, gameId: 'dev_tap', stake: 50 });
  await expectError(await send(stranger.id), 403, 'not_friends');
  await expectError(await send(crypto.randomUUID()), 404, 'user_not_found');
  await expectError(await send(p.a.id), 403, 'not_friends');
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals(await matchesOf(stranger.token), []);
});

Deno.test('challenges: an unknown or disabled game is refused', LOOSE, async () => {
  const p = await friendsPair(stack);
  for (const gameId of ['trivia', 'nope', '__proto__']) {
    await expectError(
      await call(p.app, CHALLENGES, p.a.token, { opponentId: p.b.id, gameId, stake: 50 }),
      409,
      'game_not_available',
    );
  }
});

Deno.test('challenges: decline returns the stake', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await challenge(p);
  const respond = () =>
    call(p.app, `${CHALLENGES}/${matchId}/respond`, p.b.token, { accept: false });
  const res = await respond();
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { matchId, status: 'declined' });
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals((await view(p, p.a, matchId)).status, 'declined');
  await expectError(await respond(), 409, 'match_not_pending');
  await expectError(
    await call(p.app, `${CHALLENGES}/${matchId}/respond`, p.b.token, { accept: true }),
    409,
    'match_not_pending',
  );
});

Deno.test('challenges: only the opponent can respond', LOOSE, async () => {
  const p = await friendsPair(stack);
  const other = await newUser(stack, p.app);
  const matchId = await challenge(p);
  const respond = (token: string, body: unknown) =>
    call(p.app, `${CHALLENGES}/${matchId}/respond`, token, body);
  for (const accepting of [true, false]) {
    await expectError(await respond(p.a.token, { accept: accepting }), 403, 'not_recipient');
    await expectError(await respond(other.token, { accept: accepting }), 404, 'match_not_found');
  }
  await expectError(await respond(p.b.token, { accept: 'yes' }), 400, 'bad_request');
  await expectError(await respond(p.b.token, {}), 400, 'bad_request');
  assertEquals((await view(p, p.a, matchId)).status, 'pending');
});

Deno.test('challenges: accept locks the second stake and starts the match', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await challenge(p);
  p.push.calls.length = 0;
  const res = await call(p.app, `${CHALLENGES}/${matchId}/respond`, p.b.token, { accept: true });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { matchId, status: 'active' });
  assertEquals(await balanceOf(stack, p.a.id), 950);
  assertEquals(await balanceOf(stack, p.b.id), 950);

  const seen = await view(p, p.a, matchId);
  assertEquals(
    [seen.status, seen.me.status, seen.opponent.status],
    ['active', 'waiting', 'waiting'],
  );
  const playIn = Date.parse(seen.playBy as string) - Date.parse(seen.serverNow);
  assert(Math.abs(playIn - DAY_MS) < 60_000, 'play_by is 24 h away');
  assertEquals(pushLog(p), [
    { to: [p.a.id], url: `/match/${matchId}`, title: 'Challenge accepted' },
  ]);
  assertEquals(p.push.calls[0].notification.body, `@${p.b.username} accepted. Your turn.`);

  // The seed and config are for the server only.
  for (const user of [p.a, p.b]) {
    const secrets = await userClient(stack, user.token).from('match_secrets').select('seed');
    assert(secrets.error !== null, 'match_secrets is not readable');
    const players = await userClient(stack, user.token).from('match_players').select('state');
    assert(players.error !== null, 'match_players is not readable');
  }
});

Deno.test('challenges: accepting needs the stake', LOOSE, async () => {
  const p = await friendsPair(stack);
  const matchId = await challenge(p);
  await drainTo(stack, p.b.id, 20);
  p.push.calls.length = 0;
  await expectError(
    await call(p.app, `${CHALLENGES}/${matchId}/respond`, p.b.token, { accept: true }),
    409,
    'insufficient_funds',
  );
  assertEquals((await view(p, p.a, matchId)).status, 'pending');
  assertEquals(await balanceOf(stack, p.b.id), 20);
  assertEquals(await balanceOf(stack, p.a.id), 950, 'the challenger’s stake stays locked');
  assertEquals(p.push.calls.length, 0);
});

Deno.test('challenges: only the challenger can cancel, and only while pending', LOOSE, async () => {
  const p = await friendsPair(stack);
  const other = await newUser(stack, p.app);
  const matchId = await challenge(p);
  const cancel = (id: string, token: string) =>
    call(p.app, `${CHALLENGES}/${id}/cancel`, token, {});
  await expectError(await cancel(matchId, p.b.token), 403, 'not_challenger');
  await expectError(await cancel(matchId, other.token), 404, 'match_not_found');
  await expectError(await cancel('not-a-uuid', p.a.token), 404, 'match_not_found');
  await expectError(await cancel(crypto.randomUUID(), p.a.token), 404, 'match_not_found');

  const res = await cancel(matchId, p.a.token);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { matchId, status: 'cancelled' });
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  await expectError(await cancel(matchId, p.a.token), 409, 'match_not_pending');

  const second = await challenge(p);
  await accept(p, second);
  await expectError(await cancel(second, p.a.token), 409, 'match_not_pending');
  assertEquals(await balanceOf(stack, p.a.id), 950);
});
