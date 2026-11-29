import { assertEquals, assertThrows } from '@std/assert';
import { ApiFailure } from '../errors.ts';
import { matchIdParam, readUuid } from './ids.ts';

const ID = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

Deno.test('readUuid returns a UUID and refuses anything else as bad_request', () => {
  assertEquals(readUuid(ID, 'userId'), ID);
  for (const bad of [undefined, null, 42, '', 'abc', `${ID}x`, ` ${ID}`, { id: ID }]) {
    const err = assertThrows(() => readUuid(bad, 'userId'), ApiFailure);
    assertEquals(err.code, 'bad_request');
    assertEquals(err.message, 'userId must be a UUID');
  }
});

Deno.test('matchIdParam answers match_not_found for a malformed id', () => {
  assertEquals(matchIdParam(ID), ID);
  for (const bad of [undefined, '', '123', '../etc', `${ID}/x`]) {
    assertEquals(assertThrows(() => matchIdParam(bad), ApiFailure).code, 'match_not_found');
  }
});
