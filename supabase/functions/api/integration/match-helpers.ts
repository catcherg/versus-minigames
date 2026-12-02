// Shared helpers for the challenge and match integration tests. They drive the Hono app in
// process against the local stack, with a short dev_tap round and no countdown unless a test
// asks for one.
import { assertEquals } from '@std/assert';
import type { MatchActionResponse, MatchView, StartMatchResponse } from '../contract.ts';
import type { AppDeps } from '../deps.ts';
import type { ApiApp } from '../app.ts';
import { devTap, GAMES, type GameRegistry } from '../../_shared/game-core.ts';
import { recordingPush } from '../testing/fakes.ts';
import {
  adminClient,
  appFor,
  call,
  claimProfile,
  createTestUser,
  type Stack,
  type TestUser,
} from './stack.ts';

/** Length of the test round. Long enough for a handful of taps on a slow CI machine. */
export const WINDOW_MS = 600;
const TAP_GAP_MS = 45;

const fastTap = {
  ...devTap,
  roundLimitMs: WINDOW_MS,
  createConfig: () => ({ windowMs: WINDOW_MS, minIntervalMs: 40 }),
};
/**
 * The real dev_tap rules with a short window. The other games are the real ones: the sweep
 * tests work through every due match in the shared database, whichever test left it there.
 */
export const FAST_GAMES: GameRegistry = { ...GAMES, dev_tap: { module: fastTap, rated: true } };
export const FAST_UNRATED_GAMES: GameRegistry = {
  ...GAMES,
  dev_tap: { module: fastTap, rated: false },
};

export type Pair = {
  app: ApiApp;
  push: ReturnType<typeof recordingPush>;
  a: TestUser;
  b: TestUser;
};

export const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function get(app: ApiApp, path: string, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  return Promise.resolve(app.request(path, { method: 'GET', headers }));
}

export async function expectError(res: Response, status: number, code: string) {
  const body = await res.json();
  assertEquals([res.status, body?.error?.code], [status, code]);
}

async function ok<T>(res: Response, what: string): Promise<T> {
  const body = await res.json();
  assertEquals(res.status, 200, `${what}: ${JSON.stringify(body)}`);
  return body as T;
}

export async function newUser(s: Stack, app: ApiApp): Promise<TestUser> {
  return claimProfile(app, await createTestUser(s));
}

export async function befriend(app: ApiApp, a: TestUser, b: TestUser): Promise<void> {
  await ok(await call(app, '/api/friends/request', a.token, { username: b.username }), 'request');
  await ok(
    await call(app, '/api/friends/respond', b.token, { userId: a.id, accept: true }),
    'respond',
  );
}

/** Two claimed users who are friends, and an app with a short dev_tap and no countdown. */
export async function friendsPair(s: Stack, overrides: Partial<AppDeps> = {}): Promise<Pair> {
  const push = recordingPush();
  const app = appFor(s, { games: FAST_GAMES, roundLeadMs: 0, push, ...overrides });
  const a = await newUser(s, app);
  const b = await newUser(s, app);
  await befriend(app, a, b);
  push.calls.length = 0; // drop the friend-request push
  return { app, push, a, b };
}

/** a challenges b. Returns the match id. */
export async function challenge(p: Pair, stake = 50, gameId = 'dev_tap'): Promise<string> {
  const res = await call(p.app, '/api/challenges', p.a.token, {
    opponentId: p.b.id,
    gameId,
    stake,
  });
  return (await ok<{ matchId: string }>(res, 'challenge')).matchId;
}

export async function accept(p: Pair, matchId: string): Promise<void> {
  const res = await call(p.app, `/api/challenges/${matchId}/respond`, p.b.token, { accept: true });
  assertEquals((await ok<{ status: string }>(res, 'accept')).status, 'active');
}

/** A 50-coin match between a and b that both can play. */
export async function activeMatch(p: Pair, stake = 50, gameId = 'dev_tap'): Promise<string> {
  const matchId = await challenge(p, stake, gameId);
  await accept(p, matchId);
  return matchId;
}

export async function start(p: Pair, user: TestUser, matchId: string): Promise<StartMatchResponse> {
  return ok(await call(p.app, `/api/matches/${matchId}/start`, user.token, {}), 'start');
}

/** Posts one action of any game. */
export function act(
  p: Pair,
  user: TestUser,
  matchId: string,
  seq: number,
  action: unknown,
  extra: Record<string, unknown> = {},
): Promise<Response> {
  return call(p.app, `/api/matches/${matchId}/action`, user.token, { ...extra, seq, action });
}

export function tap(p: Pair, user: TestUser, matchId: string, seq: number): Promise<Response> {
  return call(p.app, `/api/matches/${matchId}/action`, user.token, {
    seq,
    action: { type: 'tap' },
  });
}

export async function view(p: Pair, user: TestUser, matchId: string): Promise<MatchView> {
  return ok(await get(p.app, `/api/matches/${matchId}`, user.token), 'view');
}

/** /start, then `taps` taps 45 ms apart, then waits for the window to close and GETs the match. */
export async function playRound(
  p: Pair,
  user: TestUser,
  matchId: string,
  taps: number,
): Promise<MatchView> {
  const begun = Date.now();
  await start(p, user, matchId);
  for (let seq = 0; seq < taps; seq++) {
    const res = await ok<MatchActionResponse>(await tap(p, user, matchId, seq), `tap ${seq}`);
    assertEquals(res.score, seq + 1, `tap ${seq} counted`);
    await delay(TAP_GAP_MS);
  }
  await delay(Math.max(0, WINDOW_MS + 80 - (Date.now() - begun)));
  return view(p, user, matchId);
}

export async function balanceOf(s: Stack, userId: string): Promise<number> {
  const res = await adminClient(s)
    .from('accounts')
    .select('balance')
    .eq('user_id', userId)
    .single();
  if (res.error) throw res.error;
  return res.data.balance as number;
}

export async function houseBalance(s: Stack): Promise<number> {
  const res = await adminClient(s).from('accounts').select('balance').eq('kind', 'house').single();
  if (res.error) throw res.error;
  return res.data.balance as number;
}

/** Moves coins from the user to the house until `keep` are left. */
export async function drainTo(s: Stack, userId: string, keep: number): Promise<void> {
  const admin = adminClient(s);
  const [user, house] = await Promise.all([
    admin.from('accounts').select('id, balance').eq('user_id', userId).single(),
    admin.from('accounts').select('id').eq('kind', 'house').single(),
  ]);
  if (user.error) throw user.error;
  if (house.error) throw house.error;
  const amount = (user.data.balance as number) - keep;
  const res = await admin.rpc('post_txn', {
    p_kind: 'stake_lock',
    p_match_id: null,
    p_idempotency_key: `test-drain:${crypto.randomUUID()}`,
    p_entries: [
      { account_id: user.data.id, amount: -amount },
      { account_id: house.data.id, amount },
    ],
  });
  if (res.error) throw res.error;
}

export async function ratingOf(s: Stack, userId: string, gameId = 'dev_tap') {
  const res = await adminClient(s)
    .from('ratings')
    .select('rating, rated_games')
    .eq('user_id', userId)
    .eq('game_id', gameId)
    .maybeSingle();
  if (res.error) throw res.error;
  return res.data;
}

/** The urls of the pushes recorded so far, with who they went to. */
export function pushLog(p: Pair): { to: string[]; url: string; title: string }[] {
  return p.push.calls.map((c) => ({
    to: [...c.userIds].sort(),
    url: c.notification.data.url,
    title: c.notification.title,
  }));
}
