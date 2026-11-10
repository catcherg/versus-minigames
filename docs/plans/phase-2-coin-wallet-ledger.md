# Phase 2 · Coin Wallet & Ledger: Implementation Plan

> **For agentic workers:** Execute this plan PR by PR (superpowers:executing-plans or superpowers:subagent-driven-development). Steps use checkbox (`- [ ]`) syntax. **Do not start any step until a teammate has approved this plan (ROADMAP §0.2).** Steps marked 🧑 **HUMAN** must be done by a person. The agent stops, says exactly what is needed, and waits. The agent never creates accounts, signs in to a service, enters credentials, or changes repo or dashboard settings.

**Goal:** Every player has a wallet of virtual coins: 1,000 coins when they claim a username, a 500-coin refill when they run low, a history of every coin movement, and a rules page they accept during onboarding. Underneath it sits the double-entry ledger that every later phase moves coins through.

**Architecture:** One migration (`0002`) creates `accounts`, `ledger_txns` and `ledger_entries` with RLS on, read-only grants, append-only triggers and a deferred sum-to-zero check. Coins move only inside `post_txn()`. All money functions are `SECURITY DEFINER` and executable only by `service_role`, which itself gets `SELECT` only on the three tables, so neither a client nor API code can write a balance directly. `claim_profile()` is replaced so the profile, the account, the starter grant and the rules acceptance are written in one transaction. The app reads its own account and ledger rows under RLS, follows balance changes over Realtime, and sends the refill to `POST /api/wallet/refill`.

**Tech stack:** Postgres 17 + pgTAP · Supabase CLI 3.0.0 · supabase-js 2.118.0 (app and server, including Realtime Postgres Changes) · Hono 4.13.16 on Deno 2.9.8 · Expo SDK 58 (expo-router 58.0.30) · TanStack Query 5 · Vitest 5.1.0. Versions are from ADR 0002. No new dependencies.

**Spec:** `ROADMAP.md` §11 Phase 2 (tasks 2.1–2.6), with §3 (constraints 1, 5, 6, 7, 15), §5 (`/profile/claim`, `/wallet/refill`), §7 (migration 0002, SQL functions, RLS table), §8 (economy) and Appendix A (`ECONOMY`). `CLAUDE.md` is the quick reference. ADR 0001 (shared code), 0002 (versions) and 0003 (API auth) apply. The Phase 1 plan (`docs/plans/phase-1-accounts-social.md`) defines patterns this plan reuses: explicit grants (its D5), one SQL function per mutation (its D6), and the test stacks.

## Global constraints (ROADMAP §3 and the non-negotiables, applied to Phase 2)

- **No real money** (§3.1). Coins come only from the `mint` account through `grant` and `refill`. No purchase, cash-out or user-to-user transfer exists, and no route or function takes a "to user" argument.
- **Money writes are server-only** (§3.6). `authenticated` gets `SELECT` only on `accounts`, `ledger_txns`, `ledger_entries`. `anon` gets nothing. RLS is on for all three.
- **Ledger integrity** (§3.7). Append-only, double-entry; each transaction's entries sum to 0; user and escrow balances are never negative; `ledger_invariant()` = 0.
- **Tests first** (§0.3) for every SQL function that moves coins: the pgTAP file is written and seen to fail before the SQL it tests.
- **Two human reviewers** (§0.11) for every PR that touches the ledger or RLS: PR 1 and PR 2 here.
- **Economy values** (§8, Appendix A): starter grant 1,000; refill +500 when balance < 50, at most once per 24 h.
- **Rules version** (§3.15): the rules page shows the current version, and onboarding records it in `profiles.rules_accepted_version`.
- **TypeScript `strict: true`**, no `any` in `game-core` (§3.14). `game-core` stays pure (§3.8).
- **iOS only** (Catcher, 2026-11-10). No Android builds, emulator runs or Android evidence.
- **ADR 0001 bridge and walker hygiene.** Server code imports game-core only through `supabase/functions/_shared/game-core.ts`. Never write a quoted relative module path after `import`/`export` in a comment inside function code.
- **Off-limits paths** (a teammate owns them): `scripts/`, `content/`, `docs/spec/`, `.github/pull_request_template.md`, `docs/decisions/0000-template.md`.
- Work only on feature branches. Never push to `main`. No secrets in git.

### Repo facts that matter here

- **Phase 1 PRs 5–8 are not on `main` yet.** #15, #17, #18 and #19 were merged into their stacked base branches. `main` holds #11, #13, #14 and #16 only; `feat/push` holds everything. Phase 2 branches start from `main` **after** `feat/push` lands there (🧑 H1). Until then, branch from `origin/feat/push` and retarget later.
- **The `demo/mvp` branch is reference only.** It has its own `0002_wallet_ledger.sql` and `0003_matches.sql`, written on 2026-11-10 for the presentation with no plan and no review. Never merge it. Its ledger SQL is a useful starting point and this plan reuses the parts that held up (lock order, idempotency race handling, truncate guard). What it lacks: one-transaction claim, refill, wallet history, the randomized invariant test, RLS tests.
- `pgTAP` file 011 expects an empty `profiles` table: run `pnpm exec supabase db reset` before `pnpm exec supabase test db` if integration tests ran first.
- Hosted `dev` does not exist yet, so migration `0001` has not been pushed anywhere. This plan still treats `0001` as frozen and changes `claim_profile` from `0002`.
- The dev Mac has 8 GB of RAM. Start only the stack a test needs.

## Definition of done for Phase 2 (ROADMAP §11 accept criteria)

1. **2.1** pgTAP proves: sum-to-zero enforced, a negative user balance is rejected, a repeated idempotency key returns the same transaction, `UPDATE`/`DELETE` on ledger tables fail.
2. **2.2** A claimed profile has 1,000 coins. pgTAP covers the refill threshold (49 yes, 50 no) and the 24 h cooldown.
3. **2.3** pgTAP proves user A cannot read user B's account or entries.
4. **2.4** A Deno test runs 1,000 random money steps against local Supabase and asserts `ledger_invariant() = 0` and no negative user or escrow balance after each step. Its operation list is built to be extended in task 3.4.
5. **2.5** Wallet tab on the iOS simulator: balance, history, refill button with cooldown state. The balance changes without a manual refresh when the account row changes. Screenshots in `docs/evidence/phase-2/`.
6. **2.6** The rules page shows the §8 rules in plain language and the rules version. A new user's `rules_accepted_version` is 1 after onboarding.
7. CI (`js`, `functions`, `db`) is green on every PR.

## Decisions this plan makes (reviewers: check these first)

| # | Decision | Why |
|---|---|---|
| D1 | **`service_role` gets `SELECT` only** on the three wallet tables. Every money function is `SECURITY DEFINER` with `search_path = ''`, owned by the migration role, and executable only by `service_role`. | Stricter than Phase 1, where `service_role` could write tables directly. A bug in API code can then never write a balance or a ledger row; it can only call a function that keeps the books balanced. |
| D2 | **`claim_profile` is replaced in `0002`** (drop + create with a fourth argument). In one transaction it creates the profile, opens the account, posts the 1,000-coin grant and records the accepted rules version. It also heals an existing profile that has no account. | §5 write path: one SQL function, one transaction. The demo did it as two RPCs, which can leave a profile with no coins. |
| D3 | **Rules acceptance travels with `POST /profile/claim`** as a required `rulesVersion` field. No new route. | The app already claims at the rules step ("Step 3 of 3"). §5 has no rules route, and the RLS table does not let a client write `rules_accepted_version`. Re-accepting after a version bump needs a route later; nothing bumps the version in V1 so far (Q3). |
| D4 | **`RULES_VERSION = 1` and `ECONOMY` live in a new `packages/game-core/src/config.ts`**, created here with only those two exports. Task 3.1 adds the rest of Appendix A. | The rules page, the API check and the tests need one source. `RULES_VERSION` is the platform rules page version; `games.rules_version` stays the per-game rules version stored on each match. |
| D5 | **Economy numbers are literals inside the SQL functions** (1000, 500, 50, 24 hours), each with a comment naming the `ECONOMY` key. An integration test fails if SQL and `config.ts` disagree. | Postgres cannot import TypeScript. A config table would be a schema-shape change (§7 is locked). |
| D6 | **`claim_refill(p_user_id, p_now default now())`.** `p_now` exists so tests can check the 24 h boundary. The API route never passes it. | The ledger is append-only, so a test cannot backdate a refill. Only `service_role` can call the function at all. |
| D7 | **Refill idempotency key = `refill:<user_id>:<n>`**, where `n` counts that user's refills, computed while the account row is locked. The grant key is `grant:<user_id>`. | Deterministic, unique, and two concurrent refill calls serialize on the row lock: the second sees the first and gets `refill_cooldown`. |
| D8 | **Refill errors:** `refill_not_needed` (409, balance ≥ 50), `refill_cooldown` (409), `profile_required` (403, no account). `rules_version_mismatch` (409) for a stale `rulesVersion`. Ledger-internal errors (`ledger_unbalanced`, `insufficient_funds`, `ledger_bad_entry`, `ledger_append_only`) are **not** API error codes in this phase: they reach the client as `internal`. | No Phase 2 route can trigger them through valid use. Task 3.5 adds `insufficient_funds` to the contract when challenges need it. |
| D9 | **Balance updates use Realtime Postgres Changes** on the user's own `accounts` row, with refetch-on-focus and refetch-after-refill as the fallback. `0002` adds `accounts` to the `supabase_realtime` publication. The `dev:api:auth` script stops excluding `realtime`. | Task 2.5 asks for Realtime. Postgres Changes applies the `SELECT` policy, so a user only receives their own row. The fallback keeps the screen correct if the socket is down. |
| D10 | **Wallet history reads `ledger_entries` with its `ledger_txns` embedded**, newest first, 50 rows, no pagination. Rows with a `match_id` are plain rows until task 3.7 adds the match screen. | No match exists in Phase 2, so there is nothing to link to. |
| D11 | **Existing profiles get accounts by backfill** at the end of `0002` (`open_user_account` for every profile). Their `rules_accepted_version` stays `null`. | Local and CI databases are reset anyway; this keeps any long-lived database consistent. Nobody is marked as having accepted rules they did not see. |
| D12 | **`accounts.user_id` has no `ON DELETE` action** (as in §7). A profile with an account cannot be deleted. | Deleting ledger history would break the invariant. Account deletion is not a V1 feature. Tests never delete users; they reset the database. |

## Local services each test needs

| Stack | Command (repo root) | Used by |
|---|---|---|
| none | — | `pnpm test` (Vitest), `deno task test` (unit) |
| db-only | `pnpm exec supabase db start` | `pnpm exec supabase test db` (pgTAP) |
| api-test | `pnpm test:api:up` | `deno task test:integration`, including the invariant test |
| app-dev | `pnpm dev:api:auth` (from PR 3 on it also runs Realtime) | The app on the iOS simulator |

After a migration changes: `pnpm exec supabase db reset`, then the tests.

## PR map and order

| Order | Branch | Tasks | Workstream | Depends on | Reviewers |
|---|---|---|---|---|---|
| 0 | `docs/phase-2-plan` | this plan | — | — | 🧑 1 (approval gates everything) |
| 1 | `feat/db-wallet-ledger` | 2.1, 2.2 (SQL), 2.3 | A · Backend | PR 0, 🧑 H1 | 🧑 **2** (ledger + RLS) |
| 2 | `feat/api-wallet` | 2.2 (API), 2.4 | A · Backend | PR 1 | 🧑 **2** (ledger) |
| 3 | `feat/app-wallet` | 2.5 | B · App shell | PR 2 | 1 |
| 4 | `feat/app-rules` | 2.6 | B · App shell | PR 2 (parallel with PR 3) | 1 |

**Suggested calendar** (W2 is Nov 11–17): approval Nov 11–12 · PR 1 Nov 12–13 · PR 2 Nov 13–14 · PR 3 + PR 4 Nov 14–16. Phase 3 task 3.1 (`game-core` foundations) has no dependency on this phase and can run alongside.

### Every PR's closing routine

- [ ] `pnpm lint --ignore-pattern '.claude/**' && pnpm typecheck && pnpm test && pnpm format:check`. Add `pnpm exec supabase db reset && pnpm exec supabase test db` if SQL changed. Add `deno task lint && deno task check && deno task test` and `deno task test:integration` (api-test stack up) in `supabase/functions/api` if function code changed. Paste the output into the PR description.
- [ ] UI changes: iOS simulator screenshots under `docs/evidence/phase-2/`, linked in the PR.
- [ ] Tick the task box(es) in `ROADMAP.md` §11 only when the accept criterion is met; set the Phase 2 status row to ◐, or ☑ at the end.
- [ ] Append a `PROMPT_LOG.md` entry (Appendix B). Update `CLAUDE.md` → **Current status** and **Commands**.
- [ ] Conventional Commit(s), push the branch, open the PR with the Appendix C checklist in the body.
- [ ] 🧑 **HUMAN:** review and merge.

---

## Shared interfaces (used by several PRs)

### SQL functions (created in PR 1, `service_role` only)

| Function | Returns | Raises (`P0001` message) |
|---|---|---|
| `post_txn(p_kind text, p_match_id uuid, p_idempotency_key text, p_entries jsonb)` | `bigint` txn id. `p_entries` is `[{"account_id": 1, "amount": -50}, …]` | `ledger_unbalanced`, `ledger_bad_entry`, `insufficient_funds` |
| `open_user_account(p_user_id uuid)` | `bigint` account id (idempotent) | — |
| `claim_refill(p_user_id uuid, p_now timestamptz default now())` | `jsonb` `{"balance": 549, "next_refill_at": "…"}` | `profile_required`, `refill_not_needed`, `refill_cooldown` |
| `claim_profile(p_user_id uuid, p_username text, p_display_name text default null, p_rules_version int default null)` | `public.profiles` row | as in Phase 1 |
| `ledger_invariant()` | `bigint`, always 0 | — |

### `packages/game-core/src/config.ts` (created in PR 2)

```ts
/** Version of the in-app rules page (ROADMAP §3.15). Bump it when the rules text changes meaning. */
export const RULES_VERSION = 1;

export const ECONOMY = {
  STARTER_GRANT: 1000,
  REFILL_AMOUNT: 500,
  REFILL_THRESHOLD: 50,
  REFILL_COOLDOWN_H: 24,
  FEE_BPS: 1000, // 10%
  STAKE_STEP: 5,
} as const;
```

### HTTP contract additions: `supabase/functions/api/contract.ts` (PR 2)

```ts
// Added to ApiErrorCode:
  | 'refill_not_needed' // 409: balance is at or above the refill threshold
  | 'refill_cooldown' // 409: a refill was claimed less than 24 h ago
  | 'rules_version_mismatch' // 409: the app showed an older rules version; reload and accept again

// POST /api/profile/claim (changed: rulesVersion is required)
export type ClaimProfileRequest = { username: string; displayName?: string; rulesVersion: number };

// POST /api/wallet/refill
export type WalletRefillRequest = Record<string, never>;
export type WalletRefillResponse = { balance: number; nextRefillAt: string };
```

### App modules (PR 3 and PR 4)

```ts
// apps/mobile/src/lib/wallet.ts (pure, Vitest)
export type LedgerKind = 'grant' | 'refill' | 'stake_lock' | 'settle' | 'refund';
export type HistoryRow = { id: number; amount: number; kind: LedgerKind; matchId: string | null; createdAt: string };
export function historyLabel(kind: LedgerKind, amount: number): string;
export function formatCoins(amount: number, opts?: { signed?: boolean }): string;
export type RefillState =
  | { canRefill: true }
  | { canRefill: false; reason: 'balance' }
  | { canRefill: false; reason: 'cooldown'; availableAt: Date };
export function refillState(balance: number, lastRefillAt: Date | null, now: Date): RefillState;

// apps/mobile/src/hooks/use-wallet.ts
export const WALLET_BALANCE_KEY = ['wallet', 'balance'] as const;
export const WALLET_HISTORY_KEY = ['wallet', 'history'] as const;
export function useWalletBalance(): UseQueryResult<number>;
export function useWalletHistory(): UseQueryResult<HistoryRow[]>;
export function useRefill(): UseMutationResult<WalletRefillResponse, ApiError, void>;
```

---

## PR 1 · Migration 0002 + RLS + pgTAP (tasks 2.1, 2.2 SQL, 2.3)

**Files:**
- Create: `supabase/tests/database/020_wallet_schema.test.sql`, `021_post_txn.test.sql`, `022_grant_refill.test.sql`, `023_wallet_rls.test.sql`
- Create: `supabase/migrations/0002_wallet_ledger.sql`
- Modify (only if they fail): `supabase/tests/database/010_social_schema.test.sql` (if it lists every public table or function, add the new ones)

**Interfaces:** Produces the SQL functions in "Shared interfaces". Consumes `public.profiles` and `public.claim_profile` from `0001`.

### Steps

- [ ] **Step 1: Branch.** `git fetch origin && git checkout -b feat/db-wallet-ledger origin/main` (after 🧑 H1; otherwise from `origin/feat/push`). Start Postgres: `pnpm exec supabase db start`.

- [ ] **Step 2: Write `020_wallet_schema.test.sql`.**

```sql
begin;
select plan(7);

select has_table('public', 'accounts', 'accounts exists');
select has_table('public', 'ledger_txns', 'ledger_txns exists');
select has_table('public', 'ledger_entries', 'ledger_entries exists');
select is((select count(*) from public.accounts where kind = 'mint'), 1::bigint, 'exactly one mint account');
select is((select count(*) from public.accounts where kind = 'house'), 1::bigint, 'exactly one house account');
select throws_ok($$insert into public.accounts (kind) values ('mint')$$, '23505', null, 'a second mint is rejected');
select is(
  (select count(*) from pg_publication_tables
   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'accounts'),
  1::bigint, 'accounts is published to Realtime');

select * from finish();
rollback;
```

- [ ] **Step 3: Write `021_post_txn.test.sql`.** It runs as the migration role, which can read the tables to check results. Privileges are tested in 023.

```sql
begin;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice');
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob');

create temp table acct as
  select (select id from public.accounts where user_id = '11111111-1111-1111-1111-111111111111') as alice,
         (select id from public.accounts where user_id = '22222222-2222-2222-2222-222222222222') as bob,
         (select id from public.accounts where kind = 'house') as house,
         (select id from public.accounts where kind = 'mint') as mint;

create function pg_temp.pair(p_from bigint, p_to bigint, p_amount bigint) returns jsonb
language sql as $$
  select jsonb_build_array(
    jsonb_build_object('account_id', p_from, 'amount', -p_amount),
    jsonb_build_object('account_id', p_to, 'amount', p_amount));
$$;

-- 1–2: entries must balance, and there must be at least two.
select throws_ok(
  $$select public.post_txn('stake_lock', null, 'u1', jsonb_build_array(
      jsonb_build_object('account_id', (select alice from acct), 'amount', -100),
      jsonb_build_object('account_id', (select house from acct), 'amount', 90)))$$,
  'P0001', 'ledger_unbalanced', 'entries that do not sum to 0 are rejected');
select throws_ok(
  $$select public.post_txn('stake_lock', null, 'u2', jsonb_build_array(
      jsonb_build_object('account_id', (select alice from acct), 'amount', 0)))$$,
  'P0001', 'ledger_unbalanced', 'a single entry is rejected');

-- 3–6: a balanced transfer moves the balances and writes two entries.
select lives_ok(
  $$select public.post_txn('stake_lock', null, 't1', pg_temp.pair((select alice from acct), (select house from acct), 100))$$,
  'a balanced transfer is accepted');
select is((select balance from public.accounts where id = (select alice from acct)), 900::bigint, 'payer is debited');
select is((select balance from public.accounts where id = (select house from acct)), 100::bigint, 'receiver is credited');
select is(
  (select count(*) from public.ledger_entries e join public.ledger_txns t on t.id = e.txn_id where t.idempotency_key = 't1'),
  2::bigint, 'two entries were written');

-- 7–9: a repeated idempotency key returns the first transaction and moves nothing.
select is(
  public.post_txn('stake_lock', null, 't1', pg_temp.pair((select alice from acct), (select house from acct), 100)),
  (select id from public.ledger_txns where idempotency_key = 't1'),
  'a repeated key returns the same txn id');
select is((select balance from public.accounts where id = (select alice from acct)), 900::bigint, 'the repeat moved nothing');
select is((select count(*) from public.ledger_txns where idempotency_key = 't1'), 1::bigint, 'still one txn for the key');

-- 10–12: a user balance can never go negative; the failed txn leaves nothing behind.
select throws_ok(
  $$select public.post_txn('stake_lock', null, 't2', pg_temp.pair((select alice from acct), (select house from acct), 901))$$,
  'P0001', 'insufficient_funds', 'overdrawing a user account is rejected');
select is((select balance from public.accounts where id = (select alice from acct)), 900::bigint, 'balance unchanged after the rejection');
select is((select count(*) from public.ledger_txns where idempotency_key = 't2'), 0::bigint, 'no txn row left by the rejection');

-- 13: only the mint is negative (two 1,000-coin grants).
select is((select balance from public.accounts where id = (select mint from acct)), -2000::bigint, 'the mint carries the grants as a negative balance');

-- 14–16: bad input.
select throws_ok(
  $$select public.post_txn('stake_lock', null, 't3', pg_temp.pair((select alice from acct), 999999, 10))$$,
  'P0001', 'ledger_bad_entry', 'an unknown account is rejected');
select throws_ok(
  $$select public.post_txn('gift', null, 't4', pg_temp.pair((select alice from acct), (select bob from acct), 10))$$,
  '23514', null, 'an unknown txn kind is rejected');
select throws_ok(
  $$select public.post_txn('stake_lock', null, 't5', pg_temp.pair((select alice from acct), (select house from acct), 0))$$,
  '23514', null, 'zero-amount entries are rejected');

-- 17: the invariant holds after all of the above.
select is(public.ledger_invariant(), 0::bigint, 'ledger_invariant() = 0');

-- 18–19: append-only.
select throws_ok($$update public.ledger_entries set amount = 1$$, 'P0001', 'ledger_append_only', 'entries cannot be updated');
select throws_ok($$delete from public.ledger_txns$$, 'P0001', 'ledger_append_only', 'txns cannot be deleted');

-- 20: entries written around post_txn are still checked at commit time. Keep this last.
insert into public.ledger_txns (kind, idempotency_key) values ('grant', 'raw1');
insert into public.ledger_entries (txn_id, account_id, amount)
  values ((select id from public.ledger_txns where idempotency_key = 'raw1'), (select alice from acct), 5);
select throws_ok($$set constraints all immediate$$, 'P0001', 'ledger_unbalanced', 'the deferred trigger catches an unbalanced txn');

select * from finish();
rollback;
```

- [ ] **Step 4: Write `022_grant_refill.test.sql`.**

```sql
begin;
select plan(16);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('44444444-4444-4444-4444-444444444444', 'dave@example.com'); -- dave never claims a profile

create function pg_temp.balance(p_user uuid) returns bigint
language sql as $$ select balance from public.accounts where user_id = p_user $$;

-- Moves coins from a user to the house, the way a lost stake will in Phase 3.
create function pg_temp.spend(p_user uuid, p_amount bigint, p_key text) returns bigint
language sql as $$
  select public.post_txn('stake_lock', null, p_key, jsonb_build_array(
    jsonb_build_object('account_id', (select id from public.accounts where user_id = p_user), 'amount', -p_amount),
    jsonb_build_object('account_id', (select id from public.accounts where kind = 'house'), 'amount', p_amount)));
$$;

-- 1–5: the starter grant, once.
select is((public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1)).rules_accepted_version, 1, 'claim records the accepted rules version');
select is(pg_temp.balance('11111111-1111-1111-1111-111111111111'), 1000::bigint, 'a claimed profile has 1,000 coins');
select is((select count(*) from public.ledger_txns where idempotency_key = 'grant:11111111-1111-1111-1111-111111111111'), 1::bigint, 'one grant txn');
select lives_ok($$select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1)$$, 'a retried claim is fine');
select lives_ok($$select public.open_user_account('11111111-1111-1111-1111-111111111111')$$, 'open_user_account is idempotent');
select is(pg_temp.balance('11111111-1111-1111-1111-111111111111'), 1000::bigint, 'still 1,000 after the repeats');

-- 7–8: the threshold. 50 is not below 50.
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, 'P0001', 'refill_not_needed', 'no refill at 1,000');
select pg_temp.spend('11111111-1111-1111-1111-111111111111', 950, 's1');
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, 'P0001', 'refill_not_needed', 'no refill at exactly 50');

-- 9–10: at 49 the refill adds 500.
select pg_temp.spend('11111111-1111-1111-1111-111111111111', 1, 's2');
select is((public.claim_refill('11111111-1111-1111-1111-111111111111')) ->> 'balance', '549', 'refill at 49 returns the new balance');
select is(pg_temp.balance('11111111-1111-1111-1111-111111111111'), 549::bigint, 'balance is 549');

-- 11–13: the cooldown, with the 24 h boundary.
select pg_temp.spend('11111111-1111-1111-1111-111111111111', 509, 's3');
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, 'P0001', 'refill_cooldown', 'no second refill right away');
select throws_ok(
  $$select public.claim_refill('11111111-1111-1111-1111-111111111111', now() + interval '23 hours 59 minutes')$$,
  'P0001', 'refill_cooldown', 'no second refill after 23 h 59 min');
select is(
  (public.claim_refill('11111111-1111-1111-1111-111111111111', now() + interval '24 hours')) ->> 'balance',
  '540', 'a second refill is allowed after 24 h');

-- 14: a user with no account.
select throws_ok($$select public.claim_refill('44444444-4444-4444-4444-444444444444')$$, 'P0001', 'profile_required', 'no account, no refill');

-- 15–16: bookkeeping.
select is((select count(*) from public.ledger_txns where kind = 'refill'), 2::bigint, 'two refill txns');
select is(public.ledger_invariant(), 0::bigint, 'ledger_invariant() = 0');

select * from finish();
rollback;
```

- [ ] **Step 5: Write `023_wallet_rls.test.sql`.**

```sql
begin;
select plan(20);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice');
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob');

-- alice, as the phone sees the database
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

select is((select count(*) from public.accounts), 1::bigint, 'alice sees one account');
select is((select user_id from public.accounts), '11111111-1111-1111-1111-111111111111'::uuid, 'and it is her own');
select is((select count(*) from public.accounts where user_id = '22222222-2222-2222-2222-222222222222'), 0::bigint, 'she cannot read bob''s account');
select is((select count(*) from public.accounts where kind in ('mint', 'house')), 0::bigint, 'she cannot read the mint or the house');
select is((select count(*) from public.ledger_entries), 1::bigint, 'she sees only her own entry');
select is((select sum(amount) from public.ledger_entries), 1000::numeric, 'which is her grant');
select is((select count(*) from public.ledger_txns), 1::bigint, 'she sees only her own txn');

select throws_ok($$insert into public.accounts (kind, user_id) values ('user', '11111111-1111-1111-1111-111111111111')$$, '42501', null, 'clients cannot insert accounts');
select throws_ok($$update public.accounts set balance = 999999$$, '42501', null, 'clients cannot update a balance');
select throws_ok($$delete from public.accounts$$, '42501', null, 'clients cannot delete accounts');
select throws_ok($$insert into public.ledger_txns (kind, idempotency_key) values ('grant', 'x')$$, '42501', null, 'clients cannot insert txns');
select throws_ok($$insert into public.ledger_entries (txn_id, account_id, amount) values (1, 1, 5)$$, '42501', null, 'clients cannot insert entries');
select throws_ok($$select public.post_txn('grant', null, 'x', '[]'::jsonb)$$, '42501', null, 'clients cannot execute post_txn');
select throws_ok($$select public.open_user_account('11111111-1111-1111-1111-111111111111')$$, '42501', null, 'clients cannot execute open_user_account');
select throws_ok($$select public.claim_refill('11111111-1111-1111-1111-111111111111')$$, '42501', null, 'clients cannot execute claim_refill');
select throws_ok($$select public.ledger_invariant()$$, '42501', null, 'clients cannot execute ledger_invariant');
reset role;

-- signed-out callers get nothing
set local role anon;
select throws_ok($$select count(*) from public.accounts$$, '42501', null, 'anon cannot read accounts');
reset role;

-- the api's role can read and call functions, but cannot write the tables directly (D1)
set local role service_role;
select throws_ok($$update public.accounts set balance = 999999$$, '42501', null, 'service_role cannot update a balance');
select throws_ok($$insert into public.ledger_txns (kind, idempotency_key) values ('grant', 'x')$$, '42501', null, 'service_role cannot insert txns');
select is(public.ledger_invariant(), 0::bigint, 'service_role can execute ledger_invariant');
reset role;

select * from finish();
rollback;
```

- [ ] **Step 6: Run and see them fail.** `pnpm exec supabase test db`. Expected: files 020–023 fail (`relation "public.accounts" does not exist`, and `claim_profile` has no 4-argument form); 000–015 pass.

- [ ] **Step 7: Write `supabase/migrations/0002_wallet_ledger.sql`.**

```sql
-- 0002 · Phase 2: accounts + double-entry ledger (ROADMAP §7, tasks 2.1–2.3).
-- Coins move only inside post_txn(). Every function here is SECURITY DEFINER and executable only
-- by service_role, which itself has SELECT only on these tables: no client and no API code can
-- write a balance or a ledger row directly. Rule violations are SQLSTATE P0001 with a code as
-- the message, as in 0001.

-- ------------------------------------------------------------------ tables

create table public.accounts (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind in ('user', 'escrow', 'house', 'mint')),
  user_id   uuid unique references public.profiles(id),
  match_id  uuid unique,                    -- FK to matches is added in 0003
  balance   bigint not null default 0,
  check (kind = 'mint' or balance >= 0),    -- only the mint (the coin source) goes negative
  check ((kind = 'user')   = (user_id  is not null)),
  check ((kind = 'escrow') = (match_id is not null))
);
create unique index accounts_one_mint_one_house on public.accounts (kind) where kind in ('mint', 'house');
insert into public.accounts (kind) values ('mint'), ('house');

create table public.ledger_txns (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('grant', 'refill', 'stake_lock', 'settle', 'refund')),
  match_id        uuid,                     -- FK to matches is added in 0003
  idempotency_key text not null unique,     -- e.g. 'grant:<user_id>', 'stake_lock:<match_id>:<user_id>'
  created_at      timestamptz not null default now()
);

create table public.ledger_entries (
  id          bigint generated always as identity primary key,
  txn_id      bigint not null references public.ledger_txns(id),
  account_id  bigint not null references public.accounts(id),
  amount      bigint not null check (amount <> 0)
);
create index ledger_entries_txn_idx on public.ledger_entries (txn_id);
create index ledger_entries_account_idx on public.ledger_entries (account_id, id desc);

-- ------------------------------------------------------------------ integrity triggers

create function public.ledger_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = 'ledger_append_only';
end;
$$;

create trigger ledger_txns_append_only before update or delete on public.ledger_txns
  for each row execute function public.ledger_append_only();
create trigger ledger_entries_append_only before update or delete on public.ledger_entries
  for each row execute function public.ledger_append_only();
create trigger ledger_txns_no_truncate before truncate on public.ledger_txns
  for each statement execute function public.ledger_append_only();
create trigger ledger_entries_no_truncate before truncate on public.ledger_entries
  for each statement execute function public.ledger_append_only();

-- Checked at commit: whatever wrote them, one transaction's entries sum to 0.
create function public.ledger_txn_balanced() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select coalesce(sum(amount), 0) from public.ledger_entries where txn_id = new.txn_id) <> 0 then
    raise exception using errcode = 'P0001', message = 'ledger_unbalanced';
  end if;
  return null;
end;
$$;

create constraint trigger ledger_entries_balanced after insert on public.ledger_entries
  deferrable initially deferred
  for each row execute function public.ledger_txn_balanced();

-- ------------------------------------------------------------------ row-level security

alter table public.accounts       enable row level security;
alter table public.ledger_txns    enable row level security;
alter table public.ledger_entries enable row level security;

create policy accounts_read_own on public.accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy ledger_entries_read_own on public.ledger_entries
  for select to authenticated
  using (account_id in (select id from public.accounts where user_id = (select auth.uid())));
-- A txn is visible when one of its entries is. That subquery runs under the entries policy above.
create policy ledger_txns_read_own on public.ledger_txns
  for select to authenticated
  using (exists (select 1 from public.ledger_entries e where e.txn_id = ledger_txns.id));

revoke all on table public.accounts, public.ledger_txns, public.ledger_entries
  from public, anon, authenticated, service_role;
grant select on table public.accounts, public.ledger_txns, public.ledger_entries
  to authenticated, service_role;

-- The app follows its own balance over Realtime (task 2.5). Postgres Changes applies the SELECT
-- policy, so a user only ever receives their own row.
alter publication supabase_realtime add table public.accounts;

-- ------------------------------------------------------------------ functions

-- The only way coins move. p_entries: [{"account_id": 1, "amount": -50}, …], summing to 0.
-- A repeated idempotency key returns the first transaction and moves nothing.
create function public.post_txn(p_kind text, p_match_id uuid, p_idempotency_key text, p_entries jsonb)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_txn   bigint;
  v_sum   bigint;
  v_n     int;
  v_ids   int;
  v_found int;
begin
  select id into v_txn from public.ledger_txns where idempotency_key = p_idempotency_key;
  if found then return v_txn; end if;

  select coalesce(sum((e ->> 'amount')::bigint), 0), count(*), count(distinct (e ->> 'account_id')::bigint)
    into v_sum, v_n, v_ids
    from jsonb_array_elements(p_entries) e;
  if v_n < 2 or v_sum <> 0 then
    raise exception using errcode = 'P0001', message = 'ledger_unbalanced';
  end if;

  -- Lock the accounts in id order so two transactions can never deadlock.
  select count(*) into v_found from (
    select id from public.accounts
    where id in (select (e ->> 'account_id')::bigint from jsonb_array_elements(p_entries) e)
    order by id for update
  ) locked;
  if v_found <> v_ids then
    raise exception using errcode = 'P0001', message = 'ledger_bad_entry';
  end if;

  begin
    insert into public.ledger_txns (kind, match_id, idempotency_key)
    values (p_kind, p_match_id, p_idempotency_key)
    returning id into v_txn;
  exception when unique_violation then          -- a concurrent call with the same key won
    select id into v_txn from public.ledger_txns where idempotency_key = p_idempotency_key;
    return v_txn;
  end;

  insert into public.ledger_entries (txn_id, account_id, amount)
  select v_txn, (e ->> 'account_id')::bigint, (e ->> 'amount')::bigint
  from jsonb_array_elements(p_entries) e;

  begin
    update public.accounts a set balance = a.balance + d.delta
    from (select account_id, sum(amount) as delta from public.ledger_entries
          where txn_id = v_txn group by account_id) d
    where a.id = d.account_id;
  exception when check_violation then
    raise exception using errcode = 'P0001', message = 'insufficient_funds';
  end;
  return v_txn;
end;
$$;

-- Creates the user's account and posts the starter grant from the mint. Idempotent.
create function public.open_user_account(p_user_id uuid)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_account bigint;
  v_mint    bigint;
begin
  insert into public.accounts (kind, user_id) values ('user', p_user_id)
    on conflict (user_id) do nothing;
  select id into v_account from public.accounts where user_id = p_user_id;
  select id into v_mint from public.accounts where kind = 'mint';
  perform public.post_txn('grant', null, 'grant:' || p_user_id, jsonb_build_array(
    jsonb_build_object('account_id', v_mint, 'amount', -1000),      -- ECONOMY.STARTER_GRANT
    jsonb_build_object('account_id', v_account, 'amount', 1000)));
  return v_account;
end;
$$;

-- +500 when the balance is below 50, at most once per 24 h. p_now exists for tests (plan D6).
create function public.claim_refill(p_user_id uuid, p_now timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_acct public.accounts;
  v_mint bigint;
  v_last timestamptz;
  v_n    bigint;
begin
  -- The row lock makes two concurrent refills run one after the other.
  select * into v_acct from public.accounts where user_id = p_user_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'profile_required';
  end if;
  if v_acct.balance >= 50 then                                      -- ECONOMY.REFILL_THRESHOLD
    raise exception using errcode = 'P0001', message = 'refill_not_needed';
  end if;

  select max(t.created_at), count(*) into v_last, v_n
  from public.ledger_txns t
  join public.ledger_entries e on e.txn_id = t.id
  where t.kind = 'refill' and e.account_id = v_acct.id;
  if v_last is not null and p_now < v_last + interval '24 hours' then   -- ECONOMY.REFILL_COOLDOWN_H
    raise exception using errcode = 'P0001', message = 'refill_cooldown';
  end if;

  select id into v_mint from public.accounts where kind = 'mint';
  perform public.post_txn('refill', null, 'refill:' || p_user_id || ':' || (v_n + 1), jsonb_build_array(
    jsonb_build_object('account_id', v_mint, 'amount', -500),       -- ECONOMY.REFILL_AMOUNT
    jsonb_build_object('account_id', v_acct.id, 'amount', 500)));
  return jsonb_build_object(
    'balance', v_acct.balance + 500,
    'next_refill_at', now() + interval '24 hours');
end;
$$;

-- Sum of every balance. Must always be 0.
create function public.ledger_invariant()
returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(balance), 0)::bigint from public.accounts;
$$;

-- claim_profile now also opens the wallet and records the accepted rules version, all in one
-- transaction (plan D2). Same rules as the 0001 version otherwise. SECURITY DEFINER because
-- service_role can no longer reach the wallet tables itself.
drop function public.claim_profile(uuid, text, text);

create function public.claim_profile(
  p_user_id uuid, p_username text, p_display_name text default null, p_rules_version int default null)
returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_display  text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_row      public.profiles;
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception using errcode = 'P0001', message = 'invalid_username';
  end if;
  v_display := coalesce(v_display, v_username);
  if char_length(v_display) > 40 or v_display ~ '[[:cntrl:]]' then
    raise exception using errcode = 'P0001', message = 'invalid_display_name';
  end if;

  select * into v_row from public.profiles where id = p_user_id;
  if found and v_row.username <> v_username then
    raise exception using errcode = 'P0001', message = 'profile_exists';
  end if;

  if not found then
    begin
      insert into public.profiles (id, username, display_name, rules_accepted_version)
      values (p_user_id, v_username, v_display, p_rules_version)
      returning * into v_row;
    exception when unique_violation then
      -- Either a concurrent identical claim by the same user, or someone else owns the name.
      select * into v_row from public.profiles where id = p_user_id;
      if not found then raise exception using errcode = 'P0001', message = 'username_taken'; end if;
      if v_row.username <> v_username then
        raise exception using errcode = 'P0001', message = 'profile_exists';
      end if;
    end;
  end if;

  -- A retried claim lands here too: it heals a missing wallet and never lowers the version.
  perform public.open_user_account(p_user_id);
  if p_rules_version is not null and coalesce(v_row.rules_accepted_version, 0) < p_rules_version then
    update public.profiles set rules_accepted_version = p_rules_version
    where id = p_user_id returning * into v_row;
  end if;
  return v_row;
end;
$$;

revoke execute on function
  public.ledger_append_only(),
  public.ledger_txn_balanced(),
  public.post_txn(text, uuid, text, jsonb),
  public.open_user_account(uuid),
  public.claim_refill(uuid, timestamptz),
  public.ledger_invariant(),
  public.claim_profile(uuid, text, text, int)
  from public, anon, authenticated, service_role;
grant execute on function
  public.post_txn(text, uuid, text, jsonb),
  public.open_user_account(uuid),
  public.claim_refill(uuid, timestamptz),
  public.ledger_invariant(),
  public.claim_profile(uuid, text, text, int)
  to service_role;

-- Profiles created before this migration get their wallet now (plan D11).
select public.open_user_account(id) from public.profiles;
```

- [ ] **Step 8: Run until green.** `pnpm exec supabase db reset && pnpm exec supabase test db`. Expected: every file passes, 000–015 included. Known things to check if one fails:
  - 014 calls `claim_profile` with two and three arguments: both still resolve to the new function through its defaults.
  - If 010 asserts the full list of public tables or functions, add `accounts`, `ledger_txns`, `ledger_entries` and the new functions to its lists.
  - `set constraints all immediate` in 021 test 20 must be the last statement before `finish()`.
- [ ] **Step 9: Check the concurrency claims by hand** (pgTAP is single-session). Open two `psql` sessions on `postgresql://postgres:postgres@127.0.0.1:54322/postgres`, create one user with a balance of 40, run `begin; select public.claim_refill('<id>');` in both, then `commit;` in the first. Expected: the second blocks, then fails with `refill_cooldown`. Paste both outputs into the PR description. PR 2 automates this through the API.
- [ ] **Step 10: Closing routine.** Commit `test: add wallet ledger pgTAP tests` then `feat: add accounts, ledger and wallet functions (migration 0002)`. Tick 2.1 and 2.3 in the ROADMAP. PR title `feat: Phase 2 PR 1, migration 0002 wallet ledger + RLS + pgTAP (needs 2 reviewers)`.

---

## PR 2 · Wallet API + randomized invariant test (tasks 2.2 API, 2.4)

**Files:**
- Create: `packages/game-core/src/config.ts`, `packages/game-core/test/config.test.ts`
- Modify: `packages/game-core/src/index.ts`, `supabase/functions/_shared/game-core.ts` (re-export `ECONOMY`, `RULES_VERSION`)
- Modify: `supabase/functions/api/contract.ts`, `errors.ts`, `errors.test.ts`, `app.ts`, `app.test.ts`, `routes/profile.ts`
- Create: `supabase/functions/api/routes/wallet.ts`, `integration/wallet.test.ts`, `integration/ledger-invariant.test.ts`
- Modify: `supabase/functions/api/integration/stack.ts` (`claimProfile` sends `rulesVersion`), `integration/profile.test.ts`
- Modify: `apps/mobile/src/api/client.ts` (`ApiPath`), `apps/mobile/src/app/onboarding.tsx` (send `rulesVersion: RULES_VERSION` so the app keeps working)

**Interfaces:** Consumes the PR 1 SQL functions. Produces the contract additions and `config.ts` in "Shared interfaces".

### Steps

- [ ] **Step 1: Branch** from `feat/db-wallet-ledger` (or `main` once PR 1 is merged). `pnpm test:api:up`.

- [ ] **Step 2: `game-core` config, test first.** `packages/game-core/test/config.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { ECONOMY, RULES_VERSION } from '../src/index.ts';

describe('config', () => {
  it('matches the economy table in ROADMAP §8', () => {
    expect(ECONOMY).toEqual({
      STARTER_GRANT: 1000,
      REFILL_AMOUNT: 500,
      REFILL_THRESHOLD: 50,
      REFILL_COOLDOWN_H: 24,
      FEE_BPS: 1000,
      STAKE_STEP: 5,
    });
  });
  it('has a positive integer rules version', () => {
    expect(Number.isInteger(RULES_VERSION) && RULES_VERSION >= 1).toBe(true);
  });
});
```

Run `pnpm --filter @versus/game-core test`: fails (no export). Create `config.ts` exactly as in "Shared interfaces", add `export { ECONOMY, RULES_VERSION } from './config.ts';` to `src/index.ts`, and re-export both from `supabase/functions/_shared/game-core.ts` next to `GAME_CORE_VERSION`. Run again: passes. Commit `feat: add economy constants and rules version to game-core`.

- [ ] **Step 3: Contract and errors.** Add the three codes and the types from "Shared interfaces" to `contract.ts`. In `errors.ts` add `refill_not_needed: 409`, `refill_cooldown: 409`, `rules_version_mismatch: 409` (the `satisfies` clause fails the type check until all three are there). In `errors.test.ts` add one case: `failureFromDb({ code: 'P0001', message: 'refill_cooldown' }).code === 'refill_cooldown'`, and one that `failureFromDb({ code: 'P0001', message: 'insufficient_funds' }).code === 'internal'` (D8).

- [ ] **Step 4: Write `integration/wallet.test.ts` first.** Use the helpers in `integration/stack.ts` (`readStack`, `appFor`, `createTestUser`, `claimProfile`, `call`, `userClient`, `adminClient`). Tests, one `Deno.test` each:
  1. *claim grants the starter coins*: after `claimProfile`, `userClient(...).from('accounts').select('balance').single()` → `ECONOMY.STARTER_GRANT`.
  2. *claim records the rules version*: the user's `profiles.rules_accepted_version` is `RULES_VERSION`.
  3. *claim without `rulesVersion`* → 400 `bad_request`; *with `RULES_VERSION + 1`* → 409 `rules_version_mismatch`; in both cases no profile row and no account exist.
  4. *a repeated claim does not grant twice*: balance still `STARTER_GRANT`, one `grant` row visible to the user.
  5. *refill needs a token*: `POST /api/wallet/refill` without `Authorization` → 401.
  6. *refill without a profile* → 403 `profile_required`.
  7. *refill at full balance* → 409 `refill_not_needed`.
  8. *refill below the threshold*: drain the user to 49 with `adminClient(s).rpc('post_txn', …)` (user → house, key `test:drain:<userId>`), then refill → 200, `balance === 49 + ECONOMY.REFILL_AMOUNT`, and `nextRefillAt` is 24 h ± 1 min from now.
  9. *refill twice* → second is 409 `refill_cooldown`.
  10. *two refills at once*: drain a fresh user to 49, fire two requests with `Promise.all` → exactly one 200 and one 409; final balance is 549.
  11. *clients cannot write the wallet*: with `userClient`, `update accounts set balance`, `insert into ledger_entries` and `rpc('post_txn')` all return an error and the balance is unchanged.
  12. *a user cannot read someone else's wallet*: user A's client selecting `accounts` and `ledger_entries` returns only A's rows after B has claimed too.
  13. *SQL and config agree*: covered by the literal `ECONOMY` values in tests 1 and 8.

  Run `deno task test:integration`: the new file fails (no route, claim rejects nothing).

- [ ] **Step 5: Implement.** In `routes/profile.ts`, after the existing checks:

```ts
    if (typeof rulesVersion !== 'number' || !Number.isInteger(rulesVersion)) {
      throw new ApiFailure('bad_request', 'rulesVersion must be an integer');
    }
    if (rulesVersion !== RULES_VERSION) throw new ApiFailure('rules_version_mismatch');
```

and pass `p_rules_version: rulesVersion` to the `claim_profile` RPC. Import `RULES_VERSION` from `../../_shared/game-core.ts`. Create `routes/wallet.ts`:

```ts
import { Hono } from 'hono';
import type { WalletRefillResponse } from '../contract.ts';
import type { ApiEnv, AppDeps } from '../deps.ts';
import { ApiFailure, failureFromDb } from '../errors.ts';
import { requireUser } from '../middleware.ts';

export function walletRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>().post('/refill', requireUser(deps), async (c) => {
    // No body is read: the caller comes from the verified token, the amount from the database.
    const { data, error } = await deps.admin.rpc('claim_refill', { p_user_id: c.get('userId') });
    if (error) throw failureFromDb(error);
    const row = (typeof data === 'object' && data !== null ? data : {}) as Record<string, unknown>;
    const { balance, next_refill_at: nextRefillAt } = row;
    if (typeof balance !== 'number' || typeof nextRefillAt !== 'string') {
      throw new ApiFailure('internal', 'internal error');
    }
    return c.json<WalletRefillResponse>({ balance, nextRefillAt });
  });
}
```

Mount it in `app.ts` with `.route('/wallet', walletRoutes(deps))`. The route-table test in `app.test.ts` must list `/api/wallet/refill` as a route that needs a token. Update `stack.ts` `claimProfile` to send `rulesVersion: RULES_VERSION`, add `'/wallet/refill'` to the app's `ApiPath`, and send `rulesVersion: RULES_VERSION` (from `@versus/game-core`) in `onboarding.tsx`'s `claimProfile` call.

- [ ] **Step 6: Run until green:** `deno task lint && deno task check && deno task test && deno task test:integration`, then `pnpm typecheck && pnpm test`. Commit `feat: grant starter coins on claim and add POST /wallet/refill`.

- [ ] **Step 7: The randomized invariant test (2.4).** `integration/ledger-invariant.test.ts`. One `Deno.test`, 1,000 steps, no HTTP: it calls the SQL functions through `adminClient(s).rpc(...)`, because the test is about the ledger, not the routes. Structure:

```ts
type Model = { users: Map<string, number>; house: number; lastRefill: Map<string, number>; clock: number };
type Op = {
  name: string;
  /** Relative weight when picking the next operation. */
  weight: number;
  /** Runs one step against the database and updates the model with what must have happened. */
  run: (ctx: { admin: SupabaseClient; model: Model; rnd: () => number; step: number }) => Promise<void>;
};
export const PHASE_2_OPS: Op[] = [/* grant, refill, spend, overdraw, replay, unbalanced */];
```

  - **PRNG:** a local `mulberry32(seed)`. The seed is `Number(Deno.env.get('LEDGER_SEED') ?? Date.now() % 2 ** 31)`, printed at the start and in every assertion message so a failure can be replayed with `LEDGER_SEED=<n> deno task test:integration`.
  - **`grant`** (weight 2, and forced when there are no users): `createTestUser` + `rpc('claim_profile', …)`; model: user = 1,000.
  - **`spend`** (weight 5): random user, random amount from 1 to their balance, `post_txn('stake_lock', null, 'inv:<seed>:<step>', user → house)`; model: user − amount, house + amount. This stands in for lost stakes until 3.4.
  - **`overdraw`** (weight 1): amount = balance + 1 + random; must fail with `insufficient_funds`; model unchanged.
  - **`replay`** (weight 1): repeat the most recent successful `spend` with the same key and entries; must return the same txn id; model unchanged.
  - **`unbalanced`** (weight 1): entries summing to a random non-zero value; must fail with `ledger_unbalanced`; model unchanged.
  - **`refill`** (weight 3): random user, `claim_refill(user, p_now)` where `p_now` is a model clock that each step advances by a random 0–8 h. The model predicts the result: success (+500) when balance < 50 and the last refill is ≥ 24 h before the clock, otherwise the matching error. To make refills reachable, `spend` picks "all but 0–49 coins" one time in four.
  - **After every step:** `rpc('ledger_invariant')` is 0; one `select kind, user_id, balance from accounts` shows no negative balance outside the mint, every user's balance equals the model, and the house equals the model.
  - **Extension point for 3.4:** export `PHASE_2_OPS` and `runInvariant(ops: Op[], steps: number)`. Task 3.4 passes `[...PHASE_2_OPS, lockStake, settle, refund]` and removes the `spend` stand-in.

  Note for the model clock: `ledger_txns.created_at` is the real database time, so the model stores `lastRefill` as "model clock at the refill" and passes `p_now = real now + clock offset`. Compare with the same offset arithmetic the SQL uses (`p_now < created_at + 24 h`), with the offset as the only moving part.

  Run it three times with different seeds, and once with `LEDGER_SEED=1`. Expected runtime under 2 minutes; if it is slower, lower the per-step read to one RPC by adding nothing to SQL: batch the two reads with `Promise.all`. Commit `test: add the randomized ledger invariant test`.

- [ ] **Step 8: Smoke through the real function.** `pnpm dev:api:auth`, create a user with `createTestUser`, then `curl -X POST …/functions/v1/api/wallet/refill -H "Authorization: Bearer <token>"` → `409 refill_not_needed`. Paste the output into the PR.
- [ ] **Step 9: Closing routine.** Tick 2.2 and 2.4. PR title `feat: Phase 2 PR 2, wallet API, starter grant on claim, ledger invariant test (needs 2 reviewers)`.

---

## PR 3 · Wallet tab (task 2.5)

**Files:**
- Create: `apps/mobile/src/lib/wallet.ts`, `wallet.test.ts`, `apps/mobile/src/api/wallet.ts`, `apps/mobile/src/hooks/use-wallet.ts`, `apps/mobile/src/components/balance-header.tsx`, `apps/mobile/src/app/(tabs)/wallet.tsx`
- Modify: `apps/mobile/src/app/(tabs)/_layout.tsx` (Wallet tab, glyph `¤`, between Friends and Profile), `apps/mobile/src/app/(tabs)/index.tsx` (show the balance header on Home), `package.json` (`dev:api:auth` no longer excludes `realtime`)

**Interfaces:** Consumes `WalletRefillResponse`, RLS reads on `accounts` / `ledger_entries` / `ledger_txns`, the `supabase_realtime` publication. Produces the app modules in "Shared interfaces".

### Steps

- [ ] **Step 1: Read the docs for the pinned versions** (§0.8) and note the links in the PR: supabase-js 2.118 Realtime Postgres Changes (channel filter syntax, how the user's token reaches the socket, cleanup with `removeChannel`), and PostgREST resource embedding for the history query.

- [ ] **Step 2: Pure logic, tests first.** `src/lib/wallet.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { formatCoins, historyLabel, refillState } from './wallet';

const at = (iso: string) => new Date(iso);

describe('historyLabel', () => {
  it.each([
    ['grant', 1000, 'Starter coins'],
    ['refill', 500, 'Refill'],
    ['stake_lock', -50, 'Stake locked'],
    ['settle', 90, 'Match won'],
    ['refund', 50, 'Stake refunded'],
  ] as const)('%s → %s', (kind, amount, label) => {
    expect(historyLabel(kind, amount)).toBe(label);
  });
});

describe('formatCoins', () => {
  it('groups thousands', () => expect(formatCoins(1040)).toBe('1,040'));
  it('signs gains and losses when asked', () => {
    expect(formatCoins(40, { signed: true })).toBe('+40');
    expect(formatCoins(-50, { signed: true })).toBe('−50');
  });
});

describe('refillState', () => {
  const now = at('2026-11-14T12:00:00Z');
  it('is not offered at 50 or more', () =>
    expect(refillState(50, null, now)).toEqual({ canRefill: false, reason: 'balance' }));
  it('is offered below 50 with no earlier refill', () =>
    expect(refillState(49, null, now)).toEqual({ canRefill: true }));
  it('waits out the 24 h cooldown', () =>
    expect(refillState(10, at('2026-11-14T00:00:00Z'), now)).toEqual({
      canRefill: false,
      reason: 'cooldown',
      availableAt: at('2026-11-15T00:00:00Z'),
    }));
  it('is offered again exactly 24 h later', () =>
    expect(refillState(10, at('2026-11-13T12:00:00Z'), now)).toEqual({ canRefill: true }));
});
```

Run `pnpm --filter @versus/mobile test`: fails. Implement `wallet.ts` with the signatures in "Shared interfaces": thresholds from `ECONOMY` in `@versus/game-core`; `formatCoins` builds the grouping by hand (no `Intl`, Hermes support varies) and uses `−` (U+2212) for negatives. Run: passes. The server still decides every refill; `refillState` only drives the button.

- [ ] **Step 3: Data layer.** `src/api/wallet.ts`:
  - `fetchBalance(userId)`: `supabase.from('accounts').select('balance').eq('user_id', userId).single()` → `number`.
  - `fetchHistory()`: `supabase.from('ledger_entries').select('id, amount, ledger_txns(kind, match_id, created_at)').order('id', { ascending: false }).limit(50)` → `HistoryRow[]`. RLS already limits it to the caller's entries.
  - `fetchLastRefillAt()`: `supabase.from('ledger_txns').select('created_at').eq('kind', 'refill').order('id', { ascending: false }).limit(1).maybeSingle()` → `Date | null`.
  - `refill()`: `apiPost<WalletRefillResponse>('/wallet/refill', {})`.

- [ ] **Step 4: Hooks.** `src/hooks/use-wallet.ts`: the three queries plus `useRefill`, which on success sets `WALLET_BALANCE_KEY` from the response and invalidates the history and last-refill queries. `useWalletBalance` also opens one channel while mounted:

```ts
const channel = supabase
  .channel(`wallet:${userId}`)
  .on(
    'postgres_changes',
    { event: 'UPDATE', schema: 'public', table: 'accounts', filter: `user_id=eq.${userId}` },
    (payload) => {
      const balance = (payload.new as { balance?: unknown }).balance;
      if (typeof balance === 'number') queryClient.setQueryData(WALLET_BALANCE_KEY, balance);
      void queryClient.invalidateQueries({ queryKey: WALLET_HISTORY_KEY });
    },
  )
  .subscribe();
return () => void supabase.removeChannel(channel);
```

Put the subscription in one place (a `WalletSync` component mounted in `(tabs)/_layout.tsx`), so Home and Wallet share one socket subscription. Queries also refetch on screen focus (the fallback in D9). Sign-out already clears the query cache; make sure it also removes the channel (unmount does it, because `(tabs)` unmounts at sign-out).

- [ ] **Step 5: Screens.** `BalanceHeader` (`testID="wallet-balance"`): the number from `formatCoins`, the word "coins", and the line "Virtual coins. No cash value." `(tabs)/wallet.tsx`: the header; the refill area (button "Get 500 coins" when `canRefill`; otherwise "Refill is available when you have fewer than 50 coins" or "Next refill at <local time>"; server errors `refill_cooldown` / `refill_not_needed` show the same two messages); the history `FlatList` (label, local date, signed amount; empty state "No coin activity yet"); pull to refresh. Give the list `contentInsetAdjustmentBehavior="automatic"`. Home shows `BalanceHeader` above the greeting. No stake or "earn more" prompts anywhere (§3.16).

- [ ] **Step 6: Run Realtime locally.** In `package.json`, remove `realtime,` from the `dev:api:auth` exclusion list only. `pnpm dev:api:stop && pnpm dev:api:auth`.

- [ ] **Step 7: Verify on the iOS simulator** (Metro without `CI=1`). New user → Home and Wallet show 1,000 and one "Starter coins" row. With the Wallet tab open, drain the user from a terminal (`post_txn` through `psql` or a short Deno script using `adminClient`): the balance changes to 49 **without touching the phone**, a "Stake locked" row appears, the refill button turns on. Tap it: 549, a "Refill" row, the button changes to "Next refill at …". Screenshots: `2.5-ios-01-wallet-start.png`, `-02-live-update.png`, `-03-refilled.png`, `-04-cooldown.png`. If the live update does not arrive, check that the `realtime` container is running and that `accounts` is in the publication before changing code.
- [ ] **Step 8: Closing routine.** Tick 2.5. PR title `feat: Phase 2 PR 3, wallet tab with live balance, history and refill`.

---

## PR 4 · Rules screen (task 2.6)

**Files:**
- Create: `apps/mobile/src/lib/rules-content.ts`, `rules-content.test.ts`
- Modify: `apps/mobile/src/app/rules.tsx`, `apps/mobile/src/components/rules-summary.tsx`, `apps/mobile/src/app/onboarding.tsx`, `apps/mobile/src/app/(tabs)/profile.tsx` (link "Rules" if it is not there yet)

**Interfaces:** Consumes `RULES_VERSION`, `ECONOMY` from `@versus/game-core`; `ClaimProfileRequest.rulesVersion` (PR 2).

### Steps

- [ ] **Step 1: Content as data, test first.** `rules-content.ts` exports `RULES_SECTIONS: readonly { title: string; body: readonly string[] }[]` and `feeExample(stake: number): { pot: number; fee: number; winnerReceives: number }` (`pot = 2 × stake`, `fee = floor(pot × FEE_BPS / 10_000)`). Test: `feeExample(50)` is `{ pot: 100, fee: 10, winnerReceives: 90 }`; `feeExample(10)` is `{ pot: 20, fee: 2, winnerReceives: 18 }`; every section has a title and at least one line; the joined text contains "no cash value" and does not contain "recommend" (§3.16). When task 3.1 adds `settleAmounts` to `game-core`, `feeExample` is replaced by it.

- [ ] **Step 2: Write the sections** in plain language, from ROADMAP §8 and §10.2. Numbers come from `ECONOMY` and `feeExample`, never typed by hand:
  1. **Coins**: virtual, no cash value; cannot be bought, sold, cashed out or sent to another player. 1,000 to start; 500 more when you have fewer than 50, once every 24 hours.
  2. **Stakes**: both players put in the same amount, from 10 to 500 in steps of 5; both stakes are locked before anyone plays.
  3. **Winning and the fee**: the winner gets the pot minus a 10% fee; worked example at 50 (pot 100, fee 10, winner receives 90, so +40 for the winner and −50 for the loser).
  4. **Ties and forfeits**: a draw returns both stakes with no fee; if one player forfeits or runs out of time to play, the other wins; if both do, both stakes come back.
  5. **Time limits**: 24 hours to answer a challenge, 24 hours to play, rounds last two minutes or less.
  6. **Fair play**: both players get the same round; the server works out every score.
  7. **Ratings and fair matches**: a rating per game starting at 1200; friends are labelled Even, Tough or Long shot; a big rating gap shows a warning and can limit the stake; new players have a lower stake limit for their first 5 rated games.

  The break-even and expected-value explanation is added by task 7.4, not here.

- [ ] **Step 3: Screen.** `rules.tsx` renders the sections in a `ScrollView` (`contentInsetAdjustmentBehavior="automatic"`) and ends with `Rules version {RULES_VERSION}` (`testID="rules-version"`). `rules-summary.tsx` keeps its three short lines for onboarding and adds a "Read the full rules" link to `/rules`. Check that `/rules` is reachable from onboarding (signed in, no profile): if the root guard blocks it, show the sections inside the onboarding step instead of navigating.

- [ ] **Step 4: Onboarding.** The step-3 button reads "I agree, continue" and the text above it says "By continuing you accept the rules (version {RULES_VERSION})." The claim already sends `rulesVersion` (PR 2). On `rules_version_mismatch`, show "The rules were updated. Update the app and try again."

- [ ] **Step 5: Verify on the iOS simulator.** New user through onboarding; then `select rules_accepted_version from profiles where username = '<name>'` → `1`. Open Rules from Profile: all seven sections and "Rules version 1". Screenshots `2.6-ios-01-onboarding-rules.png`, `-02-rules-page.png`, plus the query output in the PR.
- [ ] **Step 6: Closing routine.** Tick 2.6; set the Phase 2 status row to ☑ if PR 3 is merged too. PR title `feat: Phase 2 PR 4, versioned rules page and rules acceptance in onboarding`.

---

## Human checkpoints

| # | When | Who | What |
|---|---|---|---|
| H0 | Before anything | A teammate | Approve this plan (§0.2), including D1–D12 and the open questions |
| H1 | Before PR 1 | Catcher + a reviewer | Get Phase 1 PRs 5–8 onto `main`: open and merge one PR from `feat/push` into `main` (its content was already reviewed as #15, #17, #18, #19) |
| H2 | PR 1 and PR 2 | Two teammates each | Review the ledger SQL, RLS, grants and the money tests (§0.11) |
| H3 | PR 3 and PR 4 | A reviewer | Review and merge |
| H4 | When the hosted `dev` project exists (Phase 0.4) | Catcher | `pnpm exec supabase db push` (applies 0001 and 0002), `pnpm exec supabase functions deploy api`, and check in the dashboard that Realtime is on for `accounts` |

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| A money bug ships because the tests were written to fit the code | Tests are written and seen failing first (PR 1 Steps 2–6); the randomized test checks the database against an independent model; two reviewers |
| `SECURITY DEFINER` functions are a privilege-escalation surface | `search_path = ''`, every object schema-qualified, execute revoked from everyone and granted to `service_role` only; 023 tests that `authenticated` and `anon` cannot call them |
| Making `claim_profile` `SECURITY DEFINER` changes a reviewed Phase 1 function | The body is the 0001 logic plus the wallet calls; 014 (Phase 1 tests) must pass unchanged |
| The Realtime container is too heavy for the 8 GB Mac | It only runs in the app-dev stack. The wallet stays correct without it (refetch on focus and after refill) |
| Realtime delivers nothing under RLS | Step 7 of PR 3 checks it by hand; the publication is asserted in pgTAP; fallback as above |
| The invariant test is slow or flaky in CI | Seeded and replayable; no HTTP; if it exceeds 2 minutes in CI, run 1,000 steps locally and 300 in CI with the count from an env var, and say so in the PR |
| Someone merges `demo/mvp` | This plan and `CLAUDE.md` say not to; its migrations have the same file names and would conflict on purpose |
| Existing local users have `rules_accepted_version = null` | `pnpm exec supabase db reset`. No gate reads the column in Phase 2 (Q3) |

## Open questions for the team (defaults apply until someone says otherwise)

| # | Question | Default |
|---|---|---|
| Q1 | May `service_role` be limited to `SELECT` on the wallet tables (D1)? It means Phase 3's money functions must be `SECURITY DEFINER` too. | Yes |
| Q2 | Is `p_now` on `claim_refill` acceptable as a test seam (D6)? The alternative is no automated test of the 24 h boundary. | Yes |
| Q3 | What happens when `RULES_VERSION` goes up: must existing users accept again before playing? | Not in Phase 2. Decide when a version bump is first needed; it needs a new route and a gate |
| Q4 | Should refill errors be 409 for both cases (D8), or 429 for the cooldown? | 409 for both |
| Q5 | History length: 50 newest rows with no paging (D10)? | Yes |
| Q6 | Wallet tab position and glyph: between Friends and Profile, `¤`? | Yes, until the icons of task 9.2 |
| Q7 | Should Home show the balance too? | Yes, the same header component |
| Q8 | The `mint` and `house` balances are not readable by clients. Is a "coins in circulation" view wanted for the demo? | No. `scripts/` or `psql` can read them |

## Deliberate deviations from ROADMAP §7 / §11 (for the reviewers)

- **`claim_profile` gains a fourth argument and opens the wallet itself** instead of the route calling `open_user_account` separately (D2). §11 task 2.2 says "`open_user_account()` called from `/profile/claim`"; it still is, one level down, in the same transaction.
- **`claim_refill` has a second, optional argument** `p_now` (D6). §7 lists `claim_refill(user_id)`.
- **`ClaimProfileRequest` gains a required `rulesVersion`** (D3). §5 does not list the field.
- **`config.ts` is created in Phase 2** with `ECONOMY` and `RULES_VERSION` only (D4); §11 puts `config.ts` in task 3.1, which extends it. `RULES_VERSION` is not in Appendix A and should be added there when this plan is approved.
- **Indexes and guards beyond §7:** the one-mint-one-house unique index, the two `ledger_entries` indexes, the `TRUNCATE` triggers, and the `ledger_bad_entry` check. None changes a table's shape.
- **Wallet history rows do not link to matches yet** (D10); task 3.7 adds the link with the match screen.
- **The 2.4 harness uses a `spend` stand-in** (user → house through `post_txn`) for lock/settle/refund, which do not exist until 3.4, as §11 anticipates.
- **Android is not part of any acceptance step** (iOS only, 2026-11-10).

## References (check them for the pinned versions before use, §0.8)

- Supabase Realtime, Postgres Changes: <https://supabase.com/docs/guides/realtime/postgres-changes>
- Supabase row-level security and `SECURITY DEFINER` functions: <https://supabase.com/docs/guides/database/postgres/row-level-security>, <https://supabase.com/docs/guides/database/functions>
- PostgREST resource embedding: <https://docs.postgrest.org/en/stable/references/api/resource_embedding.html>
- pgTAP assertions (`throws_ok`, `lives_ok`, `is`): <https://pgtap.org/documentation.html>
- Postgres constraint triggers and `SET CONSTRAINTS`: <https://www.postgresql.org/docs/17/sql-createtrigger.html>, <https://www.postgresql.org/docs/17/sql-set-constraints.html>
- TanStack Query v5 `setQueryData` / `invalidateQueries`: <https://tanstack.com/query/v5/docs/reference/QueryClient>
