import { assert, assertEquals } from '@std/assert';
import { ECONOMY, RULES_VERSION } from '../../_shared/game-core.ts';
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
const app = appFor(stack);
const admin = adminClient(stack);
const CLAIM = '/api/profile/claim';
const REFILL = '/api/wallet/refill';

async function balanceOf(u: TestUser): Promise<number> {
  const { data, error } = await userClient(stack, u.token)
    .from('accounts')
    .select('balance')
    .single();
  if (error) throw error;
  return data.balance as number;
}

/** Moves coins from the user to the house, the way a lost stake will in Phase 3. */
async function drainTo(u: TestUser, target: number): Promise<void> {
  const [own, bank] = await Promise.all([
    admin.from('accounts').select('id, balance').eq('user_id', u.id).single(),
    admin.from('accounts').select('id').eq('kind', 'house').single(),
  ]);
  if (own.error) throw own.error;
  if (bank.error) throw bank.error;
  const mine = own.data;
  const house = bank.data;
  const amount = (mine.balance as number) - target;
  const { error } = await admin.rpc('post_txn', {
    p_kind: 'stake_lock',
    p_match_id: null,
    p_idempotency_key: `test:drain:${u.id}:${crypto.randomUUID()}`,
    p_entries: [
      { account_id: mine.id, amount: -amount },
      { account_id: house.id, amount },
    ],
  });
  if (error) throw error;
}

async function newPlayer(): Promise<TestUser> {
  return claimProfile(app, await createTestUser(stack));
}

Deno.test('claim grants the starter coins', LOOSE, async () => {
  const user = await newPlayer();
  assertEquals(await balanceOf(user), ECONOMY.STARTER_GRANT);
});

Deno.test('claim records the accepted rules version', LOOSE, async () => {
  const user = await newPlayer();
  const { data } = await admin
    .from('profiles')
    .select('rules_accepted_version')
    .eq('id', user.id)
    .single();
  assertEquals(data?.rules_accepted_version, RULES_VERSION);
});

Deno.test('claim without a rules version is a bad request and creates nothing', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await call(app, CLAIM, user.token, { username: user.username });
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error.code, 'bad_request');
  const profile = await admin.from('profiles').select('id').eq('id', user.id);
  const account = await admin.from('accounts').select('id').eq('user_id', user.id);
  assertEquals(profile.data, []);
  assertEquals(account.data, []);
});

Deno.test('claim with another rules version is refused and creates nothing', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await call(app, CLAIM, user.token, {
    username: user.username,
    rulesVersion: RULES_VERSION + 1,
  });
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error.code, 'rules_version_mismatch');
  const profile = await admin.from('profiles').select('id').eq('id', user.id);
  assertEquals(profile.data, []);
});

Deno.test('a repeated claim does not grant twice', LOOSE, async () => {
  const user = await newPlayer();
  await claimProfile(app, user);
  assertEquals(await balanceOf(user), ECONOMY.STARTER_GRANT);
  const txns = await userClient(stack, user.token).from('ledger_txns').select('kind');
  assertEquals(txns.data, [{ kind: 'grant' }]);
});

Deno.test('refill needs a token', LOOSE, async () => {
  const res = await call(app, REFILL, null, {});
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test('refill without a profile is refused', LOOSE, async () => {
  const user = await createTestUser(stack);
  const res = await call(app, REFILL, user.token, {});
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error.code, 'profile_required');
});

Deno.test('no refill at a full balance', LOOSE, async () => {
  const user = await newPlayer();
  const res = await call(app, REFILL, user.token, {});
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error.code, 'refill_not_needed');
  assertEquals(await balanceOf(user), ECONOMY.STARTER_GRANT);
});

Deno.test('no refill at exactly the threshold', LOOSE, async () => {
  const user = await newPlayer();
  await drainTo(user, ECONOMY.REFILL_THRESHOLD);
  const res = await call(app, REFILL, user.token, {});
  assertEquals(res.status, 409);
  assertEquals((await res.json()).error.code, 'refill_not_needed');
});

Deno.test('refill below the threshold adds the refill amount', LOOSE, async () => {
  const user = await newPlayer();
  const low = ECONOMY.REFILL_THRESHOLD - 1;
  await drainTo(user, low);
  const before = Date.now();
  const res = await call(app, REFILL, user.token, {});
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.balance, low + ECONOMY.REFILL_AMOUNT);
  assertEquals(await balanceOf(user), low + ECONOMY.REFILL_AMOUNT);
  const waitMs = new Date(body.nextRefillAt).getTime() - before;
  const cooldownMs = ECONOMY.REFILL_COOLDOWN_H * 3_600_000;
  assert(Math.abs(waitMs - cooldownMs) < 60_000, `nextRefillAt is off: ${waitMs}`);
});

Deno.test('a second refill inside the cooldown is refused', LOOSE, async () => {
  const user = await newPlayer();
  await drainTo(user, 10);
  const first = await call(app, REFILL, user.token, {});
  assertEquals(first.status, 200);
  await first.body?.cancel();
  await drainTo(user, 10);
  const second = await call(app, REFILL, user.token, {});
  assertEquals(second.status, 409);
  assertEquals((await second.json()).error.code, 'refill_cooldown');
  assertEquals(await balanceOf(user), 10);
});

Deno.test('two refills at once post exactly one', LOOSE, async () => {
  const user = await newPlayer();
  const low = ECONOMY.REFILL_THRESHOLD - 1;
  await drainTo(user, low);
  const results = await Promise.all([
    call(app, REFILL, user.token, {}),
    call(app, REFILL, user.token, {}),
  ]);
  const statuses = results.map((r) => r.status).sort();
  await Promise.all(results.map((r) => r.body?.cancel()));
  assertEquals(statuses, [200, 409]);
  assertEquals(await balanceOf(user), low + ECONOMY.REFILL_AMOUNT);
});

Deno.test('the refill ignores anything in the body', LOOSE, async () => {
  const user = await newPlayer();
  const low = ECONOMY.REFILL_THRESHOLD - 1;
  await drainTo(user, low);
  const res = await call(app, REFILL, user.token, {
    amount: 1_000_000,
    userId: 'someone-else',
  });
  assertEquals(res.status, 200);
  assertEquals((await res.json()).balance, low + ECONOMY.REFILL_AMOUNT);
});

Deno.test('clients cannot write the wallet', LOOSE, async () => {
  const user = await newPlayer();
  const client = userClient(stack, user.token);
  const update = await client.from('accounts').update({ balance: 999_999 }).eq('user_id', user.id);
  assert(update.error, 'updating a balance must fail');
  const insert = await client.from('ledger_entries').insert({
    txn_id: 1,
    account_id: 1,
    amount: 5,
  });
  assert(insert.error, 'inserting an entry must fail');
  const rpc = await client.rpc('post_txn', {
    p_kind: 'grant',
    p_match_id: null,
    p_idempotency_key: 'client',
    p_entries: [],
  });
  assert(rpc.error, 'calling post_txn must fail');
  const refill = await client.rpc('claim_refill', { p_user_id: user.id });
  assert(refill.error, 'calling claim_refill must fail');
  assertEquals(await balanceOf(user), ECONOMY.STARTER_GRANT);
});

Deno.test("a user cannot read someone else's wallet", LOOSE, async () => {
  const a = await newPlayer();
  const b = await newPlayer();
  const client = userClient(stack, a.token);
  const accounts = await client.from('accounts').select('user_id');
  assertEquals(accounts.data, [{ user_id: a.id }]);
  const other = await client.from('accounts').select('balance').eq('user_id', b.id);
  assertEquals(other.data, []);
  const entries = await client.from('ledger_entries').select('amount');
  assertEquals(entries.data, [{ amount: ECONOMY.STARTER_GRANT }]);
});

Deno.test('the ledger still sums to zero', LOOSE, async () => {
  const { data, error } = await admin.rpc('ledger_invariant');
  assertEquals(error, null);
  assertEquals(data, 0);
});
