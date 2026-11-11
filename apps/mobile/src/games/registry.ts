// The games this build can show. The server decides which are enabled (the `games` table) and
// computes every score; a renderer only draws the round and sends inputs.
import type { GameId } from '@versus/game-core';
import type { ComponentType } from 'react';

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
  Renderer: ComponentType<GameRendererProps>;
};

// Stub until the match screen lands (task 3.7, second half).
function NoRenderer() {
  return null;
}

export const CLIENT_GAMES: Partial<Record<GameId, ClientGame>> = {
  dev_tap: { name: 'Tap Race', devOnly: true, Renderer: NoRenderer },
};

/** The client entry for a game id, or null when this build cannot show the game. */
export function clientGame(gameId: string): ClientGame | null {
  return Object.hasOwn(CLIENT_GAMES, gameId) ? (CLIENT_GAMES[gameId as GameId] ?? null) : null;
}
