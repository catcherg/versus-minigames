import { assert, assertEquals } from '@std/assert';
import { boardIndex } from './game-content.ts';

Deno.test('boardIndex: the same seed always picks the same board', () => {
  assertEquals(boardIndex('abc', 200), boardIndex('abc', 200));
});

Deno.test('boardIndex: stays in range and spreads over the boards', () => {
  const picked = new Set<number>();
  for (let i = 0; i < 2_000; i++) {
    const index = boardIndex(`seed-${i}`, 200);
    assert(Number.isInteger(index) && index >= 0 && index < 200);
    picked.add(index);
  }
  assert(picked.size > 190, `only ${picked.size} of 200 boards were ever picked`);
  assertEquals(boardIndex('only-one', 1), 0);
});
