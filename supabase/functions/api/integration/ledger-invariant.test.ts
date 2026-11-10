// Task 2.4: random money sequences against the local stack. After every step the ledger must sum
// to zero, nothing but the mint may be negative, and every balance must match a model that the
// test keeps on its own. It calls the SQL functions directly: this is about the ledger, not HTTP.
// Replay a failure with LEDGER_SEED=<n>; change the length with LEDGER_STEPS=<n>.
import { assert, assertEquals } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ECONOMY, RULES_VERSION } from '../../_shared/game-core.ts';
import { adminClient, LOOSE, readStack } from './stack.ts';

const HOUR_MS = 3_600_000;
const COOLDOWN_MS = ECONOMY.REFILL_COOLDOWN_H * HOUR_MS;

type Entry = { account_id: number; amount: number };
type Player = { id: string; accountId: number; balance: number; lastRefillMs: number | null };
type Spend = { key: string; entries: Entry[]; txnId: number };

export type Model = {
  players: Player[];
  houseId: number;
  house: number;
  /** Coins the mint has issued in this run (grants and refills). */
  issued: number;
  /** Pretend time added to the database clock for this step, so refills can cross the cooldown. */
  clockMs: number;
  lastSpend: Spend | null;
  refills: { posted: number; cooldown: number };
};

export type Ctx = {
  admin: SupabaseClient;
  model: Model;
  rnd: () => number;
  /** Unique per run and step, for idempotency keys and usernames. */
  tag: string;
};

export type Op = {
  name: string;
  /** Relative chance of being picked. */
  weight: number;
  /** False when the model has nothing this operation could act on. */
  ready: (model: Model) => boolean;
  /** Runs one step against the database and updates the model with what must have happened. */
  run: (ctx: Ctx) => Promise<void>;
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const int = (rnd: () => number, min: number, max: number) =>
  min + Math.floor(rnd() * (max - min + 1));
const pick = <T>(rnd: () => number, items: T[]): T => items[Math.floor(rnd() * items.length)];

function transfer(from: number, to: number, amount: number): Entry[] {
  return [
    { account_id: from, amount: -amount },
    { account_id: to, amount },
  ];
}

function postTxn(admin: SupabaseClient, key: string, entries: Entry[]) {
  return admin.rpc('post_txn', {
    p_kind: 'stake_lock',
    p_match_id: null,
    p_idempotency_key: key,
    p_entries: entries,
  });
}

const grant: Op = {
  name: 'grant',
  weight: 2,
  ready: () => true,
  async run({ admin, model, tag }) {
    const created = await admin.auth.admin.createUser({
      email: `inv-${crypto.randomUUID()}@example.com`,
      email_confirm: true,
    });
    if (created.error) throw created.error;
    const id = created.data.user.id;
    const claim = await admin.rpc('claim_profile', {
      p_user_id: id,
      p_username: `i_${id.replaceAll('-', '').slice(0, 14)}`,
      p_display_name: null,
      p_rules_version: RULES_VERSION,
    });
    assertEquals(claim.error, null, `${tag}: claim_profile`);
    const account = await admin.from('accounts').select('id').eq('user_id', id).single();
    if (account.error) throw account.error;
    model.players.push({
      id,
      accountId: account.data.id as number,
      balance: ECONOMY.STARTER_GRANT,
      lastRefillMs: null,
    });
    model.issued += ECONOMY.STARTER_GRANT;
  },
};

/** Stands in for lost stakes until task 3.4 adds lock, settle and refund. */
const spend: Op = {
  name: 'spend',
  weight: 5,
  ready: (m) => m.players.some((p) => p.balance > 0),
  async run({ admin, model, rnd, tag }) {
    const player = pick(
      rnd,
      model.players.filter((p) => p.balance > 0),
    );
    // One time in four, spend down to under the refill threshold so refills become reachable.
    const keep =
      rnd() < 0.25 ? int(rnd, 0, Math.min(ECONOMY.REFILL_THRESHOLD - 1, player.balance - 1)) : null;
    const amount = keep === null ? int(rnd, 1, player.balance) : player.balance - keep;
    const entries = transfer(player.accountId, model.houseId, amount);
    const key = `inv:${tag}`;
    const res = await postTxn(admin, key, entries);
    assertEquals(res.error, null, `${tag}: spend ${amount} of ${player.balance}`);
    player.balance -= amount;
    model.house += amount;
    model.lastSpend = { key, entries, txnId: res.data as number };
  },
};

const overdraw: Op = {
  name: 'overdraw',
  weight: 1,
  ready: (m) => m.players.length > 0,
  async run({ admin, model, rnd, tag }) {
    const player = pick(rnd, model.players);
    const amount = player.balance + int(rnd, 1, 500);
    const res = await postTxn(
      admin,
      `inv:${tag}`,
      transfer(player.accountId, model.houseId, amount),
    );
    assertEquals(res.error?.message, 'insufficient_funds', `${tag}: overdraw must be refused`);
  },
};

const replay: Op = {
  name: 'replay',
  weight: 1,
  ready: (m) => m.lastSpend !== null,
  async run({ admin, model, tag }) {
    const last = model.lastSpend as Spend;
    const res = await postTxn(admin, last.key, last.entries);
    assertEquals(res.error, null, `${tag}: replay`);
    assertEquals(res.data, last.txnId, `${tag}: a replayed key returns the first txn`);
  },
};

const unbalanced: Op = {
  name: 'unbalanced',
  weight: 1,
  ready: (m) => m.players.length > 0,
  async run({ admin, model, rnd, tag }) {
    const player = pick(rnd, model.players);
    const entries = transfer(player.accountId, model.houseId, int(rnd, 1, 100));
    entries[1].amount += int(rnd, 1, 50) * (rnd() < 0.5 ? 1 : -1);
    const res = await postTxn(admin, `inv:${tag}`, entries);
    assertEquals(res.error?.message, 'ledger_unbalanced', `${tag}: unbalanced must be refused`);
  },
};

const refill: Op = {
  name: 'refill',
  weight: 3,
  ready: (m) => m.players.length > 0,
  async run({ admin, model, rnd, tag }) {
    const low = model.players.filter((p) => p.balance < ECONOMY.REFILL_THRESHOLD);
    const player = low.length > 0 && rnd() < 0.7 ? pick(rnd, low) : pick(rnd, model.players);
    const expected =
      player.balance >= ECONOMY.REFILL_THRESHOLD
        ? 'refill_not_needed'
        : player.lastRefillMs !== null && model.clockMs < player.lastRefillMs + COOLDOWN_MS
          ? 'refill_cooldown'
          : null;
    // Minutes of slack on both sides keep the real clock from deciding a boundary case.
    const res = await admin.rpc('claim_refill', {
      p_user_id: player.id,
      p_now: new Date(Date.now() + model.clockMs).toISOString(),
    });
    assertEquals(res.error?.message ?? null, expected, `${tag}: refill at ${player.balance}`);
    if (expected === 'refill_cooldown') model.refills.cooldown++;
    if (expected === null) {
      player.balance += ECONOMY.REFILL_AMOUNT;
      player.lastRefillMs = 0; // the txn is stamped with the real database time, offset 0
      model.issued += ECONOMY.REFILL_AMOUNT;
      model.refills.posted++;
      assertEquals((res.data as { balance: number }).balance, player.balance, `${tag}: balance`);
    }
  },
};

/** Task 3.4 passes [...PHASE_2_OPS, lockStake, settle, refund] and drops the `spend` stand-in. */
export const PHASE_2_OPS: Op[] = [grant, spend, overdraw, replay, unbalanced, refill];

async function check(
  admin: SupabaseClient,
  model: Model,
  start: { house: number; total: number },
  tag: string,
) {
  // The database is shared with other tests and earlier runs, so never read "all accounts":
  // the API caps a response at 1,000 rows. Ask for this run's accounts and for any negative one.
  const ids = [model.houseId, ...model.players.map((p) => p.accountId)];
  const [invariant, negative, accounts] = await Promise.all([
    admin.rpc('ledger_invariant'),
    admin.from('accounts').select('id').neq('kind', 'mint').lt('balance', 0).limit(1),
    admin.from('accounts').select('id, balance').in('id', ids),
  ]);
  assertEquals(invariant.error, null, tag);
  assertEquals(invariant.data, 0, `${tag}: ledger_invariant() must be 0`);
  assertEquals(negative.error, null, tag);
  assertEquals(negative.data, [], `${tag}: no user, escrow or house balance may be negative`);
  if (accounts.error) throw accounts.error;
  assertEquals(accounts.data.length, ids.length, `${tag}: every account of this run is read`);
  const byId = new Map(accounts.data.map((a) => [a.id as number, a]));
  for (const p of model.players) {
    assertEquals(byId.get(p.accountId)?.balance, p.balance, `${tag}: player ${p.id}`);
  }
  assertEquals(byId.get(model.houseId)?.balance, start.house + model.house, `${tag}: house`);
}

export async function runInvariant(
  ops: Op[],
  steps: number,
  seed: number,
): Promise<Record<string, number>> {
  const admin = adminClient(readStack());
  const rnd = mulberry32(seed);
  const run = crypto.randomUUID().slice(0, 8);
  const found = await admin.from('accounts').select('id, balance').eq('kind', 'house').single();
  if (found.error) throw found.error;
  const house = found.data;
  const start = { house: house.balance as number, total: 0 };
  const model: Model = {
    players: [],
    houseId: house.id as number,
    house: 0,
    issued: 0,
    clockMs: 0,
    lastSpend: null,
    refills: { posted: 0, cooldown: 0 },
  };
  const counts: Record<string, number> = {};

  for (let step = 0; step < steps; step++) {
    const tag = `seed ${seed} run ${run} step ${step}`;
    // The pretend clock is anywhere in the next 48 h, so about half the repeat refills fall
    // inside the cooldown. It never sits within 2.5 minutes of the 24 h boundary.
    model.clockMs = int(rnd, 0, 48 * 12) * 5 * 60_000 + 150_000;
    const ready = model.players.length === 0 ? [grant] : ops.filter((op) => op.ready(model));
    let roll = rnd() * ready.reduce((sum, op) => sum + op.weight, 0);
    const op = ready.find((o) => (roll -= o.weight) < 0) ?? ready[ready.length - 1];
    await op.run({ admin, model, rnd, tag: `${tag} ${op.name}` });
    counts[op.name] = (counts[op.name] ?? 0) + 1;
    await check(admin, model, start, `${tag} ${op.name}`);
  }
  // Every coin this run issued is either with a player or with the house.
  assertEquals(model.players.reduce((sum, p) => sum + p.balance, 0) + model.house, model.issued);
  return {
    ...counts,
    refillsPosted: model.refills.posted,
    refillsInCooldown: model.refills.cooldown,
  };
}

Deno.test('ledger invariant holds over random money sequences', LOOSE, async () => {
  const seed = Number(Deno.env.get('LEDGER_SEED') || Math.floor(Math.random() * 2 ** 31));
  const steps = Number(Deno.env.get('LEDGER_STEPS') || 1000);
  console.log(`ledger invariant: seed ${seed}, ${steps} steps`);
  const counts = await runInvariant(PHASE_2_OPS, steps, seed);
  console.log('ledger invariant: steps per operation', counts);
  if (steps >= 300) {
    assert(counts.refillsPosted > 0, 'the run must post at least one refill');
    assert(counts.refillsInCooldown > 0, 'the run must hit the cooldown at least once');
  }
});
