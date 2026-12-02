// Pure module: no React Native or Expo imports, so Vitest can run it in Node.
// Turning a finger's path over the grid into a path of tiles.
import { areAdjacent, WORD_RACE } from '@versus/game-core';

const SIZE = WORD_RACE.GRID_SIZE;
/** A touch counts for a tile only near its middle, so a diagonal swipe misses the corners. */
const HIT_RADIUS = 0.4;

/** The tile under a point of a square grid `gridPt` wide, or null between tiles and outside. */
export function tileAt(gridPt: number, x: number, y: number): number | null {
  const cell = gridPt / SIZE;
  const col = Math.floor(x / cell);
  const row = Math.floor(y / cell);
  if (col < 0 || col >= SIZE || row < 0 || row >= SIZE) return null;
  const dx = x - (col + 0.5) * cell;
  const dy = y - (row + 0.5) * cell;
  if (Math.hypot(dx, dy) > HIT_RADIUS * cell) return null;
  return row * SIZE + col;
}

/**
 * The path after the finger reaches `tile`. Moving back to the tile before the last one undoes
 * the last step; a tile already used, or one that does not touch the last, changes nothing.
 */
export function extendPath(path: readonly number[], tile: number | null): readonly number[] {
  if (tile === null) return path;
  const last = path[path.length - 1];
  if (last === undefined) return [tile];
  if (tile === last) return path;
  if (path.length >= 2 && path[path.length - 2] === tile) return path.slice(0, -1);
  if (path.includes(tile) || !areAdjacent(last, tile)) return path;
  return [...path, tile];
}
