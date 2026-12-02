// Finds every dictionary word on a Word Race grid: a depth-first search over tile paths that
// stops as soon as no word starts with the letters so far (backtracking with early pruning).
// It runs offline, when boards are built; a match only looks a word up in the stored list.
import { WORD_RACE } from '../../config.ts';
import { neighbours, TILE_COUNT, tileText } from './grid.ts';

export type Trie = { next: Map<string, Trie>; word: boolean };

export function buildTrie(words: Iterable<string>): Trie {
  const root: Trie = { next: new Map(), word: false };
  for (const word of words) {
    let node = root;
    for (const letter of word) {
      let child = node.next.get(letter);
      if (!child) {
        child = { next: new Map(), word: false };
        node.next.set(letter, child);
      }
      node = child;
    }
    node.word = true;
  }
  return root;
}

function step(node: Trie, text: string): Trie | null {
  let at: Trie | undefined = node;
  for (const letter of text) {
    at = at.next.get(letter);
    if (!at) return null;
  }
  return at;
}

/** Every word of at least three letters that can be traced on the grid, sorted. */
export function solveBoard(grid: string, trie: Trie): string[] {
  const found = new Set<string>();
  const used = new Array<boolean>(TILE_COUNT).fill(false);
  const around = Array.from({ length: TILE_COUNT }, (_, tile) => neighbours(tile));

  function visit(tile: number, node: Trie, prefix: string): void {
    const text = tileText(grid[tile] as string);
    const here = step(node, text);
    if (!here) return;
    const word = prefix + text;
    if (here.word && word.length >= WORD_RACE.MIN_WORD_LENGTH) found.add(word);
    used[tile] = true;
    for (const other of around[tile] as number[]) if (!used[other]) visit(other, here, word);
    used[tile] = false;
  }

  for (let tile = 0; tile < TILE_COUNT; tile++) visit(tile, trie, '');
  return [...found].sort();
}
