import { assertEquals } from '@std/assert';
import { recordingPush } from '../testing/fakes.ts';
import {
  appFor,
  call,
  claimProfile,
  createTestUser,
  LOOSE,
  readStack,
  type TestUser,
  userClient,
} from './stack.ts';

const stack = readStack();
const app = appFor(stack);
const REQUEST = '/api/friends/request';
const RESPOND = '/api/friends/respond';
const REMOVE = '/api/friends/remove';

const newUser = async () => claimProfile(app, await createTestUser(stack));

/** The friendship rows this user can read under RLS, the way the phone reads them. */
async function visibleTo(user: TestUser) {
  const { data, error } = await userClient(stack, user.token)
    .from('friendships')
    .select('status, requested_by');
  assertEquals(error, null);
  return data;
}

async function expectError(res: Response, status: number, code: string) {
  assertEquals(res.status, status);
  assertEquals((await res.json()).error.code, code);
}

Deno.test('friends: request → accept → remove', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();

  const req = await call(app, REQUEST, alice.token, { username: bob.username });
  assertEquals(req.status, 200);
  assertEquals(await req.json(), { friendId: bob.id, status: 'pending' });
  assertEquals(await visibleTo(bob), [{ status: 'pending', requested_by: alice.id }]);

  const acc = await call(app, RESPOND, bob.token, { userId: alice.id, accept: true });
  assertEquals(acc.status, 200);
  assertEquals(await acc.json(), { friendId: alice.id, status: 'accepted' });
  assertEquals(await visibleTo(bob), [{ status: 'accepted', requested_by: alice.id }]);
  assertEquals(await visibleTo(alice), [{ status: 'accepted', requested_by: alice.id }]);

  const rem = await call(app, REMOVE, alice.token, { userId: bob.id });
  assertEquals(rem.status, 200);
  assertEquals(await rem.json(), { removed: true });
  assertEquals(await visibleTo(bob), []);
  assertEquals(await visibleTo(alice), []);
});

Deno.test('friends: a self-request is 422 self_request', LOOSE, async () => {
  const alice = await newUser();
  await expectError(
    await call(app, REQUEST, alice.token, { username: alice.username }),
    422,
    'self_request',
  );
  await expectError(
    await call(app, REQUEST, alice.token, { username: ` ${alice.username.toUpperCase()} ` }),
    422,
    'self_request',
  );
  assertEquals(await visibleTo(alice), []);
});

Deno.test('friends: a duplicate request is idempotent', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  const first = await call(app, REQUEST, alice.token, { username: bob.username });
  const second = await call(app, REQUEST, alice.token, { username: bob.username });
  assertEquals(first.status, 200);
  assertEquals(second.status, 200);
  assertEquals(await second.json(), await first.json());
  assertEquals(await visibleTo(alice), [{ status: 'pending', requested_by: alice.id }]);
});

Deno.test('friends: requesting someone who already asked you accepts', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  const back = await call(app, REQUEST, bob.token, { username: alice.username });
  assertEquals(back.status, 200);
  assertEquals(await back.json(), { friendId: alice.id, status: 'accepted' });
  assertEquals(await visibleTo(alice), [{ status: 'accepted', requested_by: alice.id }]);
});

Deno.test('friends: requesting an existing friend reports accepted', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  await (await call(app, RESPOND, bob.token, { userId: alice.id, accept: true })).body?.cancel();
  const again = await call(app, REQUEST, alice.token, { username: bob.username });
  assertEquals(await again.json(), { friendId: bob.id, status: 'accepted' });
});

Deno.test('friends: an unknown username is 404 user_not_found', LOOSE, async () => {
  const alice = await newUser();
  await expectError(
    await call(app, REQUEST, alice.token, { username: 'nobody_has_this_1' }),
    404,
    'user_not_found',
  );
});

Deno.test('friends: the requester cannot accept their own request', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  await expectError(
    await call(app, RESPOND, alice.token, { userId: bob.id, accept: true }),
    403,
    'not_recipient',
  );
  assertEquals(await visibleTo(bob), [{ status: 'pending', requested_by: alice.id }]);
});

Deno.test('friends: declining removes the request for both sides', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  const declined = await call(app, RESPOND, bob.token, { userId: alice.id, accept: false });
  assertEquals(declined.status, 200);
  assertEquals(await declined.json(), { friendId: alice.id, status: 'declined' });
  assertEquals(await visibleTo(alice), []);
  assertEquals(await visibleTo(bob), []);
});

Deno.test('friends: responding with no request is 404 request_not_found', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await expectError(
    await call(app, RESPOND, bob.token, { userId: alice.id, accept: true }),
    404,
    'request_not_found',
  );
  await expectError(
    await call(app, RESPOND, bob.token, { userId: bob.id, accept: true }),
    404,
    'request_not_found',
  );
});

Deno.test('friends: declining an accepted friendship is 409 already_friends', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  await (await call(app, RESPOND, bob.token, { userId: alice.id, accept: true })).body?.cancel();
  await expectError(
    await call(app, RESPOND, bob.token, { userId: alice.id, accept: false }),
    409,
    'already_friends',
  );
  assertEquals(await visibleTo(alice), [{ status: 'accepted', requested_by: alice.id }]);
});

Deno.test('friends: a caller without a profile is 403 profile_required', LOOSE, async () => {
  const bob = await newUser();
  const noProfile = await createTestUser(stack);
  await expectError(
    await call(app, REQUEST, noProfile.token, { username: bob.username }),
    403,
    'profile_required',
  );
});

Deno.test('friends: removing twice reports removed false the second time', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  await (await call(app, RESPOND, bob.token, { userId: alice.id, accept: true })).body?.cancel();
  assertEquals(await (await call(app, REMOVE, bob.token, { userId: alice.id })).json(), {
    removed: true,
  });
  const second = await call(app, REMOVE, bob.token, { userId: alice.id });
  assertEquals(second.status, 200);
  assertEquals(await second.json(), { removed: false });
});

Deno.test('friends: the requester can withdraw a pending request with remove', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  assertEquals(await (await call(app, REMOVE, alice.token, { userId: bob.id })).json(), {
    removed: true,
  });
  assertEquals(await visibleTo(bob), []);
});

Deno.test('friends: bad bodies are 400 bad_request', LOOSE, async () => {
  const alice = await newUser();
  const id = crypto.randomUUID();
  const cases: [string, unknown][] = [
    [REQUEST, {}],
    [REQUEST, { username: 42 }],
    [REQUEST, { username: 'x'.repeat(65) }],
    [RESPOND, { userId: 'x', accept: true }],
    [RESPOND, { userId: id, accept: 'yes' }],
    [RESPOND, { userId: id }],
    [RESPOND, { accept: true }],
    [REMOVE, { userId: 'x' }],
    [REMOVE, { userId: 42 }],
    [REMOVE, {}],
  ];
  for (const [path, body] of cases) {
    await expectError(await call(app, path, alice.token, body), 400, 'bad_request');
  }
});

Deno.test('friends: every route needs a token', LOOSE, async () => {
  for (const path of [REQUEST, RESPOND, REMOVE]) {
    await expectError(await call(app, path, null, {}), 401, 'unauthorized');
  }
});

Deno.test('friends: a third user cannot see, accept or remove a friendship', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  const carol = await newUser();
  await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();

  assertEquals(await visibleTo(carol), []);
  // Carol can only ever act on pairs she is part of: her id comes from her token.
  await expectError(
    await call(app, RESPOND, carol.token, { userId: alice.id, accept: true }),
    404,
    'request_not_found',
  );
  assertEquals(await (await call(app, REMOVE, carol.token, { userId: alice.id })).json(), {
    removed: false,
  });
  assertEquals(await visibleTo(bob), [{ status: 'pending', requested_by: alice.id }]);
});

Deno.test(
  'friends: a client cannot write friendships or call the functions directly',
  LOOSE,
  async () => {
    const alice = await newUser();
    const bob = await newUser();
    const client = userClient(stack, alice.token);
    const [a, b] = [alice.id, bob.id].sort();
    const insert = await client
      .from('friendships')
      .insert({ user_a: a, user_b: b, requested_by: bob.id, status: 'accepted' });
    assertEquals(insert.error?.code, '42501');
    const rpc = await client.rpc('request_friend', {
      p_requester: bob.id,
      p_username: alice.username,
    });
    assertEquals(rpc.error?.code, '42501');
    assertEquals(await visibleTo(alice), []);
  },
);

Deno.test('friends: a new request sends one push to the other person', LOOSE, async () => {
  const push = recordingPush();
  const pushing = appFor(stack, { push });
  const alice = await newUser();
  const bob = await newUser();

  await (await call(pushing, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  assertEquals(push.calls, [
    {
      userIds: [bob.id],
      notification: {
        title: 'Friend request',
        body: `@${alice.username} wants to be friends`,
        data: { url: '/friends' },
      },
    },
  ]);

  // A duplicate request is not news.
  await (await call(pushing, REQUEST, alice.token, { username: bob.username })).body?.cancel();
  assertEquals(push.calls.length, 1);
});

Deno.test(
  'friends: asking back (auto-accept) and failed requests send no push',
  LOOSE,
  async () => {
    const push = recordingPush();
    const pushing = appFor(stack, { push });
    const alice = await newUser();
    const bob = await newUser();
    await (await call(app, REQUEST, alice.token, { username: bob.username })).body?.cancel();

    await (await call(pushing, REQUEST, bob.token, { username: alice.username })).body?.cancel();
    await (await call(pushing, REQUEST, bob.token, { username: bob.username })).body?.cancel();
    await (
      await call(pushing, REQUEST, bob.token, { username: 'nobody_has_this_1' })
    ).body?.cancel();
    assertEquals(push.calls, []);
  },
);

Deno.test('friends: a push that fails does not fail the request', LOOSE, async () => {
  const failing = appFor(stack, {
    push: { notifyUsers: () => Promise.reject(new Error('push exploded')) },
  });
  const alice = await newUser();
  const bob = await newUser();
  const res = await call(failing, REQUEST, alice.token, { username: bob.username });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { friendId: bob.id, status: 'pending' });
});
