import { assertEquals } from '@std/assert';
import { RULES_VERSION } from '../../_shared/game-core.ts';
import {
  appFor,
  call,
  claimProfile,
  createTestUser,
  LOOSE,
  readStack,
  userClient,
} from './stack.ts';

const stack = readStack();
const app = appFor(stack);
const CLAIM = '/api/profile/claim';
/** A claim that accepts the current rules, as the app sends it. */
const claim = (token: string | null, body: Record<string, unknown>) =>
  call(app, CLAIM, token, { rulesVersion: RULES_VERSION, ...body });

Deno.test('claim creates the profile', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await claim(user.token, { username: user.username });
  assertEquals(res.status, 200);
  assertEquals(await res.json(), {
    profile: { id: user.id, username: user.username, displayName: user.username, avatarUrl: null },
  });
});

Deno.test('claim stores an optional display name', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await claim(user.token, {
    username: user.username,
    displayName: ' Ada L ',
  });
  assertEquals(res.status, 200);
  assertEquals((await res.json()).profile.displayName, 'Ada L');
});

Deno.test('claim normalizes case and surrounding spaces', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await claim(user.token, { username: `  ${user.username.toUpperCase()} ` });
  assertEquals(res.status, 200);
  assertEquals((await res.json()).profile.username, user.username);
});

Deno.test('the same claim twice returns the same profile', LOOSE, async () => {
  const user = await createTestUser(stack);
  const first = await claim(user.token, { username: user.username });
  const second = await claim(user.token, { username: user.username });
  assertEquals(first.status, 200);
  assertEquals(second.status, 200);
  assertEquals(await second.json(), await first.json());
});

Deno.test("claiming someone else's username is 409 username_taken", LOOSE, async () => {
  const owner = await claimProfile(app, await createTestUser(stack));
  const other = await createTestUser(stack);
  const res = await claim(other.token, { username: owner.username });
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error.code, 'username_taken');
});

Deno.test('a username that breaks the rules is 422 invalid_username', LOOSE, async () => {
  const user = await createTestUser(stack);
  for (const username of ['ab', 'has space', 'dash-ed', 'x'.repeat(21)]) {
    const res = await claim(user.token, { username });
    assertEquals(res.status, 422, username);
    assertEquals((await res.json()).error.code, 'invalid_username');
  }
});

Deno.test('a display name over 40 characters is 422 invalid_display_name', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await claim(user.token, {
    username: user.username,
    displayName: 'x'.repeat(41),
  });
  assertEquals(res.status, 422);
  assertEquals((await res.json()).error.code, 'invalid_display_name');
});

Deno.test('claiming a different name after claiming is 409 profile_exists', LOOSE, async () => {
  const user = await claimProfile(app, await createTestUser(stack));
  const res = await claim(user.token, { username: `${user.username}_2` });
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error.code, 'profile_exists');
});

Deno.test('no token, a garbage token and an API key are all 401', LOOSE, async () => {
  for (const token of [null, 'not-a-jwt', stack.publishableKey, stack.secretKey]) {
    const res = await claim(token, { username: 'abc' });
    assertEquals(res.status, 401);
    assertEquals((await res.json()).error.code, 'unauthorized');
  }
});

Deno.test('a body cannot claim a profile for another user', LOOSE, async () => {
  const caller = await createTestUser(stack);
  const victim = await createTestUser(stack);
  const res = await claim(caller.token, {
    username: caller.username,
    userId: victim.id,
    p_user_id: victim.id,
    id: victim.id,
  });
  assertEquals(res.status, 200);
  assertEquals((await res.json()).profile.id, caller.id);
});

Deno.test('a client cannot change its username through PostgREST', LOOSE, async () => {
  const user = await claimProfile(app, await createTestUser(stack));
  const { error } = await userClient(stack, user.token)
    .from('profiles')
    .update({ username: 'renamed_x' })
    .eq('id', user.id);
  assertEquals(error?.code, '42501');
});

Deno.test('a client can change its display name through PostgREST', LOOSE, async () => {
  const user = await claimProfile(app, await createTestUser(stack));
  const client = userClient(stack, user.token);
  const updated = await client.from('profiles').update({ display_name: 'New' }).eq('id', user.id);
  assertEquals(updated.error, null);
  const read = await client.from('profiles').select('display_name').eq('id', user.id).single();
  assertEquals(read.data, { display_name: 'New' });
});

Deno.test('a client cannot call claim_profile directly', LOOSE, async () => {
  const user = await createTestUser(stack);
  const { error } = await userClient(stack, user.token).rpc('claim_profile', {
    p_user_id: user.id,
    p_username: user.username,
  });
  assertEquals(error?.code, '42501');
});
