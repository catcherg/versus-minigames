// Darts through the API, against the local stack: the real module, no countdown.
import { assert, assertEquals } from '@std/assert';
import type { MatchActionResponse, StartMatchResponse } from '../contract.ts';
import {
  darts,
  type DartsConfig,
  type DartsOutcome,
  type DartsPublicState,
  GAMES,
  landingFor,
  scoreAt,
  swayOffset,
} from '../../_shared/game-core.ts';
import { adminClient, LOOSE, readStack, type TestUser } from './stack.ts';
import {
  act,
  activeMatch,
  balanceOf,
  delay,
  expectError,
  friendsPair,
  type Pair,
  ratingOf,
  start,
  view,
} from './match-helpers.ts';

const stack = readStack();
const admin = adminClient(stack);
const REAL = { games: GAMES };
/** The real darts rules with a round short enough to wait out. */
const shortDarts = {
  ...darts,
  roundLimitMs: 900,
  createConfig: (seed: string) => ({ ...darts.createConfig(seed, null), roundMs: 900 }),
};
const SHORT = { games: { ...GAMES, darts: { module: shortDarts, rated: true } } };

type Target = [number, number];
const T20: Target = [0, 103];
const BULL: Target = [0, 0];

/** The throw that lands on `target`: the aim is the target minus the sway at release. */
function throwAt(begun: StartMatchResponse, dart: number, target: Target, releaseMs = 700) {
  const { sway } = begun.publicConfig as DartsConfig;
  const o = swayOffset(sway, dart, releaseMs);
  return { type: 'throw', dart, aimX: target[0] - o.x, aimY: target[1] - o.y, releaseMs } as const;
}

async function throwDart(p: Pair, user: TestUser, matchId: string, seq: number, action: unknown) {
  const res = await act(p, user, matchId, seq, action);
  const body = await res.json();
  assertEquals(res.status, 200, JSON.stringify(body));
  return body as MatchActionResponse;
}

/** /start, then one dart at each target. Returns the last answer. */
async function playDarts(p: Pair, user: TestUser, matchId: string, targets: Target[]) {
  const begun = await start(p, user, matchId);
  let last: MatchActionResponse | null = null;
  for (let dart = 0; dart < targets.length; dart++) {
    const action = throwAt(begun, dart, targets[dart]!);
    last = await throwDart(p, user, matchId, dart, action);
    const landing = landingFor((begun.publicConfig as DartsConfig).sway, action);
    const outcome = last.outcome as DartsOutcome;
    assertEquals(outcome.landing, landing, `dart ${dart} lands where game-core says`);
    assertEquals(outcome.points, scoreAt(landing.x, landing.y).points);
  }
  return { begun, last: last! };
}

const nine = (target: Target): Target[] => Array.from({ length: 9 }, () => target);

Deno.test('darts: nine trebles beat nine bulls, and the match pays out', LOOSE, async () => {
  const p = await friendsPair(stack, REAL);
  const matchId = await activeMatch(p, 50, 'darts');

  const a = await playDarts(p, p.a, matchId, nine(T20));
  // The round ends with the ninth dart, not by time.
  assertEquals([a.last.finished, a.last.score, a.last.matchStatus], [true, 540, 'active']);
  const mid = await view(p, p.b, matchId);
  assertEquals(mid.opponent.score, null, 'the opponent score is hidden until b has played');

  const b = await playDarts(p, p.b, matchId, nine(BULL));
  assertEquals([b.last.finished, b.last.score, b.last.matchStatus], [true, 450, 'settled']);

  const done = await view(p, p.a, matchId);
  assertEquals([done.status, done.winnerId, done.rulesVersion], ['settled', p.a.id, 1]);
  assertEquals([done.me.score, done.opponent.score], [540, 450]);
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  assertEquals(await balanceOf(stack, p.b.id), 950);
  assertEquals((await admin.rpc('ledger_invariant')).data, 0);
  assertEquals(await ratingOf(stack, p.a.id, 'darts'), { rating: 1220, rated_games: 1 });
  assertEquals(await ratingOf(stack, p.b.id, 'darts'), { rating: 1180, rated_games: 1 });
  assertEquals(await ratingOf(stack, p.a.id, 'dev_tap'), null, 'ratings are per game');
});

Deno.test('darts: both players get the same sway, and never a release time', LOOSE, async () => {
  const p = await friendsPair(stack, REAL);
  const matchId = await activeMatch(p, 50, 'darts');
  const a = await start(p, p.a, matchId);
  const b = await start(p, p.b, matchId);
  assertEquals(a.publicConfig, b.publicConfig);
  assertEquals(a.roundLimitMs, 90_000);
  const res = await throwDart(p, p.a, matchId, 0, throwAt(a, 0, T20));
  const state = res.publicState as DartsPublicState;
  assertEquals([state.total, state.throws.length, state.throws[0]?.segment], [60, 1, 'T20']);
  assert(!JSON.stringify(res.publicState).includes('releaseMs'));
});

Deno.test('darts: a score in the request is refused or ignored', LOOSE, async () => {
  const p = await friendsPair(stack, REAL);
  const matchId = await activeMatch(p, 50, 'darts');
  const begun = await start(p, p.a, matchId);
  const good = throwAt(begun, 0, [0, 130]);
  await expectError(await act(p, p.a, matchId, 0, { ...good, points: 180 }), 422, 'invalid_action');
  // The refused throw used no seq, and a top-level score field changes nothing.
  const res = await act(p, p.a, matchId, 0, good, { score: 540, finished: true });
  const body = (await res.json()) as MatchActionResponse;
  assertEquals([res.status, body.score, body.finished], [200, 20, false]);
});

Deno.test('darts: throws out of order or out of range are refused', LOOSE, async () => {
  const p = await friendsPair(stack, REAL);
  const matchId = await activeMatch(p, 50, 'darts');
  const begun = await start(p, p.a, matchId);
  const good = throwAt(begun, 0, T20);
  for (const bad of [
    { ...good, dart: 1 },
    { ...good, aimX: 201, aimY: 0 },
    { ...good, releaseMs: 10_001 },
    { ...good, releaseMs: 1.5 },
  ]) {
    await expectError(await act(p, p.a, matchId, 0, bad), 422, 'invalid_action');
  }
  await throwDart(p, p.a, matchId, 0, good);
  await expectError(await act(p, p.a, matchId, 0, good), 409, 'seq_conflict');
  for (let dart = 1; dart < 9; dart++) {
    await throwDart(p, p.a, matchId, dart, throwAt(begun, dart, T20));
  }
  await expectError(await act(p, p.a, matchId, 9, { ...good, dart: 9 }), 409, 'not_playing');
});

Deno.test('darts: reopening a round returns the darts already thrown', LOOSE, async () => {
  const p = await friendsPair(stack, REAL);
  const matchId = await activeMatch(p, 50, 'darts');
  const { begun } = await playDarts(p, p.a, matchId, [T20, BULL, [0, 130]]);
  const again = await start(p, p.a, matchId);
  assertEquals([again.nextSeq, again.score, again.finished], [3, 130, false]);
  assertEquals([again.startedAt, again.deadlineAt], [begun.startedAt, begun.deadlineAt]);
  assertEquals(
    (again.publicState as DartsPublicState).throws.map((t) => t.segment),
    ['T20', 'BULL', 'S20'],
  );
});

Deno.test('darts: when time runs out the darts thrown so far stand', LOOSE, async () => {
  const p = await friendsPair(stack, SHORT);
  const matchId = await activeMatch(p, 50, 'darts');
  const { begun } = await playDarts(p, p.a, matchId, [T20, T20]);
  await delay(1_000);
  await expectError(await act(p, p.a, matchId, 2, throwAt(begun, 2, T20)), 409, 'round_over');
  const after = await view(p, p.a, matchId);
  assertEquals([after.me.status, after.me.score], ['finished', 120]);
});

Deno.test(
  'darts: equal totals go to the tiebreak, identical rounds are a draw',
  LOOSE,
  async () => {
    const p = await friendsPair(stack, REAL);
    // 60 each: one treble 20 against three single 20s.
    const first = await activeMatch(p, 50, 'darts');
    await playDarts(p, p.a, first, [T20, ...Array.from({ length: 8 }, (): Target => [0, 180])]);
    await playDarts(p, p.b, first, [
      [0, 130],
      [0, 130],
      [0, 130],
      ...Array.from({ length: 6 }, (): Target => [0, 180]),
    ]);
    const won = await view(p, p.a, first);
    assertEquals([won.status, won.winnerId, won.result?.reason], ['settled', p.a.id, 'tiebreak']);

    const second = await activeMatch(p, 50, 'darts');
    await playDarts(p, p.a, second, nine(T20));
    await playDarts(p, p.b, second, nine(T20));
    const drawn = await view(p, p.a, second);
    assertEquals([drawn.status, drawn.winnerId, drawn.result?.reason], ['settled', null, 'draw']);
    assertEquals(await balanceOf(stack, p.b.id), 950, 'the draw refunded b in full');
  },
);
