import { assertEquals } from '@std/assert';
import { createExpoPushSender, createSupabaseTokenStore } from '../../_shared/push.ts';
import {
  adminClient,
  appFor,
  claimProfile,
  createTestUser,
  LOOSE,
  readStack,
  userClient,
} from './stack.ts';

const stack = readStack();
const app = appFor(stack);
const store = createSupabaseTokenStore(adminClient(stack));
const newUser = async () => claimProfile(app, await createTestUser(stack));
const tokenFor = (label: string) => `ExponentPushToken[${label}-${crypto.randomUUID()}]`;

Deno.test(
  'push tokens: the store lists tokens the phones registered, per user',
  LOOSE,
  async () => {
    const alice = await newUser();
    const bob = await newUser();
    const aliceToken = tokenFor('alice');
    const bobToken = tokenFor('bob');
    // Registered the way the app does it: the user's own insert under RLS.
    for (const [user, token] of [
      [alice, aliceToken],
      [bob, bobToken],
    ] as const) {
      const { error } = await userClient(stack, user.token).from('push_tokens').upsert(
        { user_id: user.id, token, platform: 'ios' },
        {
          onConflict: 'user_id,token',
          ignoreDuplicates: true,
        },
      );
      assertEquals(error, null);
    }

    assertEquals(await store.listTokens([alice.id]), [aliceToken]);
    assertEquals(
      (await store.listTokens([alice.id, bob.id])).sort(),
      [aliceToken, bobToken].sort(),
    );
    assertEquals(await store.listTokens([crypto.randomUUID()]), []);
  },
);

Deno.test('push tokens: registering the same token twice is fine', LOOSE, async () => {
  const alice = await newUser();
  const token = tokenFor('twice');
  const client = userClient(stack, alice.token);
  for (let i = 0; i < 2; i += 1) {
    const { error } = await client.from('push_tokens').upsert(
      { user_id: alice.id, token, platform: 'ios' },
      {
        onConflict: 'user_id,token',
        ignoreDuplicates: true,
      },
    );
    assertEquals(error, null);
  }
  assertEquals(await store.listTokens([alice.id]), [token]);
});

Deno.test(
  'push tokens: a dead token reported by Expo is removed from the table',
  LOOSE,
  async () => {
    const alice = await newUser();
    const good = tokenFor('good');
    const gone = tokenFor('gone');
    const client = userClient(stack, alice.token);
    for (const token of [good, gone]) {
      await client.from('push_tokens').insert({ user_id: alice.id, token, platform: 'ios' });
    }

    const fakeExpo: typeof fetch = (_url, init) => {
      const messages = JSON.parse(String(init?.body)) as { to: string }[];
      return Promise.resolve(
        Response.json({
          data: messages.map((m) =>
            m.to === gone
              ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
              : { status: 'ok', id: '1' },
          ),
        }),
      );
    };
    const result = await createExpoPushSender({ tokens: store, fetch: fakeExpo }).notifyUsers(
      [alice.id],
      { title: 'Friend request', body: '@x wants to be friends', data: { url: '/friends' } },
    );
    assertEquals(result, { sent: 1, removed: 1 });
    assertEquals(await store.listTokens([alice.id]), [good]);
  },
);

Deno.test('push tokens: a user can delete their own token and not read others', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  const token = tokenFor('mine');
  const aliceClient = userClient(stack, alice.token);
  await aliceClient.from('push_tokens').insert({ user_id: alice.id, token, platform: 'ios' });

  const seenByBob = await userClient(stack, bob.token).from('push_tokens').select('token');
  assertEquals(seenByBob.data, []);

  // This is what sign-out does.
  const removed = await aliceClient
    .from('push_tokens')
    .delete()
    .eq('user_id', alice.id)
    .eq('token', token);
  assertEquals(removed.error, null);
  assertEquals(await store.listTokens([alice.id]), []);
});
