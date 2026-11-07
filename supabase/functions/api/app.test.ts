import { assertEquals, assertMatch } from '@std/assert';
import { app } from './app.ts';
import { API_VERSION } from './version.ts';
import { GAME_CORE_VERSION } from '../_shared/game-core.ts';

Deno.test('GET /api/health returns ok + api and game-core versions', async () => {
  const res = await app.request('/api/health');
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body, { status: 'ok', api: API_VERSION, gameCore: GAME_CORE_VERSION });
});

Deno.test('game-core version reached through the _shared bridge is semver', () => {
  assertMatch(GAME_CORE_VERSION, /^\d+\.\d+\.\d+$/);
});

Deno.test('unknown route under /api returns 404', async () => {
  const res = await app.request('/api/does-not-exist');
  assertEquals(res.status, 404);
  await res.body?.cancel();
});
