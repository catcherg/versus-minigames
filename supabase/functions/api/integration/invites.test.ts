import { assert, assertEquals } from '@std/assert';
import { isInviteCode } from '../lib/invite-code.ts';
import {
  adminClient,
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
// The injected clock. It is the real time, read once: the database compares an invite's expiry
// with its own clock, so a fixed date here made every invite expired a week after that date.
const NOW = new Date();
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const app = appFor(stack, { inviteBaseUrl: 'https://invite.test', now: () => NOW });
const CREATE = '/api/invites';
const ACCEPT = '/api/invites/accept';

const newUser = async () => claimProfile(app, await createTestUser(stack));

async function createInvite(user: TestUser): Promise<string> {
  const res = await call(app, CREATE, user.token, {});
  assertEquals(res.status, 200);
  return (await res.json()).code;
}

async function friendshipsOf(user: TestUser) {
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

Deno.test('invites: create returns a code, an https link and a 7-day expiry', LOOSE, async () => {
  const alice = await newUser();
  const res = await call(app, CREATE, alice.token, {});
  assertEquals(res.status, 200);
  const body = await res.json();
  assert(isInviteCode(body.code), body.code);
  assertEquals(body.url, `https://invite.test/i/${body.code}`);
  assertEquals(body.expiresAt, new Date(NOW.getTime() + WEEK_MS).toISOString());
  assertEquals(Object.keys(body).sort(), ['code', 'expiresAt', 'url']);

  // The inviter can read their own invite under RLS; nobody else can.
  const mine = await userClient(stack, alice.token).from('invites').select('code, inviter_id');
  assertEquals(mine.data, [{ code: body.code, inviter_id: alice.id }]);
  const bob = await newUser();
  const theirs = await userClient(stack, bob.token).from('invites').select('code');
  assertEquals(theirs.data, []);
});

Deno.test('invites: without an invite host the link uses the versus scheme', LOOSE, async () => {
  const alice = await newUser();
  const res = await call(appFor(stack, { inviteBaseUrl: null }), CREATE, alice.token, {});
  const body = await res.json();
  assertEquals(body.url, `versus://i/${body.code}`);
});

Deno.test('invites: a code collision is retried once with a new code', LOOSE, async () => {
  const alice = await newUser();
  const taken = await createInvite(alice);
  // First attempt reuses the taken code (all its characters), the retry gets fresh bytes.
  let calls = 0;
  const alphabet = '0123456789abcdefghjkmnpqrstvwxyz';
  const colliding = appFor(stack, {
    inviteBaseUrl: null,
    randomBytes: (n) => {
      calls += 1;
      if (calls === 1) return Uint8Array.from([...taken].map((ch) => alphabet.indexOf(ch)));
      return crypto.getRandomValues(new Uint8Array(n));
    },
  });
  const res = await call(colliding, CREATE, alice.token, {});
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(calls, 2);
  assert(body.code !== taken);
});

Deno.test('invites: two collisions in a row are 500 internal', LOOSE, async () => {
  const alice = await newUser();
  const taken = await createInvite(alice);
  const alphabet = '0123456789abcdefghjkmnpqrstvwxyz';
  const stuck = appFor(stack, {
    randomBytes: () => Uint8Array.from([...taken].map((ch) => alphabet.indexOf(ch))),
  });
  await expectError(await call(stuck, CREATE, alice.token, {}), 500, 'internal');
});

Deno.test('invites: creating needs a profile', LOOSE, async () => {
  const noProfile = await createTestUser(stack);
  await expectError(await call(app, CREATE, noProfile.token, {}), 403, 'profile_required');
});

Deno.test('invites: accepting makes the two users friends', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  const code = await createInvite(alice);

  const res = await call(app, ACCEPT, bob.token, { code });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), {
    inviter: {
      id: alice.id,
      username: alice.username,
      displayName: alice.username,
      avatarUrl: null,
    },
    status: 'accepted',
  });
  assertEquals(await friendshipsOf(alice), [{ status: 'accepted', requested_by: alice.id }]);
  assertEquals(await friendshipsOf(bob), [{ status: 'accepted', requested_by: alice.id }]);
});

Deno.test('invites: the code is trimmed and lower-cased', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  const code = await createInvite(alice);
  const res = await call(app, ACCEPT, bob.token, { code: `  ${code.toUpperCase()} ` });
  assertEquals(res.status, 200);
  await res.body?.cancel();
});

Deno.test('invites: accepting your own invite is 422 own_invite', LOOSE, async () => {
  const alice = await newUser();
  const code = await createInvite(alice);
  await expectError(await call(app, ACCEPT, alice.token, { code }), 422, 'own_invite');
});

Deno.test(
  'invites: a used invite is 409 for someone else and 200 again for the same user',
  LOOSE,
  async () => {
    const alice = await newUser();
    const bob = await newUser();
    const carol = await newUser();
    const code = await createInvite(alice);
    const first = await call(app, ACCEPT, bob.token, { code });
    assertEquals(first.status, 200);

    await expectError(await call(app, ACCEPT, carol.token, { code }), 409, 'invite_used');
    assertEquals(await friendshipsOf(carol), []);

    const again = await call(app, ACCEPT, bob.token, { code });
    assertEquals(again.status, 200);
    assertEquals(await again.json(), await first.json());
  },
);

Deno.test('invites: an expired invite is 410 invite_expired', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  const code = `expired${crypto.randomUUID().replaceAll('-', '').slice(0, 3)}`.replace(
    /[ilou]/g,
    'x',
  );
  const inserted = await adminClient(stack)
    .from('invites')
    .insert({
      code,
      inviter_id: alice.id,
      expires_at: new Date(Date.now() - 60_000).toISOString(),
    });
  assertEquals(inserted.error, null);
  await expectError(await call(app, ACCEPT, bob.token, { code }), 410, 'invite_expired');
  assertEquals(await friendshipsOf(bob), []);
});

Deno.test('invites: unknown and malformed codes are all 404 invite_not_found', LOOSE, async () => {
  const bob = await newUser();
  for (const code of [
    '0000000000',
    'short',
    'has space!',
    'x'.repeat(64),
    "'; drop table invites;--",
  ]) {
    await expectError(await call(app, ACCEPT, bob.token, { code }), 404, 'invite_not_found');
  }
});

Deno.test('invites: a missing or non-string code is 400 bad_request', LOOSE, async () => {
  const bob = await newUser();
  for (const body of [{}, { code: 42 }, { code: null }, { code: 'x'.repeat(65) }]) {
    await expectError(await call(app, ACCEPT, bob.token, body), 400, 'bad_request');
  }
});

Deno.test('invites: accepting upgrades an existing pending request', LOOSE, async () => {
  const alice = await newUser();
  const bob = await newUser();
  await (
    await call(app, '/api/friends/request', bob.token, { username: alice.username })
  ).body?.cancel();
  const code = await createInvite(alice);
  const res = await call(app, ACCEPT, bob.token, { code });
  assertEquals(res.status, 200);
  await res.body?.cancel();
  assertEquals(await friendshipsOf(alice), [{ status: 'accepted', requested_by: bob.id }]);
});

Deno.test('invites: accepting needs a profile, and leaves the invite unused', LOOSE, async () => {
  const alice = await newUser();
  const noProfile = await createTestUser(stack);
  const bob = await newUser();
  const code = await createInvite(alice);
  await expectError(await call(app, ACCEPT, noProfile.token, { code }), 403, 'profile_required');
  // Still usable afterwards: this is the "sign up, then accept" path.
  const res = await call(app, ACCEPT, bob.token, { code });
  assertEquals(res.status, 200);
  await res.body?.cancel();
});

Deno.test('invites: both routes need a token', LOOSE, async () => {
  for (const path of [CREATE, ACCEPT]) {
    await expectError(await call(app, path, null, {}), 401, 'unauthorized');
  }
});

Deno.test('invites: a client cannot create or use invites directly', LOOSE, async () => {
  const alice = await newUser();
  const client = userClient(stack, alice.token);
  const insert = await client.from('invites').insert({
    code: 'directwrite',
    inviter_id: alice.id,
    expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  assertEquals(insert.error?.code, '42501');
  const rpc = await client.rpc('accept_invite', { p_user: alice.id, p_code: '0000000000' });
  assertEquals(rpc.error?.code, '42501');
});
