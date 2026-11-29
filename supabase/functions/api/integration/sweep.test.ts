// Tasks 3.6 / 3.8: the sweep against the local stack. sweep_due() is called with a later p_now
// through the service client to move time (the route itself never passes a time), then the
// route settles or voids what is ready. The database is shared with other tests, so a sweep
// also works through their left-over matches: each test only checks its own match and users.
import { assert, assertEquals } from '@std/assert';
import { adminClient, call, LOOSE, readStack } from './stack.ts';
import {
  activeMatch,
  balanceOf,
  challenge,
  delay,
  expectError,
  friendsPair,
  type Pair,
  playRound,
  pushLog,
  ratingOf,
  start,
  tap,
  view,
} from './match-helpers.ts';

const stack = readStack();
const admin = adminClient(stack);
const SECRET = 'test-sweep-secret';
const HOUR_MS = 3_600_000;
const SWEEP = '/api/internal/sweep';

const pair = () => friendsPair(stack, { sweepSecret: SECRET });

function sweepRoute(p: Pair, auth: string | null = `Bearer ${SECRET}`): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth) headers.Authorization = auth;
  return Promise.resolve(p.app.request(SWEEP, { method: 'POST', headers, body: '{}' }));
}

async function statusOf(matchId: string): Promise<string> {
  const res = await admin.from('matches').select('status').eq('id', matchId).single();
  if (res.error) throw res.error;
  return res.data.status as string;
}

/**
 * Moves the database's idea of "now" forward by `aheadMs` for one sweep_due() call, then calls
 * the route, until the match has left `from`. A few rounds may be needed when other tests left
 * more due matches than one batch holds.
 */
async function sweepUntilNot(p: Pair, matchId: string, from: string, aheadMs: number) {
  for (let i = 0; i < 5; i++) {
    const due = await admin.rpc('sweep_due', {
      p_limit: 1000,
      p_now: new Date(Date.now() + aheadMs).toISOString(),
    });
    assertEquals(due.error, null);
    const res = await sweepRoute(p);
    assertEquals(res.status, 200);
    const body = await res.json();
    assertEquals(Object.keys(body).sort(), ['expired', 'failed', 'settled', 'voided']);
    assertEquals(body.failed, 0, 'no match failed to settle');
    if ((await statusOf(matchId)) !== from) return;
  }
  throw new Error(`match ${matchId} is still ${from} after five sweeps`);
}

async function txnKinds(matchId: string) {
  const res = await admin.from('ledger_txns').select('kind').eq('match_id', matchId);
  if (res.error) throw res.error;
  return res.data.map((t) => t.kind as string).sort();
}

Deno.test('sweep: an unanswered challenge expires and the stake comes back', LOOSE, async () => {
  const p = await pair();
  const matchId = await challenge(p);
  assertEquals(await balanceOf(stack, p.a.id), 950);

  // Not due yet: a sweep by the real clock leaves it alone.
  assertEquals((await sweepRoute(p)).status, 200);
  assertEquals(await statusOf(matchId), 'pending');

  await sweepUntilNot(p, matchId, 'pending', 25 * HOUR_MS);
  assertEquals(await statusOf(matchId), 'expired');
  assertEquals(await balanceOf(stack, p.a.id), 1000);
  assertEquals(await txnKinds(matchId), ['refund', 'stake_lock']);
  await expectError(
    await call(p.app, `/api/challenges/${matchId}/respond`, p.b.token, { accept: true }),
    409,
    'match_not_pending',
  );
  await expectError(
    await call(p.app, `/api/challenges/${matchId}/cancel`, p.a.token, {}),
    409,
    'match_not_pending',
  );
});

Deno.test('sweep: a player who never plays forfeits and the other wins', LOOSE, async () => {
  const p = await pair();
  const matchId = await activeMatch(p);
  await playRound(p, p.a, matchId, 2);
  p.push.calls.length = 0;

  await sweepUntilNot(p, matchId, 'active', 25 * HOUR_MS);
  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId, done.result?.reason], ['settled', p.a.id, 'forfeit']);
  assertEquals([done.me.status, done.opponent.status], ['finished', 'forfeited']);
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  assertEquals(await balanceOf(stack, p.b.id), 950);
  assertEquals(await ratingOf(stack, p.a.id), { rating: 1220, rated_games: 1 });
  assertEquals(
    pushLog(p).filter((x) => x.url === `/match/${matchId}/results`),
    [{ to: [p.a.id, p.b.id].sort(), url: `/match/${matchId}/results`, title: 'Match finished' }],
  );

  // A second run finds nothing left to do for this match.
  const before = [await balanceOf(stack, p.a.id), await balanceOf(stack, p.b.id)];
  await sweepUntilNot(p, matchId, 'active', 25 * HOUR_MS);
  assertEquals([await balanceOf(stack, p.a.id), await balanceOf(stack, p.b.id)], before);
  assertEquals(await txnKinds(matchId), ['settle', 'stake_lock', 'stake_lock']);
  assertEquals(pushLog(p).filter((x) => x.url === `/match/${matchId}/results`).length, 1);
});

Deno.test('sweep: when nobody plays the match is void and both are refunded', LOOSE, async () => {
  const p = await pair();
  const matchId = await activeMatch(p);
  assertEquals([await balanceOf(stack, p.a.id), await balanceOf(stack, p.b.id)], [950, 950]);

  await sweepUntilNot(p, matchId, 'active', 25 * HOUR_MS);
  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId, done.result], ['void', null, null]);
  assertEquals([done.me.status, done.opponent.status], ['forfeited', 'forfeited']);
  assertEquals([await balanceOf(stack, p.a.id), await balanceOf(stack, p.b.id)], [1000, 1000]);
  assertEquals(await ratingOf(stack, p.a.id), null, 'a void match is not rated');
  assertEquals(await txnKinds(matchId), ['refund', 'stake_lock', 'stake_lock']);
  await expectError(
    await call(p.app, `/api/matches/${matchId}/start`, p.a.token, {}),
    409,
    'match_not_active',
  );
});

Deno.test('sweep: a round left open is closed at its deadline with its score', LOOSE, async () => {
  const p = await pair();
  const matchId = await activeMatch(p);
  // a taps twice and then never comes back; b plays a full round.
  await start(p, p.a, matchId);
  assertEquals((await tap(p, p.a, matchId, 0)).status, 200);
  await delay(50);
  assertEquals((await tap(p, p.a, matchId, 1)).status, 200);
  const afterB = await playRound(p, p.b, matchId, 1);
  // b has played, so b may see a's score so far (ROADMAP §3.11). a's round is still open.
  assertEquals(
    [afterB.status, afterB.opponent.status, afterB.opponent.score],
    ['active', 'playing', 2],
  );

  // One minute on, a's deadline (round + 5 s grace) has passed. b's 24 h have not.
  await sweepUntilNot(p, matchId, 'active', 60_000);
  const done = await view(p, p.b, matchId);
  assertEquals([done.status, done.winnerId, done.result?.reason], ['settled', p.a.id, 'score']);
  assertEquals(done.result?.scores, { [p.a.id]: 2, [p.b.id]: 1 });
  assertEquals(done.opponent.status, 'finished');
  const forA = await view(p, p.a, matchId);
  assertEquals(forA.me.finishedAt, forA.me.deadlineAt, 'finished at the deadline');
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  assertEquals(await balanceOf(stack, p.b.id), 950);
});

Deno.test('sweep: a match whose inline settle never ran is picked up', LOOSE, async () => {
  const p = await pair();
  const matchId = await activeMatch(p);
  // Both rounds are finished straight in the database, as if the api stopped before settling.
  for (const [user, score] of [
    [p.a, 1],
    [p.b, 3],
  ] as const) {
    const who = { p_match_id: matchId, p_user_id: user.id };
    const begun = await admin.rpc('start_round', {
      ...who,
      p_state: {},
      p_round_ms: 5_600,
      p_lead_ms: 0,
    });
    assertEquals(begun.error, null);
    const done = await admin.rpc('record_action', {
      ...who,
      p_seq: 0,
      p_action: { type: 'tap' },
      p_outcome: {},
      p_elapsed_ms: 1,
      p_state: { taps: score, lastTapMs: 1 },
      p_score: score,
      p_finished: true,
    });
    assertEquals(done.error, null);
  }
  assertEquals(await statusOf(matchId), 'active');
  // No time has to pass: the sweep finds it by its state.
  await sweepUntilNot(p, matchId, 'active', 0);
  const done = await view(p, p.b, matchId);
  assertEquals([done.status, done.winnerId], ['settled', p.b.id]);
  assertEquals(await balanceOf(stack, p.b.id), 1040);
});

Deno.test('sweep: the route needs the sweep secret', LOOSE, async () => {
  const p = await pair();
  const matchId = await challenge(p);
  for (const auth of [null, 'Bearer wrong', `Bearer ${p.a.token}`, `Bearer ${stack.secretKey}`]) {
    await expectError(await sweepRoute(p, auth), 401, 'unauthorized');
  }
  // With no secret configured the route refuses everyone, whatever they send.
  const off = await friendsPair(stack);
  for (const auth of [`Bearer ${SECRET}`, 'Bearer ', 'Bearer null', `Bearer ${off.a.token}`]) {
    await expectError(await sweepRoute(off, auth), 401, 'unauthorized');
  }
  assertEquals(await statusOf(matchId), 'pending');
});

Deno.test('sweep: the ledger still sums to zero', LOOSE, async () => {
  const invariant = await admin.rpc('ledger_invariant');
  assertEquals([invariant.error, invariant.data], [null, 0]);
  const negative = await admin
    .from('accounts')
    .select('id')
    .neq('kind', 'mint')
    .lt('balance', 0)
    .limit(1);
  assertEquals(negative.data, []);
  assert(true);
});
