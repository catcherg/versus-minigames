// DEMO SLICE (demo/mvp): the challenge → play → settle loop against the local stack.
import { assert, assertEquals } from '@std/assert';
import type { MatchActionResponse } from '../contract.ts';
import {
  adminClient,
  appFor,
  call,
  claimProfile,
  createTestUser,
  LOOSE,
  readStack,
  type TestUser,
  userClient,
} from './stack.ts';

const stack = readStack();
const app = appFor(stack);
const admin = adminClient(stack);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const newUser = async () => claimProfile(app, await createTestUser(stack));

async function friends(): Promise<[TestUser, TestUser]> {
  const [a, b] = [await newUser(), await newUser()];
  await (await call(app, '/api/friends/request', a.token, { username: b.username })).body?.cancel();
  await (await call(app, '/api/friends/request', b.token, { username: a.username })).body?.cancel();
  return [a, b];
}

/** The balance the user reads under RLS, the way the phone reads it. */
async function balance(u: TestUser): Promise<number> {
  const { data, error } = await userClient(stack, u.token).from('accounts').select('balance');
  assertEquals(error, null);
  assertEquals(data?.length, 1, 'a user sees exactly one account: their own');
  return data![0].balance;
}

async function houseBalance(): Promise<number> {
  const { data } = await admin.from('accounts').select('balance').eq('kind', 'house').single();
  return data!.balance;
}

async function invariant(): Promise<number> {
  const { data, error } = await admin.rpc('ledger_invariant');
  assertEquals(error, null);
  return data;
}

async function expectError(res: Response, status: number, code: string) {
  assertEquals(res.status, status);
  assertEquals((await res.json()).error.code, code);
}

async function challenge(a: TestUser, b: TestUser, stake: number): Promise<string> {
  const res = await call(app, '/api/challenges', a.token, { opponentId: b.id, stake });
  assertEquals(res.status, 200);
  return (await res.json()).matchId;
}

const respond = (id: string, u: TestUser, accept: boolean) =>
  call(app, `/api/challenges/${id}/respond`, u.token, { accept });
const start = (id: string, u: TestUser) => call(app, `/api/matches/${id}/start`, u.token, {});
const tap = (id: string, u: TestUser, extra: Record<string, unknown> = {}) =>
  call(app, `/api/matches/${id}/action`, u.token, { action: { type: 'tap' }, ...extra });

/** Taps `n` times, 60 ms apart, and returns the last response. */
async function taps(id: string, u: TestUser, n: number): Promise<MatchActionResponse> {
  let last: MatchActionResponse | null = null;
  for (let i = 0; i < n; i++) {
    const res = await tap(id, u);
    assertEquals(res.status, 200);
    last = await res.json();
    await sleep(60);
  }
  return last!;
}

Deno.test('a new profile gets a 1,000-coin wallet, readable only by its owner', LOOSE, async () => {
  const u = await newUser();
  assertEquals(await balance(u), 1000);
  // Claiming again grants nothing more.
  await claimProfile(app, u);
  assertEquals(await balance(u), 1000);
  assertEquals(await invariant(), 0);
});

Deno.test('challenge validation: friends only, stake rules, balance', LOOSE, async () => {
  const [a, b] = await friends();
  const stranger = await newUser();
  const post = (body: unknown) => call(app, '/api/challenges', a.token, body);

  await expectError(await post({ opponentId: stranger.id, stake: 50 }), 403, 'not_friends');
  await expectError(await post({ opponentId: a.id, stake: 50 }), 403, 'not_friends');
  for (const stake of [5, 52, 505, -50]) {
    await expectError(await post({ opponentId: b.id, stake }), 422, 'invalid_stake');
  }
  for (const stake of ['50', 12.5, null]) {
    await expectError(await post({ opponentId: b.id, stake }), 400, 'bad_request');
  }
  await expectError(
    await post({ opponentId: b.id, stake: 50, gameId: 'darts' }),
    422,
    'game_not_available',
  );
  assertEquals(await balance(a), 1000, 'rejected challenges lock nothing');

  await challenge(a, b, 500);
  await challenge(a, b, 500);
  await expectError(await post({ opponentId: b.id, stake: 10 }), 409, 'insufficient_funds');
  assertEquals(await balance(a), 0);
  assertEquals(await invariant(), 0);
});

Deno.test(
  'declining refunds the challenger; only the opponent may answer, once',
  LOOSE,
  async () => {
    const [a, b] = await friends();
    const outsider = await newUser();
    const id = await challenge(a, b, 50);
    assertEquals(await balance(a), 950, 'the stake is locked when the challenge is sent');

    await expectError(await respond(id, a, true), 403, 'not_recipient');
    await expectError(await respond(id, outsider, true), 404, 'match_not_found');
    await expectError(await respond('not-a-uuid', b, true), 404, 'match_not_found');
    await expectError(await start(id, a), 409, 'match_not_active');

    const res = await respond(id, b, false);
    assertEquals(res.status, 200);
    assertEquals((await res.json()).status, 'declined');
    assertEquals(await balance(a), 1000);
    assertEquals(await balance(b), 1000);
    await expectError(await respond(id, b, true), 409, 'match_not_pending');
    assertEquals(await invariant(), 0);
  },
);

Deno.test('full match at 50 coins: winner +40, loser −50, house +10', LOOSE, async () => {
  const [a, b] = await friends();
  const outsider = await newUser();
  const house = await houseBalance();
  const id = await challenge(a, b, 50);
  assertEquals((await (await respond(id, b, true)).json()).status, 'active');
  assertEquals([await balance(a), await balance(b)], [950, 950], 'both stakes are in escrow');

  await expectError(await tap(id, a), 409, 'not_playing');
  await expectError(await start(id, outsider), 404, 'match_not_found');
  await expectError(await tap(id, outsider), 404, 'match_not_found');

  const started = await (await start(id, a)).json();
  assertEquals(started.roundLimitMs, 5000);
  assertEquals(started.deadlineAtMs - started.startedAtMs, 10_000, 'limit + 5 s grace');
  // Starting again must not restart the clock.
  assertEquals((await (await start(id, a)).json()).startedAtMs, started.startedAtMs);
  await (await start(id, b)).body?.cancel();

  // A forged score is ignored: only the tap counts.
  const forged = await tap(id, a, {
    score: 9999,
    action: { type: 'tap', score: 9999, taps: 9999 },
  });
  assertEquals((await forged.json()).score, 1);
  await expectError(
    await call(app, `/api/matches/${id}/action`, a.token, { action: { type: 'win' } }),
    422,
    'invalid_action',
  );
  // Two taps sent together: the second lands under 40 ms after the first and is not counted,
  // or lands later and is. Either way nothing is lost or double-counted.
  await sleep(60);
  const burst = await Promise.all([tap(id, b), tap(id, b)]);
  const burstScores = await Promise.all(burst.map((r) => r.json()));
  assert(burstScores.every((r) => r.score >= 1 && r.score <= 2));

  await sleep(60);
  const aLast = await taps(id, a, 4);
  assertEquals(aLast.score, 5);
  assertEquals(aLast.finished, false);

  // The opponent's score is not readable before settlement.
  const early = await userClient(stack, b.token)
    .from('matches')
    .select('result, status')
    .eq('id', id);
  assertEquals(early.data, [{ result: null, status: 'active' }]);
  const hidden = await userClient(stack, b.token).from('match_players').select('*');
  assert(hidden.error !== null, 'clients cannot read match_players');

  // After the 5 s window an action no longer counts: it closes the round.
  await sleep(5_000 - (Date.now() - started.serverNowMs) + 300);
  const aDone: MatchActionResponse = await (await tap(id, a)).json();
  assertEquals([aDone.score, aDone.finished, aDone.settled, aDone.outcome], [5, true, false, null]);
  assertEquals([await balance(a), await balance(b)], [950, 950], 'nothing moves until both finish');

  // Both finish at about the same time: exactly one settlement.
  const done = await Promise.all([tap(id, b), tap(id, b), tap(id, a)]);
  for (const r of done) {
    assertEquals(r.status, 200);
    assertEquals((await r.json()).finished, true);
  }
  const settled: MatchActionResponse = await (await tap(id, b)).json();
  assertEquals(settled.settled, true);

  assertEquals(await balance(a), 1040, 'winner: 950 + 90');
  assertEquals(await balance(b), 950, 'loser: −50');
  assertEquals((await houseBalance()) - house, 10, 'house fee');
  assertEquals(await invariant(), 0);

  const row = await userClient(stack, b.token)
    .from('matches')
    .select('status, winner_id, result')
    .eq('id', id)
    .single();
  assertEquals(row.data?.status, 'settled');
  assertEquals(row.data?.winner_id, a.id);
  assertEquals(row.data?.result.scores[a.id], 5);
  assertEquals(
    [row.data?.result.pot, row.data?.result.fee, row.data?.result.winner_receives],
    [100, 10, 90],
  );
  const { count } = await admin
    .from('ledger_txns')
    .select('*', { count: 'exact', head: true })
    .eq('match_id', id)
    .eq('kind', 'settle');
  assertEquals(count, 1, 'exactly one settle transaction');

  const none = await userClient(stack, outsider.token).from('matches').select('id');
  assertEquals(none.data, [], 'an outsider sees no matches');
});

Deno.test('equal scores are a draw: both refunded, no fee', LOOSE, async () => {
  const [a, b] = await friends();
  const house = await houseBalance();
  const id = await challenge(a, b, 100);
  await (await respond(id, b, true)).body?.cancel();
  const started = await (await start(id, a)).json();
  await (await start(id, b)).body?.cancel();
  await taps(id, a, 2);
  await taps(id, b, 2);
  await sleep(5_000 - (Date.now() - started.serverNowMs) + 400);
  await (await tap(id, a)).body?.cancel();
  const last: MatchActionResponse = await (await tap(id, b)).json();
  assertEquals(last.settled, true);
  assertEquals([await balance(a), await balance(b)], [1000, 1000]);
  assertEquals((await houseBalance()) - house, 0);
  const row = await admin.from('matches').select('status, winner_id').eq('id', id).single();
  assertEquals(row.data, { status: 'settled', winner_id: null });
  assertEquals(await invariant(), 0);
});
