// The games this build can show. The server decides which are enabled (the `games` table) and
// computes every score; a renderer only draws the round and sends inputs.
import type { GameId } from '@versus/game-core';
import type { ComponentType } from 'react';

import { DartsGame } from './darts/darts-game';
import { DevTapGame } from './dev-tap/dev-tap-game';
import { WordRaceGame } from './word-race/word-race-game';

export type GameRendererProps = {
  publicConfig: unknown;
  publicState: unknown;
  score: number;
  /** Server ms: when the round starts (after the countdown) and when it ends. */
  startsAtMs: number;
  endsAtMs: number;
  /** Server time now, from the measured offset. */
  nowMs(): number;
  /** Sends one input to the server. Never a score. */
  act(action: unknown): void;
};

export type ClientGame = {
  name: string;
  /** Hidden in production builds. */
  devOnly: boolean;
  /** One line on how to play, shown before the round starts. */
  howTo: string;
  Renderer: ComponentType<GameRendererProps>;
};

export const CLIENT_GAMES: Partial<Record<GameId, ClientGame>> = {
  dev_tap: {
    name: 'Tap Race',
    devOnly: true,
    howTo: 'Tap the circle as many times as you can in 5 seconds.',
    Renderer: DevTapGame,
  },
  darts: {
    name: 'Darts',
    devOnly: false,
    howTo:
      'Nine darts, highest total wins. Touch and hold the board to aim, then lift to throw. The aim drifts, so time your release. You have 90 seconds.',
    Renderer: DartsGame,
  },
  word_race: {
    name: 'Word Race',
    devOnly: false,
    howTo:
      'Find as many words as you can in 90 seconds. Swipe across touching letters, each tile once per word. Longer words score more.',
    Renderer: WordRaceGame,
  },
};

/** The client entry for a game id, or null when this build cannot show the game. */
export function clientGame(gameId: string): ClientGame | null {
  return Object.hasOwn(CLIENT_GAMES, gameId) ? (CLIENT_GAMES[gameId as GameId] ?? null) : null;
}
