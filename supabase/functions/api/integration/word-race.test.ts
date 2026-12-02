// Word Race through the API, against the local stack: the real module and the seeded boards.
import { assert, assertEquals } from '@std/assert';
import type { MatchActionResponse } from '../contract.ts';
import {
  GAMES,
  wordRace,
  type WordRaceOutcome,
  type WordRacePublicConfig,
  type WordRaceState,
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
const shortRace = {
  ...wordRace,
  roundLimitMs: 900,
  createConfig: (seed: string, board: Parameters<typeof wordRace.createConfig>[1]) => ({
    ...wordRace.createConfig(seed, board),
    durationMs: 900,
  }),
};
const SHORT = { games: { ...GAMES, word_race: { module: shortRace, rated: true } } };

/** The match's secret config, read with the service key: what only the server knows. */
async function secretWords(matchId: string): Promise<{ grid: string; words: string[] }> {
  const res = await admin.from('match_secrets').select('config').eq('match_id', matchId).single();
  if (res.error) throw res.error;
  return res.data.config as { grid: string; words: string[] };
}

async function submit(p: Pair, user: TestUser, matchId: string, seq: number, word: string) {
  const res = await act(p, user, matchId, seq, { type: 'word', word, path: [] });
  const body = await res.json();
  assertEquals(res.status, 200, JSON.stringify(body));
  return body as MatchActionResponse;
}

Deno.test(
  'word race: both players get one board, and its words stay on the server',
  LOOSE,
  async () => {
    const p = await friendsPair(stack, REAL);
    const matchId = await activeMatch(p, 50, 'word_race');
    const secret = await secretWords(matchId);
    assert(secret.words.length >= 50 && secret.words.length <= 80);

    const a = await start(p, p.a, matchId);
    const b = await start(p, p.b, matchId);
    assertEquals(a.publicConfig, b.publicConfig);
    const pub = a.publicConfig as WordRacePublicConfig;
    assertEquals(pub, { grid: secret.grid, durationMs: 90_000, wordCount: secret.words.length });
    assertEquals(Object.keys(pub).sort(), ['durationMs', 'grid', 'wordCount']);
    // Nothing a player can fetch carries the list.
    const seen = JSON.stringify([a, b, await view(p, p.a, matchId)]);
    assert(!seen.includes('"words"'));
  },
);

Deno.test('word race: the server scores each word, once', LOOSE, async () => {
  const p = await friendsPair(stack, REAL);
  const matchId = await activeMatch(p, 50, 'word_race');
  const { words } = await secretWords(matchId);
  await start(p, p.a, matchId);
  const [first, second] = [...words].sort((x, y) => y.length - x.length);

  const one = await submit(p, p.a, matchId, 0, first!);
  const points = (one.outcome as WordRaceOutcome).points;
  assertEquals(
    [(one.outcome as WordRaceOutcome).accepted, one.score, one.finished],
    [true, points, false],
  );
  assert(points >= 100);

  const repeat = await submit(p, p.a, matchId, 1, first!);
  assertEquals(repeat.outcome, { accepted: false, reason: 'duplicate', points: 0 });
  const wrong = await submit(p, p.a, matchId, 2, 'zzzzzz');
  assertEquals(wrong.outcome, { accepted: false, reason: 'not_a_word', points: 0 });
  const short = await submit(p, p.a, matchId, 3, 'zz');
  assertEquals(short.outcome, { accepted: false, reason: 'too_short', points: 0 });
  assertEquals(short.score, points, 'refused words score nothing');

  const two = await submit(p, p.a, matchId, 4, second!);
  assertEquals(
    (two.publicState as WordRaceState).found.map((f) => f.word),
    [first, second],
  );
  // A claimed score is refused inside the action and ignored beside it.
  const bad = { type: 'word', word: 'cat', path: [], points: 1000 };
  await expectError(await act(p, p.a, matchId, 5, bad), 422, 'invalid_action');
  await expectError(
    await act(p, p.a, matchId, 5, { type: 'word', word: 'Cat', path: [] }),
    422,
    'invalid_action',
  );
  const res = await act(
    p,
    p.a,
    matchId,
    5,
    { type: 'word', word: 'zzz', path: [] },
    { score: 99_999 },
  );
  assertEquals(((await res.json()) as MatchActionResponse).score, two.score);
});

Deno.test('word race: the higher score wins when both rounds run out', LOOSE, async () => {
  const p = await friendsPair(stack, SHORT);
  const matchId = await activeMatch(p, 50, 'word_race');
  const { words } = await secretWords(matchId);

  await start(p, p.a, matchId);
  await submit(p, p.a, matchId, 0, words[0]!);
  await submit(p, p.a, matchId, 1, words[1]!);
  await delay(1_000);
  await expectError(
    await act(p, p.a, matchId, 2, { type: 'word', word: words[2]!, path: [] }),
    409,
    'round_over',
  );
  const mid = await view(p, p.b, matchId);
  assertEquals([mid.status, mid.opponent.status, mid.opponent.score], ['active', 'finished', null]);

  await start(p, p.b, matchId);
  await submit(p, p.b, matchId, 0, words[0]!);
  await delay(1_000);
  const done = await view(p, p.b, matchId);
  assertEquals([done.status, done.winnerId], ['settled', p.a.id]);
  assert((done.opponent.score ?? 0) > (done.me.score ?? 0));
  assertEquals(await balanceOf(stack, p.a.id), 1040);
  assertEquals(await balanceOf(stack, p.b.id), 950);
  assertEquals((await admin.rpc('ledger_invariant')).data, 0);
  assertEquals((await ratingOf(stack, p.a.id, 'word_race'))?.rating, 1220);
});
