import { assert, assertEquals } from '@std/assert';
import {
  createExpoPushSender,
  EXPO_PUSH_URL,
  type PushNotification,
  type TokenStore,
} from '../_shared/push.ts';

const NOTE: PushNotification = {
  title: 'Friend request',
  body: '@alice wants to be friends',
  data: { url: '/friends' },
};

function memoryTokens(byUser: Record<string, string[]>) {
  const deleted: string[] = [];
  const store: TokenStore = {
    listTokens: (userIds) => Promise.resolve(userIds.flatMap((id) => byUser[id] ?? [])),
    deleteTokens: (tokens) => {
      deleted.push(...tokens);
      return Promise.resolve();
    },
  };
  return { store, deleted };
}

type Call = { url: string; headers: Headers; messages: Record<string, unknown>[] };

/** A fake Expo push service. `reply` builds the response for each request's messages. */
function fakeExpo(reply?: (messages: Record<string, unknown>[]) => Response | Promise<Response>) {
  const calls: Call[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const messages = JSON.parse(String(init?.body)) as Record<string, unknown>[];
    calls.push({ url: String(input), headers: new Headers(init?.headers), messages });
    if (reply) return await reply(messages);
    return Response.json({ data: messages.map(() => ({ status: 'ok', id: crypto.randomUUID() })) });
  };
  return { calls, fetchFn };
}

const tokensFor = (count: number) =>
  Array.from({ length: count }, (_, i) => `ExponentPushToken[t${i}]`);

Deno.test('push: 250 tokens go out in three requests of 100, 100 and 50', async () => {
  const { store } = memoryTokens({ u1: tokensFor(250) });
  const expo = fakeExpo();
  const sender = createExpoPushSender({ tokens: store, fetch: expo.fetchFn });
  const result = await sender.notifyUsers(['u1'], NOTE);
  assertEquals(
    expo.calls.map((c) => c.messages.length),
    [100, 100, 50],
  );
  assertEquals(result, { sent: 250, removed: 0 });
});

Deno.test('push: no tokens means no request', async () => {
  const { store } = memoryTokens({});
  const expo = fakeExpo();
  const sender = createExpoPushSender({ tokens: store, fetch: expo.fetchFn });
  assertEquals(await sender.notifyUsers(['nobody'], NOTE), { sent: 0, removed: 0 });
  assertEquals(await sender.notifyUsers([], NOTE), { sent: 0, removed: 0 });
  assertEquals(expo.calls.length, 0);
});

Deno.test('push: the request and each message have the documented shape', async () => {
  const { store } = memoryTokens({ u1: ['ExponentPushToken[a]'] });
  const expo = fakeExpo();
  await createExpoPushSender({ tokens: store, fetch: expo.fetchFn }).notifyUsers(['u1'], NOTE);
  const call = expo.calls[0];
  assertEquals(call.url, EXPO_PUSH_URL);
  assertEquals(EXPO_PUSH_URL, 'https://exp.host/--/api/v2/push/send');
  assertEquals(call.headers.get('Content-Type'), 'application/json');
  assertEquals(call.headers.get('Accept'), 'application/json');
  assertEquals(call.headers.get('Accept-Encoding'), 'gzip, deflate');
  assertEquals(call.messages, [
    {
      to: 'ExponentPushToken[a]',
      title: 'Friend request',
      body: '@alice wants to be friends',
      data: { url: '/friends' },
      sound: 'default',
      channelId: 'default',
    },
  ]);
});

Deno.test('push: the access token header is sent only when configured', async () => {
  const { store } = memoryTokens({ u1: ['ExponentPushToken[a]'] });
  const without = fakeExpo();
  await createExpoPushSender({ tokens: store, fetch: without.fetchFn }).notifyUsers(['u1'], NOTE);
  assertEquals(without.calls[0].headers.get('Authorization'), null);

  const withToken = fakeExpo();
  await createExpoPushSender({
    tokens: store,
    fetch: withToken.fetchFn,
    accessToken: 'expo-access',
  }).notifyUsers(['u1'], NOTE);
  assertEquals(withToken.calls[0].headers.get('Authorization'), 'Bearer expo-access');
});

Deno.test('push: a DeviceNotRegistered ticket deletes that token', async () => {
  const { store, deleted } = memoryTokens({
    u1: ['ExponentPushToken[good]', 'ExponentPushToken[gone]', 'ExponentPushToken[flaky]'],
  });
  const expo = fakeExpo(() =>
    Response.json({
      data: [
        { status: 'ok', id: '1' },
        { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        { status: 'error', message: 'slow down', details: { error: 'MessageRateExceeded' } },
      ],
    }),
  );
  const result = await createExpoPushSender({ tokens: store, fetch: expo.fetchFn }).notifyUsers(
    ['u1'],
    NOTE,
  );
  assertEquals(deleted, ['ExponentPushToken[gone]']);
  assertEquals(result, { sent: 1, removed: 1 });
});

Deno.test('push: an Expo 500, a network error and garbage JSON never throw', async () => {
  const { store, deleted } = memoryTokens({ u1: ['ExponentPushToken[a]'] });
  const failures: (() => Response | Promise<Response>)[] = [
    () => new Response('boom', { status: 500 }),
    () => Promise.reject(new TypeError('network down')),
    () => new Response('not json', { status: 200 }),
    () => Response.json({ errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS' }] }),
    () => Response.json({ data: 'nope' }),
  ];
  for (const fail of failures) {
    const expo = fakeExpo(fail);
    const result = await createExpoPushSender({ tokens: store, fetch: expo.fetchFn }).notifyUsers(
      ['u1'],
      NOTE,
    );
    assertEquals(result, { sent: 0, removed: 0 });
  }
  assertEquals(deleted, []);
});

Deno.test('push: a hung request is given up after the timeout', async () => {
  const { store } = memoryTokens({ u1: ['ExponentPushToken[a]'] });
  let aborted = false;
  const hang: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        aborted = true;
        reject(new DOMException('aborted', 'AbortError'));
      });
    });
  const started = Date.now();
  const result = await createExpoPushSender({
    tokens: store,
    fetch: hang,
    timeoutMs: 50,
  }).notifyUsers(['u1'], NOTE);
  assertEquals(result, { sent: 0, removed: 0 });
  assert(aborted);
  assert(Date.now() - started < 1_000);
});

Deno.test('push: a failing token store never throws either', async () => {
  const broken: TokenStore = {
    listTokens: () => Promise.reject(new Error('db down')),
    deleteTokens: () => Promise.reject(new Error('db down')),
  };
  const expo = fakeExpo();
  const result = await createExpoPushSender({ tokens: broken, fetch: expo.fetchFn }).notifyUsers(
    ['u1'],
    NOTE,
  );
  assertEquals(result, { sent: 0, removed: 0 });

  // Listing works, deleting fails: the send still counts.
  const half: TokenStore = {
    listTokens: () => Promise.resolve(['ExponentPushToken[gone]']),
    deleteTokens: () => Promise.reject(new Error('db down')),
  };
  const gone = fakeExpo(() =>
    Response.json({ data: [{ status: 'error', details: { error: 'DeviceNotRegistered' } }] }),
  );
  assertEquals(
    await createExpoPushSender({ tokens: half, fetch: gone.fetchFn }).notifyUsers(['u1'], NOTE),
    { sent: 0, removed: 0 },
  );
});

Deno.test('push: duplicate tokens are sent once', async () => {
  const { store } = memoryTokens({ u1: ['ExponentPushToken[a]'], u2: ['ExponentPushToken[a]'] });
  const expo = fakeExpo();
  const result = await createExpoPushSender({ tokens: store, fetch: expo.fetchFn }).notifyUsers(
    ['u1', 'u2'],
    NOTE,
  );
  assertEquals(expo.calls[0].messages.length, 1);
  assertEquals(result.sent, 1);
});
