// Which games exist on the server, and whether each one is rated. The API takes a registry as a
// dependency, so tests can pass a different one.
import type { GameEntry, GameRegistry } from '../types.ts';
import { darts } from './darts/index.ts';
import { devTap } from './dev-tap/index.ts';
import { wordRace } from './word-race/index.ts';

export const GAMES: GameRegistry = {
  // Rated so the Phase 3 accept line ("ratings update") can be met with the only game there is.
  // Ratings are per game, so a dev_tap rating affects nothing else (ADR 0004).
  dev_tap: { module: devTap, rated: true },
  darts: { module: darts, rated: true },
  word_race: { module: wordRace, rated: true },
};

/** The entry for a game id, or null. Only own keys count, so '__proto__' finds nothing. */
export function getGame(registry: GameRegistry, id: string): GameEntry | null {
  if (!Object.hasOwn(registry, id)) return null;
  return registry[id as keyof GameRegistry] ?? null;
}
