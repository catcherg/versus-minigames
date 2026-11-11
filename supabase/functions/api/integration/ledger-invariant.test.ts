// Tasks 2.4 and 3.4: random money sequences against the local stack: grants, refills, challenges,
// declines, cancels, expiries, accepts, settlements, draws, forfeits and voids. After every step
// the ledger must sum to zero, nothing but the mint may be negative, and every balance (players,
// house, each match's escrow) must match a model that the test keeps on its own. It calls the
// SQL functions directly: this is about the ledger, not HTTP.
// Replay a failure with LEDGER_SEED=<n>; change the length with LEDGER_STEPS=<n>.
import { assert, assertEquals } from '@std/assert';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ECONOMY, RULES_VERSION, settleAmounts } from '../../_shared/game-core.ts';
import { adminClient, LOOSE, readStack } from './stack.ts';

const HOUR_MS = 3_600_000;
const COOLDOWN_MS = ECONOMY.REFILL_COOLDOWN_H * HOUR_MS;

type Entry = { account_id: number; amount: number };
type Player = {
  id: string;
  username: string;
  accountId: number;
  balance: number;
  lastRefillMs: number | null;
};
/** An open match. `a` is the challenger. `escrow` is what its escrow account must hold. */
type Match = {
  id: string;
  a: Player;
  b: Player;
  stake: number;
  status: 'pending' | 'active';
  escrow: number;
};

export type Model = {
  players: Player[];
  houseId: number;
  house: number;
  /** Coins the mint has issued in this run (grants and refills). */
  issued: number;
  /** Pretend time added to the database clock for this step, so refills can cross the cooldown. */
  clockMs: number;
  refills: { posted: number; cooldown: number };
  /** Accepted friendships made in this run, as pair keys (smaller id first). */
  friends: Set<string>;
  /** Pending and active matches. A closed match moves to `closed`. */
  matches: Match[];
  /** Ids of closed matches: their escrow must stay empty. */
  closed: string[];
  outcomes: { wins: number; draws: number; forfeitWins: number; voids: number };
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
const { STAKE_STEP } = ECONOMY;
// The dev_tap row in `games` (migration 0003).
const GAME = { id: 'dev_tap', minStake: 10, maxStake: 500 };

/** Calls a SQL function that must succeed and returns its result. */
async function call<T>(
  admin: SupabaseClient,
  fn: string,
  args: Record<string, unknown>,
  tag: string,
): Promise<T> {
  const res = await admin.rpc(fn, args);
  assertEquals(res.error, null, `${tag}: ${fn}`);
  return res.data as T;
}

function closeMatch(model: Model, match: Match) {
  model.matches = model.matches.filter((m) => m !== match);
  model.closed.push(match.id);
}

async function befriend(admin: SupabaseClient, model: Model, a: Player, b: Player, tag: string) {
  const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
  if (model.friends.has(key)) return;
  await call(admin, 'request_friend', { p_requester: a.id, p_username: b.username }, tag);
  await call(admin, 'respond_friend', { p_responder: b.id, p_other: a.id, p_accept: true }, tag);
  model.friends.add(key);
}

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
    const username = `i_${id.replaceAll('-', '').slice(0, 14)}`;
    const claim = await admin.rpc('claim_profile', {
      p_user_id: id,
      p_username: username,
      p_display_name: null,
      p_rules_version: RULES_VERSION,
    });
    assertEquals(claim.error, null, `${tag}: claim_profile`);
    const account = await admin.from('accounts').select('id').eq('user_id', id).single();
    if (account.error) throw account.error;
    model.players.push({
      id,
      username,
      accountId: account.data.id as number,
      balance: ECONOMY.STARTER_GRANT,
      lastRefillMs: null,
    });
    model.issued += ECONOMY.STARTER_GRANT;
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

const pendingMatches = (m: Model) => m.matches.filter((x) => x.status === 'pending');
const activeMatches = (m: Model) => m.matches.filter((x) => x.status === 'active');
const canStake = (p: Player) => p.balance >= GAME.minStake;

const challenge: Op = {
  name: 'challenge',
  weight: 5,
  ready: (m) => m.players.length >= 2 && m.players.some(canStake),
  async run({ admin, model, rnd, tag }) {
    const a = pick(rnd, model.players.filter(canStake));
    const b = pick(
      rnd,
      model.players.filter((p) => p !== a),
    );
    await befriend(admin, model, a, b, tag);
    const most = Math.floor(Math.min(GAME.maxStake, a.balance) / STAKE_STEP) * STAKE_STEP;
    // One time in four, stake everything possible, so players run low and refills are reachable.
    const stake =
      rnd() < 0.25 ? most : int(rnd, GAME.minStake / STAKE_STEP, most / STAKE_STEP) * STAKE_STEP;
    const id = await call<string>(
      admin,
      'create_challenge',
      { p_challenger: a.id, p_opponent: b.id, p_game_id: GAME.id, p_stake: stake },
      `${tag}: stake ${stake} of ${a.balance}`,
    );
    a.balance -= stake;
    model.matches.push({ id, a, b, stake, status: 'pending', escrow: stake });
  },
};

/** The smallest valid stake above the player's balance, or null when the maximum is covered. */
function stakeAbove(p: Player): number | null {
  const stake = Math.max(GAME.minStake, (Math.floor(p.balance / STAKE_STEP) + 1) * STAKE_STEP);
  return stake <= GAME.maxStake ? stake : null;
}

const overstake: Op = {
  name: 'overstake',
  weight: 1,
  ready: (m) => m.players.length >= 2 && m.players.some((p) => stakeAbove(p) !== null),
  async run({ admin, model, rnd, tag }) {
    const a = pick(
      rnd,
      model.players.filter((p) => stakeAbove(p) !== null),
    );
    const b = pick(
      rnd,
      model.players.filter((p) => p !== a),
    );
    await befriend(admin, model, a, b, tag);
    const mine = () =>
      admin.from('matches').select('id', { count: 'exact', head: true }).eq('challenger_id', a.id);
    const before = await mine();
    const res = await admin.rpc('create_challenge', {
      p_challenger: a.id,
      p_opponent: b.id,
      p_game_id: GAME.id,
      p_stake: stakeAbove(a),
    });
    assertEquals(res.error?.message, 'insufficient_funds', `${tag}: must be refused`);
    const after = await mine();
    assertEquals(after.error, null, tag);
    assertEquals(after.count, before.count, `${tag}: a refused challenge leaves no match`);
  },
};

/** The three ways a pending challenge ends with the challenger's stake returned. */
function refundPending(name: string, close: (admin: SupabaseClient, m: Match) => unknown): Op {
  return {
    name,
    weight: 1,
    ready: (m) => pendingMatches(m).length > 0,
    async run({ admin, model, rnd, tag }) {
      const match = pick(rnd, pendingMatches(model));
      const res = (await close(admin, match)) as { error: unknown };
      assertEquals(res.error, null, `${tag}: ${name}`);
      match.a.balance += match.stake;
      closeMatch(model, match);
    },
  };
}

const decline = refundPending('decline', (admin, m) =>
  admin.rpc('respond_challenge', { p_match_id: m.id, p_user_id: m.b.id, p_accept: false }),
);
const cancel = refundPending('cancel', (admin, m) =>
  admin.rpc('cancel_challenge', { p_match_id: m.id, p_user_id: m.a.id }),
);
const expire = refundPending('expire', (admin, m) =>
  admin.rpc('refund_match', { p_match_id: m.id, p_new_status: 'expired' }),
);

const accept: Op = {
  name: 'accept',
  weight: 4,
  ready: (m) => pendingMatches(m).length > 0,
  async run({ admin, model, rnd, tag }) {
    const match = pick(rnd, pendingMatches(model));
    const res = await admin.rpc('respond_challenge', {
      p_match_id: match.id,
      p_user_id: match.b.id,
      p_accept: true,
      p_seed: 'seed',
      p_config: {},
    });
    if (match.b.balance < match.stake) {
      assertEquals(res.error?.message, 'insufficient_funds', `${tag}: accept without the coins`);
      return;
    }
    assertEquals(res.error, null, `${tag}: accept`);
    assertEquals(res.data, 'active', tag);
    match.b.balance -= match.stake;
    match.escrow = 2 * match.stake;
    match.status = 'active';
  },
};

/** Pays the winner in the model and closes the match. */
function modelWin(model: Model, match: Match, winner: Player) {
  // game-core's numbers, not the database's: the SQL fee must agree with them.
  const { fee, winnerReceives } = settleAmounts(match.stake);
  winner.balance += winnerReceives;
  model.house += fee;
  closeMatch(model, match);
}

function modelRefundBoth(model: Model, match: Match) {
  match.a.balance += match.stake;
  match.b.balance += match.stake;
  closeMatch(model, match);
}

const settle: Op = {
  name: 'settle',
  weight: 4,
  ready: (m) => activeMatches(m).length > 0,
  async run({ admin, model, rnd, tag }) {
    const match = pick(rnd, activeMatches(model));
    const scores = new Map<Player, number>();
    for (const player of [match.a, match.b]) {
      const score = int(rnd, 0, 20);
      scores.set(player, score);
      const who = { p_match_id: match.id, p_user_id: player.id };
      await call(
        admin,
        'start_round',
        { ...who, p_state: {}, p_round_ms: 10_000, p_lead_ms: 0 },
        tag,
      );
      await call(
        admin,
        'record_action',
        {
          ...who,
          p_seq: 0,
          p_action: { type: 'tap' },
          p_outcome: {},
          p_elapsed_ms: 1,
          p_state: { taps: score },
          p_score: score,
          p_finished: true,
        },
        tag,
      );
    }
    const scoreA = scores.get(match.a) as number;
    const scoreB = scores.get(match.b) as number;
    const winner = scoreA === scoreB ? null : scoreA > scoreB ? match.a : match.b;
    const args = {
      p_match_id: match.id,
      p_winner_id: winner?.id ?? null,
      p_result: { reason: winner ? 'score' : 'draw' },
      p_ratings: null,
    };
    if (winner) {
      // The lower score must never be payable, whatever the caller says.
      const loser = winner === match.a ? match.b : match.a;
      const wrong = await admin.rpc('settle_match', { ...args, p_winner_id: loser.id });
      assert(wrong.error !== null, `${tag}: the lower score must not win`);
    }
    assertEquals(await call(admin, 'settle_match', args, tag), true, `${tag}: first settle`);
    if (winner) {
      modelWin(model, match, winner);
      model.outcomes.wins++;
    } else {
      modelRefundBoth(model, match);
      model.outcomes.draws++;
    }
    assertEquals(await call(admin, 'settle_match', args, tag), false, `${tag}: second settle`);
  },
};

const forfeit: Op = {
  name: 'forfeit',
  weight: 2,
  ready: (m) => activeMatches(m).length > 0,
  async run({ admin, model, rnd, tag }) {
    const match = pick(rnd, activeMatches(model));
    const quit = (p: Player) =>
      call<boolean>(admin, 'forfeit_player', { p_match_id: match.id, p_user_id: p.id }, tag);
    if (rnd() < 0.5) {
      const [loser, winner] = rnd() < 0.5 ? [match.a, match.b] : [match.b, match.a];
      assertEquals(await quit(loser), true, `${tag}: forfeit`);
      const done = await call(
        admin,
        'settle_match',
        {
          p_match_id: match.id,
          p_winner_id: winner.id,
          p_result: { reason: 'forfeit' },
          p_ratings: null,
        },
        tag,
      );
      assertEquals(done, true, `${tag}: settle after a forfeit`);
      modelWin(model, match, winner);
      model.outcomes.forfeitWins++;
    } else {
      assertEquals(await quit(match.a), true, `${tag}: forfeit a`);
      assertEquals(await quit(match.b), true, `${tag}: forfeit b`);
      const args = { p_match_id: match.id, p_new_status: 'void' };
      assertEquals(await call(admin, 'refund_match', args, tag), true, `${tag}: void`);
      modelRefundBoth(model, match);
      model.outcomes.voids++;
      assertEquals(await call(admin, 'refund_match', args, tag), false, `${tag}: second void`);
    }
  },
};

export const PHASE_3_OPS: Op[] = [
  grant,
  refill,
  overdraw,
  unbalanced,
  challenge,
  overstake,
  decline,
  cancel,
  expire,
  accept,
  settle,
  forfeit,
];

/** Escrow balances by match id, at most 100 ids per request. */
async function escrowBalances(admin: SupabaseClient, ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 100) {
    const res = await admin
      .from('accounts')
      .select('match_id, balance')
      .in('match_id', ids.slice(i, i + 100));
    if (res.error) throw res.error;
    for (const row of res.data) out.set(row.match_id as string, row.balance as number);
  }
  return out;
}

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
  // Every open match's escrow holds what the model says, and the 100 most recently closed
  // matches hold nothing (runInvariant checks every closed match once more at the end).
  const open = await escrowBalances(
    admin,
    model.matches.map((m) => m.id),
  );
  for (const m of model.matches) {
    assertEquals(open.get(m.id), m.escrow, `${tag}: escrow of ${m.status} match ${m.id}`);
  }
  const closed = await escrowBalances(admin, model.closed.slice(-100));
  for (const [id, balance] of closed) assertEquals(balance, 0, `${tag}: closed match ${id}`);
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
    refills: { posted: 0, cooldown: 0 },
    friends: new Set(),
    matches: [],
    closed: [],
    outcomes: { wins: 0, draws: 0, forfeitWins: 0, voids: 0 },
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
  // Close what this run opened, so later tests (the sweep) do not inherit hundreds of matches:
  // cancel the pending challenges, and void the active matches the way the sweep would.
  for (const match of [...model.matches]) {
    const tag = `seed ${seed} run ${run} cleanup ${match.id}`;
    if (match.status === 'pending') {
      const args = { p_match_id: match.id, p_user_id: match.a.id };
      assertEquals(await call(admin, 'cancel_challenge', args, tag), true, tag);
      match.a.balance += match.stake;
      closeMatch(model, match);
    } else {
      for (const player of [match.a, match.b]) {
        const args = { p_match_id: match.id, p_user_id: player.id };
        assertEquals(await call(admin, 'forfeit_player', args, tag), true, tag);
      }
      const args = { p_match_id: match.id, p_new_status: 'void' };
      assertEquals(await call(admin, 'refund_match', args, tag), true, tag);
      modelRefundBoth(model, match);
    }
  }
  await check(admin, model, start, `seed ${seed} run ${run} after cleanup`);
  assertEquals(model.matches.length, 0);
  // Every coin this run issued is with a player, with the house, or in an open match's escrow.
  assertEquals(
    model.players.reduce((sum, p) => sum + p.balance, 0) +
      model.house +
      model.matches.reduce((sum, m) => sum + m.escrow, 0),
    model.issued,
  );
  const closed = await escrowBalances(admin, model.closed);
  assertEquals(closed.size, model.closed.length, 'every closed match still has its escrow account');
  for (const [id, balance] of closed) assertEquals(balance, 0, `closed match ${id} at the end`);
  return {
    ...counts,
    refillsPosted: model.refills.posted,
    refillsInCooldown: model.refills.cooldown,
    ...model.outcomes,
  };
}

Deno.test('ledger invariant holds over random money sequences', LOOSE, async () => {
  const seed = Number(Deno.env.get('LEDGER_SEED') || Math.floor(Math.random() * 2 ** 31));
  const steps = Number(Deno.env.get('LEDGER_STEPS') || 1000);
  console.log(`ledger invariant: seed ${seed}, ${steps} steps`);
  const counts = await runInvariant(PHASE_3_OPS, steps, seed);
  console.log('ledger invariant: steps per operation', counts);
  if (steps >= 300) {
    // A run must not pass by doing nothing.
    assert(counts.wins > 0, 'the run must settle at least one match with a winner');
    assert(
      counts.draws + counts.forfeitWins + counts.voids > 0,
      'the run must see at least one draw, forfeit or void',
    );
    assert(counts.refillsPosted > 0, 'the run must post at least one refill');
  }
});
