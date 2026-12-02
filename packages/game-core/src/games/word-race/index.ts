// Word Race (ROADMAP §9.4): find words on a 4×4 grid for 90 s. The phone sees the grid; the
// list of valid words stays in the config on the server, and every word is checked there.
import { WORD_RACE } from '../../config.ts';
import type { GameModule, Validation } from '../../types.ts';
import { TILE_COUNT, wordPoints } from './grid.ts';

/** One row of `word_race_boards`: the grid and every valid word on it. */
export type WordRaceBoard = { grid: string; words: string[] };
export type WordRaceConfig = { grid: string; words: string[]; durationMs: number };
/** `wordCount` is how many words the board holds. The words themselves are never sent. */
export type WordRacePublicConfig = { grid: string; durationMs: number; wordCount: number };
export type WordRaceFound = { word: string; points: number; atMs: number };
export type WordRaceState = { found: WordRaceFound[] };
/** `path` is the tiles traced, kept for replay and the UI only: the word list decides. */
export type WordRaceAction = { type: 'word'; word: string; path: number[] };
export type WordRaceOutcome = {
  accepted: boolean;
  reason?: 'not_a_word' | 'duplicate' | 'too_short';
  points: number;
};

const WORD = /^[a-z]+$/;

/** Exactly `{ type: 'word', word, path }`, with a plain lower-case word and a path of tiles. */
export function isWordRaceAction(value: unknown): value is WordRaceAction {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  if (keys.length !== 3 || keys[0] !== 'path' || keys[1] !== 'type' || keys[2] !== 'word') {
    return false;
  }
  const a = value as Record<string, unknown>;
  return (
    a.type === 'word' &&
    typeof a.word === 'string' &&
    a.word.length <= WORD_RACE.MAX_WORD_LENGTH &&
    WORD.test(a.word) &&
    Array.isArray(a.path) &&
    a.path.length <= TILE_COUNT &&
    a.path.every((tile) => Number.isInteger(tile) && tile >= 0 && tile < TILE_COUNT)
  );
}

const longest = (state: WordRaceState) =>
  state.found.reduce((max, f) => Math.max(max, f.word.length), 0);
/** When the final score was reached: the time of the last accepted word. */
const reachedAt = (state: WordRaceState) => state.found[state.found.length - 1]?.atMs ?? 0;

export const wordRace: GameModule<
  WordRaceBoard,
  WordRaceConfig,
  WordRacePublicConfig,
  WordRaceState,
  WordRaceState,
  WordRaceAction,
  WordRaceOutcome
> = {
  id: 'word_race',
  rulesVersion: 1,
  roundLimitMs: WORD_RACE.ROUND_LIMIT_MS,
  /** The server picks the board from the seed; both players get the same one. */
  createConfig: (_seed, board) => ({
    grid: board.grid,
    words: [...board.words],
    durationMs: WORD_RACE.ROUND_LIMIT_MS,
  }),
  publicConfig: (config) => ({
    grid: config.grid,
    durationMs: config.durationMs,
    wordCount: config.words.length,
  }),
  initialState: () => ({ found: [] }),
  publicState: (_config, state) => state,
  validate(config, _state, action, ctx): Validation {
    // The action arrives as untrusted JSON, whatever its static type says.
    if (!isWordRaceAction(action)) {
      return {
        ok: false,
        code: 'invalid_action',
        message: 'action must be { type: "word", word, path }',
      };
    }
    if (!(ctx.elapsedMs >= 0) || ctx.elapsedMs >= config.durationMs) {
      return { ok: false, code: 'round_over', message: 'the round is closed' };
    }
    return { ok: true };
  },
  /** A wrong, short or repeated word is recorded and scores nothing. */
  apply(config, state, action, ctx) {
    const refuse = (reason: NonNullable<WordRaceOutcome['reason']>) => ({
      state,
      outcome: { accepted: false, reason, points: 0 },
    });
    const { word } = action;
    if (word.length < WORD_RACE.MIN_WORD_LENGTH) return refuse('too_short');
    if (state.found.some((f) => f.word === word)) return refuse('duplicate');
    if (!config.words.includes(word)) return refuse('not_a_word');
    const points = wordPoints(word.length);
    return {
      state: { found: [...state.found, { word, points, atMs: ctx.elapsedMs }] },
      outcome: { accepted: true, points },
    };
  },
  isFinished: (config, state, ctx) =>
    ctx.elapsedMs >= config.durationMs || state.found.length >= config.words.length,
  score: (state) => state.found.reduce((sum, f) => sum + f.points, 0),
  /** The longer longest word; then whoever reached the final score earlier. */
  tiebreak: (a, b) => longest(a) - longest(b) || reachedAt(b) - reachedAt(a),
};
