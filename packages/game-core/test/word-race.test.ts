import { describe, expect, it } from 'vitest';
import {
  areAdjacent,
  buildTrie,
  isWordRaceAction,
  solveBoard,
  wordFromPath,
  wordPoints,
  wordRace,
  type WordRaceAction,
  type WordRaceState,
} from '../src/index.ts';

// C A T S
// O R E D
// Q I N G
// Z X L Y
const GRID = 'CATSOREDQINGZXLY';
const DICTIONARY = [
  'cat',
  'cats',
  'car',
  'care',
  'cared',
  'rat',
  'rate',
  'rated',
  'tar',
  'tea',
  'tear',
  'tears',
  'quire',
  'quin',
  'ring',
  'reign',
  'red',
  'at',
  'a',
  'dog',
  'catcat',
  'coat',
  'oar',
  'roc',
  'tarot',
  'lying',
  'crate',
  'crated',
  'nearest',
];
const board = { grid: GRID, words: solveBoard(GRID, buildTrie(DICTIONARY)) };
const config = wordRace.createConfig('seed', board);
const at = (elapsedMs: number) => ({ elapsedMs });
const word = (text: string): WordRaceAction => ({ type: 'word', word: text, path: [] });
const play = (entries: [string, number][]): WordRaceState =>
  entries.reduce(
    (state, [text, ms]) => wordRace.apply(config, state, word(text), at(ms)).state,
    wordRace.initialState(config),
  );

describe('word race grid', () => {
  it('knows which tiles touch', () => {
    expect(areAdjacent(0, 1)).toBe(true);
    expect(areAdjacent(0, 5)).toBe(true);
    expect(areAdjacent(3, 4)).toBe(false); // end of one row, start of the next
    expect(areAdjacent(0, 2)).toBe(false);
    expect(areAdjacent(5, 5)).toBe(false);
  });
  it('spells a path, with Qu as one tile', () => {
    expect(wordFromPath(GRID, [0, 1, 2, 3])).toBe('cats');
    expect(wordFromPath(GRID, [8, 9, 5, 6])).toBe('quire');
    expect(wordFromPath(GRID, [0, 2])).toBeNull(); // a jump
    expect(wordFromPath(GRID, [0, 1, 0])).toBeNull(); // a tile used twice
    expect(wordFromPath(GRID, [16])).toBeNull();
    expect(wordFromPath(GRID, [])).toBe('');
  });
  it('scores by length', () => {
    expect([2, 3, 4, 5, 6, 7, 8, 12].map(wordPoints)).toEqual([
      0, 100, 150, 250, 400, 600, 1000, 1000,
    ]);
  });
});

describe('word race solver', () => {
  it('finds exactly the traceable words of three letters or more', () => {
    expect(board.words).toEqual([
      'car',
      'care',
      'cared',
      'cat',
      'cats',
      'coat',
      'crate',
      'crated',
      'oar',
      'quin',
      'quire',
      'rat',
      'rate',
      'rated',
      'red',
      'ring',
      'roc',
      'tar',
      'tea',
      'tear',
    ]);
  });
  it('agrees with tracing each dictionary word by hand', () => {
    // Brute force: every path up to 6 tiles, spelled out and looked up.
    const wanted = new Set(DICTIONARY.filter((w) => w.length >= 3));
    const seen = new Set<string>();
    const walk = (path: number[]) => {
      const spelled = wordFromPath(GRID, path);
      if (spelled === null) return;
      if (wanted.has(spelled)) seen.add(spelled);
      if (path.length < 6) for (let t = 0; t < 16; t++) walk([...path, t]);
    };
    for (let t = 0; t < 16; t++) walk([t]);
    expect([...seen].sort()).toEqual(board.words);
  });
});

describe('word race', () => {
  it('is a 90 s round that hides the word list', () => {
    expect([wordRace.id, wordRace.rulesVersion, wordRace.roundLimitMs]).toEqual([
      'word_race',
      1,
      90_000,
    ]);
    const pub = wordRace.publicConfig(config);
    expect(pub).toEqual({ grid: GRID, durationMs: 90_000, wordCount: board.words.length });
    expect(JSON.stringify(pub)).not.toContain('quire');
  });
  it('accepts exactly { type, word, path }', () => {
    expect(isWordRaceAction({ type: 'word', word: 'cat', path: [0, 1, 2] })).toBe(true);
    for (const bad of [
      null,
      'cat',
      { type: 'word', word: 'cat' },
      { type: 'word', word: 'cat', path: [0], points: 1000 },
      { type: 'word', word: 'Cat', path: [] },
      { type: 'word', word: '', path: [] },
      { type: 'word', word: 'a'.repeat(18), path: [] },
      { type: 'word', word: 'cat', path: [16] },
      { type: 'word', word: 'cat', path: [0.5] },
      { type: 'word', word: 'cat', path: Array.from({ length: 17 }, () => 0) },
      { type: 'tap', word: 'cat', path: [] },
    ]) {
      expect(isWordRaceAction(bad)).toBe(false);
      const v = wordRace.validate(config, wordRace.initialState(config), bad as never, at(1));
      expect(v).toMatchObject({ ok: false, code: 'invalid_action' });
    }
  });
  it('accepts words only while the round runs', () => {
    const state = wordRace.initialState(config);
    expect(wordRace.validate(config, state, word('cat'), at(89_999)).ok).toBe(true);
    for (const ms of [-1, 90_000]) {
      expect(wordRace.validate(config, state, word('cat'), at(ms))).toMatchObject({
        code: 'round_over',
      });
    }
  });
  it('scores a word on the list once', () => {
    const empty = wordRace.initialState(config);
    const first = wordRace.apply(config, empty, word('cats'), at(500));
    expect(first.outcome).toEqual({ accepted: true, points: 150 });
    expect(first.state.found).toEqual([{ word: 'cats', points: 150, atMs: 500 }]);
    expect(wordRace.apply(config, first.state, word('cats'), at(900))).toEqual({
      state: first.state,
      outcome: { accepted: false, reason: 'duplicate', points: 0 },
    });
    expect(empty).toEqual({ found: [] });
  });
  it('refuses a word that is not on the board, or too short', () => {
    const empty = wordRace.initialState(config);
    expect(wordRace.apply(config, empty, word('dog'), at(1)).outcome.reason).toBe('not_a_word');
    expect(wordRace.apply(config, empty, word('at'), at(1)).outcome.reason).toBe('too_short');
    expect(wordRace.apply(config, empty, word('dog'), at(1)).state).toBe(empty);
  });
  it('adds up the points', () => {
    expect(
      wordRace.score(
        play([
          ['cat', 1],
          ['cared', 2],
          ['crated', 3],
          ['dog', 4],
        ]),
      ),
    ).toBe(750);
  });
  it('finishes on time, or when every word is found', () => {
    const state = play([['cat', 1]]);
    expect(wordRace.isFinished(config, state, at(89_999))).toBe(false);
    expect(wordRace.isFinished(config, state, at(90_000))).toBe(true);
    const all = play(board.words.map((w, i): [string, number] => [w, i]));
    expect(wordRace.isFinished(config, all, at(10))).toBe(true);
  });
  it('breaks a tie on the longest word, then on who got there first', () => {
    // 250 each: one five-letter word against 100 + 150.
    const long = play([['cared', 50_000]]);
    const short = play([
      ['cat', 1_000],
      ['cats', 2_000],
    ]);
    expect(wordRace.score(long)).toBe(wordRace.score(short));
    expect(wordRace.tiebreak(long, short)).toBeGreaterThan(0);
    expect(wordRace.tiebreak(short, long)).toBeLessThan(0);
    const early = play([['cat', 1_000]]);
    const late = play([['rat', 9_000]]);
    expect(wordRace.tiebreak(early, late)).toBeGreaterThan(0);
    expect(wordRace.tiebreak(late, early)).toBeLessThan(0);
    expect(wordRace.tiebreak(early, early)).toBe(0);
    expect(wordRace.tiebreak(play([]), play([]))).toBe(0);
  });
});
