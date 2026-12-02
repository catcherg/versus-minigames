// What a game needs from the database to build a match's config. It is loaded once, when a
// challenge is accepted, and the config built from it is stored in match_secrets: both players
// get the same content (ROADMAP §3.3) and no client can read it (§3.10).
import type { AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { createRng, type WordRaceBoard } from '../../_shared/game-core.ts';

/** Which of `count` boards a match seed picks. The same seed always picks the same board. */
export function boardIndex(seed: string, count: number): number {
  return createRng(`word_race:board:${seed}`).int(0, count - 1);
}

async function loadWordRaceBoard(deps: AppDeps, seed: string): Promise<WordRaceBoard> {
  const counted = await deps.admin
    .from('word_race_boards')
    .select('id', { count: 'exact', head: true });
  if (counted.error) throw failureFromDb(counted.error);
  const count = counted.count ?? 0;
  if (count === 0) throw new ApiFailure('game_not_available');
  const index = boardIndex(seed, count);
  const found = await deps.admin
    .from('word_race_boards')
    .select('grid, words')
    .order('id')
    .range(index, index)
    .maybeSingle();
  if (found.error) throw failureFromDb(found.error);
  const board = found.data as WordRaceBoard | null;
  if (!board) throw new ApiFailure('game_not_available');
  return { grid: board.grid, words: board.words };
}

/** The content for `createConfig`. Null for a game whose round is the seed alone. */
export function loadContent(deps: AppDeps, gameId: string, seed: string): Promise<unknown> {
  if (gameId === 'word_race') return loadWordRaceBoard(deps, seed);
  return Promise.resolve(null);
}
