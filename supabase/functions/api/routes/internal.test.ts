import { assertEquals } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createApp } from '../app.ts';
import { fakeDeps } from '../testing/fakes.ts';
import { sameSecret } from './internal.ts';

const SECRET = 'test-sweep-secret';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const M1 = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const M2 = '4a3c9d2f-0b5e-4f7a-9c8b-2d3e4f5a6b7c';
const M3 = '5b4d0e3a-1c6f-4a8b-8d9c-3e4f5a6b7c8d';

type Answer = { data?: unknown; error?: { code: string; message: string } };

/** A database that answers each SQL function with a function of its arguments. */
function db(answers: Record<string, (args: Record<string, unknown>) => Answer>) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const admin = {
    rpc(fn: string, args: Record<string, unknown>) {
      calls.push({ fn, args });
      const answer = answers[fn]?.(args);
      if (!answer) throw new Error(`unexpected call to ${fn}`);
      return Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null });
    },
  } as unknown as SupabaseClient;
  return { admin, calls };
}

const sweep = (app: ReturnType<typeof createApp>, auth?: string) =>
  app.request('/api/internal/sweep', {
    method: 'POST',
    headers: auth ? { Authorization: auth, 'Content-Type': 'application/json' } : {},
    body: '{}',
  });

const finished = (taps: number, userId: string) => ({
  user_id: userId,
  status: 'finished',
  state: { taps, lastTapMs: null },
  score: taps,
  rating: 1200,
  rated_games: 0,
});
const forfeited = (userId: string) => ({
  ...finished(0, userId),
  status: 'forfeited',
  state: null,
  score: null,
});
const context = (players: unknown[]) => ({
  data: {
    status: 'active',
    game_id: 'dev_tap',
    stake: 50,
    challenger_id: A,
    opponent_id: B,
    config: {},
    players,
  },
});

Deno.test('sameSecret is true only for the same string', () => {
  assertEquals(sameSecret('abc', 'abc'), true);
  for (const [given, expected] of [
    ['abd', 'abc'],
    ['ab', 'abc'],
    ['abcabc', 'abc'],
    ['', 'abc'],
    ['abc', ''],
    ['', ''],
  ]) {
    assertEquals(sameSecret(given, expected), false, `${given} vs ${expected}`);
  }
});

Deno.test('the sweep route refuses everything but the sweep secret', async () => {
  const { admin, calls } = db({});
  const user = crypto.randomUUID();
  // A real user token is verified as usual, and still refused here.
  const app = createApp(
    fakeDeps({ admin, sweepSecret: SECRET, verifyAccessToken: () => Promise.resolve(user) }),
  );
  for (const auth of [
    undefined,
    'Bearer ',
    'Bearer wrong',
    'Bearer a-valid-user-token',
    `Basic ${SECRET}`,
    `Bearer ${SECRET}x`,
    `Bearer ${SECRET.slice(0, -1)}`,
    SECRET,
  ]) {
    const res = await sweep(app, auth);
    assertEquals(res.status, 401, auth ?? 'no header');
    assertEquals((await res.json()).error.code, 'unauthorized');
  }
  assertEquals(calls.length, 0, 'nothing ran');
});

Deno.test('with no secret configured the sweep route refuses every caller', async () => {
  const { admin, calls } = db({});
  for (const sweepSecret of [null, '']) {
    const app = createApp(fakeDeps({ admin, sweepSecret }));
    for (const auth of ['Bearer ', 'Bearer null', 'Bearer undefined', 'Bearer x', undefined]) {
      const res = await sweep(app, auth);
      assertEquals(res.status, 401);
      await res.body?.cancel();
    }
  }
  assertEquals(calls.length, 0);
});

Deno.test('the sweep route reports zeros when nothing is due', async () => {
  const { admin, calls } = db({ sweep_due: () => ({ data: { expired: [], settle: [] } }) });
  const res = await sweep(createApp(fakeDeps({ admin, sweepSecret: SECRET })), `Bearer ${SECRET}`);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { expired: 0, settled: 0, voided: 0, failed: 0 });
  // The route never passes a time: the database clock decides what is due.
  assertEquals(calls, [{ fn: 'sweep_due', args: { p_limit: 200 } }]);
});

Deno.test('the sweep route settles, voids and carries on past a match that fails', async () => {
  const { admin, calls } = db({
    sweep_due: () => ({ data: { expired: [M1, M2], settle: [M1, M2, M3, 42] } }),
    settle_context: ({ p_match_id }) =>
      p_match_id === M1
        ? { error: { code: 'XX000', message: 'boom' } }
        : p_match_id === M2
          ? context([finished(4, A), forfeited(B)])
          : context([forfeited(A), forfeited(B)]),
    settle_match: () => ({ data: true }),
    refund_match: () => ({ data: true }),
  });
  const res = await sweep(createApp(fakeDeps({ admin, sweepSecret: SECRET })), `Bearer ${SECRET}`);
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { expired: 2, settled: 1, voided: 1, failed: 1 });
  const settled = calls.find((c) => c.fn === 'settle_match');
  assertEquals([settled?.args.p_match_id, settled?.args.p_winner_id], [M2, A]);
  const voided = calls.find((c) => c.fn === 'refund_match');
  assertEquals(voided?.args, { p_match_id: M3, p_new_status: 'void' });
});

Deno.test('the sweep route is 500 with no detail when sweep_due itself fails', async () => {
  const { admin } = db({ sweep_due: () => ({ error: { code: '57014', message: 'timeout' } }) });
  const res = await sweep(createApp(fakeDeps({ admin, sweepSecret: SECRET })), `Bearer ${SECRET}`);
  assertEquals(res.status, 500);
  assertEquals(await res.json(), { error: { code: 'internal', message: 'internal error' } });
});
