// The Word Race grid (ROADMAP §9.4): 16 tiles, row by row, as one string of capital letters.
// 'Q' is the "Qu" tile and counts as two letters.
import { WORD_RACE } from '../../config.ts';

const SIZE = WORD_RACE.GRID_SIZE;
export const TILE_COUNT = SIZE * SIZE;

/** The letters a tile adds to a word, in lower case. */
export function tileText(tile: string): string {
  return tile === 'Q' ? 'qu' : tile.toLowerCase();
}

/** Two different tiles that touch, diagonals included. */
export function areAdjacent(a: number, b: number): boolean {
  if (a === b) return false;
  const dx = Math.abs((a % SIZE) - (b % SIZE));
  const dy = Math.abs(Math.floor(a / SIZE) - Math.floor(b / SIZE));
  return dx <= 1 && dy <= 1;
}

/** The tiles around one tile. */
export function neighbours(tile: number): number[] {
  const out: number[] = [];
  for (let other = 0; other < TILE_COUNT; other++) if (areAdjacent(tile, other)) out.push(other);
  return out;
}

/** The word a path spells, or null when the path leaves the grid, jumps or reuses a tile. */
export function wordFromPath(grid: string, path: readonly number[]): string | null {
  let word = '';
  for (let i = 0; i < path.length; i++) {
    const tile = path[i] as number;
    if (!Number.isInteger(tile) || tile < 0 || tile >= TILE_COUNT) return null;
    if (path.indexOf(tile) !== i) return null;
    if (i > 0 && !areAdjacent(path[i - 1] as number, tile)) return null;
    word += tileText(grid[tile] as string);
  }
  return word;
}

/** Points for a word of this many letters (0 below the minimum). */
export function wordPoints(letters: number): number {
  if (letters < WORD_RACE.MIN_WORD_LENGTH) return 0;
  const table: Record<number, number> = WORD_RACE.POINTS_BY_LENGTH;
  return table[Math.min(letters, 8)] ?? 0;
}
