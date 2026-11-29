import { assert, assertEquals, assertMatch } from '@std/assert';
import { createApp } from './app.ts';
import { API_VERSION } from './version.ts';
import { GAME_CORE_VERSION } from '../_shared/game-core.ts';
import { fakeDeps } from './testing/fakes.ts';

const signedIn = () =>
  createApp(fakeDeps({ verifyAccessToken: () => Promise.resolve(crypto.randomUUID()) }));

function claim(app: ReturnType<typeof createApp>, body: string): Response | Promise<Response> {
  return app.request('/api/profile/claim', {
    method: 'POST',
    headers: { Authorization: 'Bearer ok', 'Content-Type': 'application/json' },
    body,
  });
}

Deno.test('GET /api/health is public and returns versions', async () => {
  const res = await createApp(fakeDeps()).request('/api/health');
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { status: 'ok', api: API_VERSION, gameCore: GAME_CORE_VERSION });
});

Deno.test('game-core version reached through the _shared bridge is semver', () => {
  assertMatch(GAME_CORE_VERSION, /^\d+\.\d+\.\d+$/);
});

Deno.test('unknown route under /api returns 404 not_found', async () => {
  const res = await createApp(fakeDeps()).request('/api/does-not-exist');
  assertEquals(res.status, 404);
  assertEquals((await res.json()).error.code, 'not_found');
});

Deno.test('every route except GET /api/health requires a bearer token', async () => {
  const app = createApp(fakeDeps({ verifyAccessToken: () => Promise.resolve(null) }));
  const routes = app.routes.filter(
    (r) => r.method !== 'ALL' && !(r.method === 'GET' && r.path.startsWith('/api/health')),
  );
  assert(routes.length > 0);
  // The match routes are in the table, including the one GET that needs a token.
  for (const expected of [
    'POST /api/challenges',
    'GET /api/matches/:id',
    'POST /api/matches/:id/action',
  ]) {
    assert(
      routes.some((r) => `${r.method} ${r.path}` === expected),
      `${expected} is mounted`,
    );
  }
  for (const r of routes) {
    const path = r.path.replaceAll(/:\w+/g, crypto.randomUUID());
    for (const auth of [undefined, 'Bearer not-a-jwt', 'Basic abc', 'Bearer ']) {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (auth) headers.Authorization = auth;
      // A GET request cannot carry a body.
      const body = r.method === 'GET' ? undefined : '{}';
      const res = await app.request(path, { method: r.method, headers, body });
      assertEquals(res.status, 401, `${r.method} ${r.path} with ${auth ?? 'no token'}`);
      assertEquals((await res.json()).error.code, 'unauthorized');
    }
  }
});

Deno.test('a verifier that throws is 500 internal and never reaches the handler', async () => {
  const app = createApp(
    fakeDeps({ verifyAccessToken: () => Promise.reject(new Error('auth server down')) }),
  );
  const res = await claim(app, '{"username":"abc","rulesVersion":1}');
  assertEquals(res.status, 500);
  assertEquals(await res.json(), { error: { code: 'internal', message: 'internal error' } });
});

Deno.test('malformed JSON is 400 bad_request', async () => {
  const res = await claim(signedIn(), '{not json');
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, 'bad_request');
});

Deno.test('a JSON body that is not an object is 400 bad_request', async () => {
  for (const body of ['[]', '"abc"', 'null', '42']) {
    const res = await claim(signedIn(), body);
    assertEquals(res.status, 400, body);
    assertEquals((await res.json()).error.code, 'bad_request');
  }
});

Deno.test('profile claim rejects wrong field types as 400 bad_request', async () => {
  const bodies = [
    {},
    { username: 42 },
    { username: 'x'.repeat(65) },
    { username: 'abc', displayName: 7 },
    { username: 'abc', displayName: 'x'.repeat(101) },
  ];
  for (const body of bodies) {
    const res = await claim(signedIn(), JSON.stringify(body));
    assertEquals(res.status, 400, JSON.stringify(body).slice(0, 60));
    assertEquals((await res.json()).error.code, 'bad_request');
  }
});

Deno.test('bodies over 4,096 bytes are 413 payload_too_large', async () => {
  const res = await claim(signedIn(), JSON.stringify({ username: 'x'.repeat(5_000) }));
  assertEquals(res.status, 413);
  assertEquals((await res.json()).error.code, 'payload_too_large');
});

Deno.test('an unexpected error is 500 internal with no detail', async () => {
  // fakeDeps' admin client throws on rpc(): the handler must not leak that message.
  const res = await claim(signedIn(), '{"username":"abc","rulesVersion":1}');
  assertEquals(res.status, 500);
  assertEquals(await res.json(), { error: { code: 'internal', message: 'internal error' } });
});
