# Phase 3 · Match Engine (built with `dev_tap`): Implementation Plan

> **For agentic workers:** Execute this plan PR by PR (superpowers:executing-plans or superpowers:subagent-driven-development). Steps use checkbox (`- [ ]`) syntax. **Do not start any step until a teammate has approved this plan (ROADMAP §0.2), or Catcher says to start without that approval.** Steps marked 🧑 **HUMAN** must be done by a person. The agent stops, says exactly what is needed, and waits. The agent never creates accounts, signs in to a service, enters credentials, or changes repo or dashboard settings.

**Goal:** Two friends can stake the same number of coins on a round of `dev_tap`, play it at different times, and have the server score it, pay the winner the pot minus the 10% fee, and update both ratings. Every later game plugs into this engine without changing it.

**Architecture:** `packages/game-core` gains the `GameModule` contract, the seeded RNG, the economy, Elo, guardrail and settlement rules, and the `dev_tap` module. Three migrations add the match tables with RLS (`0003`), the SQL functions that move stakes and record play (`0004`), and the scheduled sweep (`0005`). The `api` Edge Function loads state with one SQL call, runs `game-core`, and writes the result with one SQL call; it settles a match as soon as the rules allow. The app reads matches through `get_my_match_views()` and Realtime, and sends only inputs.

**Tech stack:** Postgres 17 + pgTAP · `pg_cron`, `pg_net`, Vault · Supabase CLI 3.0.0 · supabase-js 2.118.0 · Hono 4.13.16 on Deno 2.9.8 · Expo SDK 58 (expo-router 58.0.30) · TanStack Query 5 · Vitest 5.1.0. Versions are from ADR 0002. No new npm dependencies.

**Spec:** `ROADMAP.md` §11 Phase 3 (tasks 3.1–3.8), with §3 (all constraints), §5 (routes), §7 (migration 0003, SQL functions, RLS table), §8 (match and player states, settlement, timers, economy, EV), §9.0, §9.1, §9.6, §10.2-A/B and Appendix A. `CLAUDE.md` is the quick reference. ADRs 0001–0003 apply. The Phase 2 plan (`docs/plans/phase-2-coin-wallet-ledger.md`) defines patterns reused here: `service_role` has `SELECT` only and writes through `SECURITY DEFINER` functions (its D1), `p_now` as a test seam (its D6), the invariant test's `Op` list.

## Global constraints (ROADMAP §3, applied to Phase 3)

- **No real money** (§3.1). Coins move only between a user, the match escrow and the house. No route or function sends coins from one user to another.
- **Server-authoritative** (§3.2). No request type has a score field. Scores come from `game-core` running in `api` on states that `api` itself stored.
- **Skill only** (§3.3). One seed and one config per match, stored in `match_secrets`, used for both players.
- **Equal stakes, locked before play** (§3.4). `start_round` only works on an `active` match, and a match is only `active` when both stakes are in escrow.
- **Fee** (§3.5): `fee = floor(pot × 10%)` to the house; a draw refunds both stakes with no fee.
- **Money writes are server-only** (§3.6). Clients get no write on any match table. RLS is on for every table.
- **Ledger integrity** (§3.7). Every coin movement is one `post_txn` call. `ledger_invariant()` = 0 after every step of the randomized test.
- **`game-core` is pure** (§3.8, §3.14): no React, no Supabase, no `Math.random`, no `Date.now`, no `any`.
- **Rounds ≤ 2 minutes** (§3.9); **hidden information stays on the server** (§3.10); **the opponent's score is hidden in async mode** until the viewer has finished (§3.11).
- **Every match stores `rules_version`** (§3.15). **EV numbers are informational** (§3.16): no stake suggestion anywhere.
- **Tests first** (§0.3) for everything in `game-core` and every SQL function that moves coins: the test is written and seen to fail before the code.
- **Review** (§0.11): a PR and green CI. PRs 2, 3 and 5 touch settlement and RLS, so ask a teammate to look at them; the request does not block the merge.
- **iOS only** (Catcher, 2026-11-10). **Off-limits paths:** `scripts/`, `content/`, `docs/spec/`, `.github/pull_request_template.md`, `docs/decisions/0000-template.md`.
- Work only on feature branches. Never push to `main`. No secrets in git. Format with Prettier, never `deno fmt`.

### Repo facts that matter here

- Phases 1 and 2 are on `main`. `game-core` has only `version.ts` and `config.ts` (`ECONOMY`, `RULES_VERSION`).
- **`demo/mvp` is reference only.** Its `0003_matches.sql`, `routes/matches.ts`, `dev-tap` module and match screens are a starting point. What it lacks: `match_secrets`, `match_actions`, ratings, `get_match_view`, forfeits, cancel, the sweep, timers, the guardrail, pushes, and most tests. Never merge it.
- `supabase/tests/database/012_friendships_invites_rls.test.sql` inserts a `dev_tap` game and expects it to be the only row. PR 2 seeds the games, so that test changes (PR 2 Step 5).
- `010_social_schema.test.sql` test 21 asserts that clients can execute no function in `public`. PR 2 adds two read functions clients may call; the test gets an allowlist.
- `supabase/seed.sql` does not exist (`config.toml` lists it; the CLI skips a missing file). The games rows go in the migration so hosted projects get them too.
- `[functions.api] verify_jwt = false`: the function checks tokens itself (ADR 0003).
- The dev Mac has 8 GB of RAM. Start only the stack a test needs.

## Definition of done for Phase 3 (ROADMAP §11 accept criteria)

1. **3.1** Vitest proves: RNG determinism; the §8 economy and EV tables; Elo known values (1200 vs 1200, win, K = 40 → 1220 / 1180); guardrail boundaries at gaps of 299 / 300 / 499 / 500.
2. **3.2** `dev_tap` tests: the 5 s window, the 40 ms minimum interval, finished at 5 s.
3. **3.3** pgTAP proves: a non-participant cannot read a match; `match_secrets` is unreadable by clients; the opponent's score is redacted in async mode until the caller finishes.
4. **3.4** pgTAP proves, written first: payout and fee amounts, the draw refund, a second settle is a no-op, settling a non-active match fails. The randomized invariant test runs with lock, settle and refund operations.
5. **3.5** The challenge and match routes work end to end, settle inline, and send the three pushes.
6. **3.6** The sweep expires, finishes, forfeits, settles and voids; `pg_cron` calls it every minute.
7. **3.7** On the iOS simulator: Home lists, New Challenge, Challenge detail, the match screen with countdown and clock sync, Results. Screenshots in `docs/evidence/phase-3/`.
8. **3.8** Every listed integration test exists and passes (the list is in PR 4 Step 3 and PR 5 Step 5).
9. **Phase accept** (🧑 H5, needs two iPhones and the hosted `dev` project): two phones play a 50-coin `dev_tap` match; the winner nets +40, the loser −50, the house +10; ratings update; `ledger_invariant()` = 0. Until the hardware exists, the same run on one simulator against a second user driven through the API is the evidence, and the Phase 3 status stays ◐.
10. CI (`js`, `functions`, `db`) is green on every PR.

## Decisions this plan makes (reviewers: check these first)

| # | Decision | Why |
|---|---|---|
| D1 | **Three migrations, numbered in build order:** `0003_matches_ratings.sql` (tables, RLS, read functions), `0004_match_functions.sql` (write functions), `0005_sweep.sql` (sweep + schedule). ROADMAP §7's content and quick-match migrations become `0006` and `0007`. | Three reviewable PRs instead of one of about 1,500 lines. A merged migration is never edited. §7 already says migrations are "numbered in build order". |
| D2 | **`service_role` gets `SELECT` only on every match table.** All writes go through `SECURITY DEFINER` functions (`search_path = ''`) executable only by `service_role`. `lock_stake` and `stake_refund_entries` are executable by nobody: only other functions call them. | Same rule as the wallet (Phase 2 D1). A bug in API code cannot write a score, a status or a rating directly. |
| D3 | **Three read functions.** `match_view_for(match, user)` is internal to the server. `get_match_view(match)` and `get_my_match_views(limit)` use `auth.uid()` and are executable by `authenticated`. The view carries scores, never game `state`. | §7 says clients read match detail through `get_match_view()` and get no access to `match_players`. Home needs "have I played yet?" for every active match, which only `match_players` knows; one call for the list avoids N calls. Raw state can hold things a client must not see in later games, so it stays out. |
| D4 | **`GET /api/matches/:id` is "sync, then view".** It finishes the caller's round if it is over by the server's clock, settles the match if the rules allow, then returns the view. | `dev_tap` and Word Race end by time, not by a last action. Without this a finished round would wait up to a minute for the sweep. |
| D5 | **Every round starts 3 s after `/start`** (`TIMERS.LIVE_COUNTDOWN_MS`). `started_at = now + 3 s`; an action before that is refused (`round_not_started`). The app shows 3-2-1 from the server clock. | Task 3.7 asks for a countdown and clock sync. Without a lead-in, the network delay of the `/start` response comes out of a 5 s round. |
| D6 | **A forfeit ends the match at once.** If exactly one player has forfeited, the other wins, whether or not they have played. If both have, the match is void. | The §8 state diagram: "active → settled: both finished, or exactly one forfeited". No match waits on a round that cannot change the result. |
| D7 | **`dev_tap` is rated.** Whether a game is rated is a field of its registry entry (`rated`). | The Phase 3 accept line says "ratings update" after a `dev_tap` match, and it is the only game until Phase 4. §10.2-A says `dev_tap` is unrated; the two disagree (Q1). Ratings are per game, so a `dev_tap` rating affects nothing else. |
| D8 | **Winner, tiebreak and ratings are computed in TypeScript** and passed to `settle_match`. SQL checks what it can without the rules: the winner is a participant and did not forfeit; with both finished, the winner's score is not lower; a draw needs equal scores; the escrow holds exactly `2 × stake`; each `before` rating is still current. | §7: one source of truth for rules. The SQL checks make a wrong call from the API fail instead of paying the wrong person. |
| D9 | **Ratings use optimistic locking.** `settle_match` raises `rating_stale` when a player's rating changed since the API read it; the API reads again and retries (up to 3 times). | Two of one player's matches in the same game can settle at the same moment. |
| D10 | **Guardrail in the API, from `game-core`.** `POST /challenges` rejects a stake above the cap (`stake_over_limit`) and requires `confirmGuardrail: true` when the gap is 300 or more (`guardrail_confirmation_required`). `respond` requires the same confirmation to accept. The cap is not re-checked at accept. | §10.2-B says the guardrail is enforced in `POST /challenges`. The person at risk is often the one being challenged, so they confirm too. The stake was valid when it was locked. |
| D11 | **The sweep route is guarded by its own secret** (`SWEEP_SECRET`: a function secret, and a Vault secret for `pg_cron`), not the service key. With no secret configured, the route always answers 401 and the cron job does nothing. | `pg_net` writes request headers to a queue table that any database login can read. A leaked sweep secret can only trigger a sweep. |
| D12 | **Time-based transitions use the database clock.** `sweep_due(p_limit, p_now default now())` takes `p_now` only so tests can move time. The route never passes it. | One clock for deadlines. Same seam as `claim_refill`. |
| D13 | **The game registry is injected** (`AppDeps.games`). Tests pass a `dev_tap` with a 300 ms window, or `rated: false`. | Deadline and rating paths can be tested in milliseconds and without a second game. |
| D14 | **A non-participant gets 404 `match_not_found`**, the same answer as an unknown id. | §9.6 says 409/422. A different answer would confirm that the match exists. |
| D15 | **Four pushes:** challenge received, challenge accepted, opponent finished, match settled. | §2 lists three. Without "accepted" the challenger never learns that it is their turn (Q4). |
| D16 | **`dev_tap` taps are sent one at a time**, each waiting for the previous answer. A tap that is not answered before the window closes does not count. | §9.6 requires `seq = next_seq`. This is the engine test game; later games send far fewer actions. |
| D17 | **Economy and timer numbers are literals in SQL** (24 hours, fee 1000 bps, rating 1200), each with a comment naming the `game-core` key. Tests compare both sides. Round length, grace and lead-in are passed in from TypeScript. | Same as Phase 2 D5. |
| D18 | **ADR 0004** records D5, D6, D7, D11 and D1's renumbering, because they add to or interpret §8 and §10. | §0.5: locked rules change only through an ADR. |

## Local services each test needs

| Stack | Command (repo root) | Used by |
|---|---|---|
| none | — | `pnpm test` (Vitest), `deno task test` (unit) |
| db-only | `pnpm exec supabase db start` | `pnpm exec supabase test db` (pgTAP) |
| api-test | `pnpm test:api:up` | `deno task test:integration` |
| app-dev | `pnpm dev:api:auth` | The app on the iOS simulator |

After a migration changes: `pnpm exec supabase db reset`, then the tests.

## PR map and order

| Order | Branch | Tasks | Workstream | Depends on |
|---|---|---|---|---|
| 0 | `docs/phase-3-plan` | this plan | — | — |
| 1 | `feat/game-core-foundations` | 3.1, 3.2 | D · AI / C · Games | PR 0 |
| 2 | `feat/db-matches` | 3.3 | A · Backend | PR 0 (parallel with PR 1) |
| 3 | `feat/db-match-functions` | 3.4 | A · Backend | PR 2 |
| 4 | `feat/api-matches` | 3.5, most of 3.8 | A · Backend | PR 1, PR 3 |
| 5 | `feat/api-sweep` | 3.6, rest of 3.8 | A · Backend | PR 4 |
| 6 | `feat/app-challenges` | 3.7 (Home, New Challenge, Challenge detail) | B · App shell | PR 4 |
| 7 | `feat/app-match` | 3.7 (match screen, `dev_tap`, Results) | B · App shell / C · Games | PR 6 |
| 8 | `feat/invite-challenges` | §8 "Invites with a challenge attached" | A + B | PR 7. Optional in this phase (Q5) |

**Suggested calendar** (W2–W3, Nov 11–24): PR 1 + PR 2 Nov 12–13 · PR 3 Nov 14–15 · PR 4 Nov 16–18 · PR 5 Nov 19 · PR 6 Nov 20–21 · PR 7 Nov 22–24. Darts (4.1) can start as soon as PR 1 is merged.

### Every PR's closing routine

- [ ] `pnpm lint --ignore-pattern '.claude/**' && pnpm typecheck && pnpm test && pnpm format:check`. Add `pnpm exec supabase db reset && pnpm exec supabase test db` if SQL changed. Add `deno task lint && deno task check && deno task test` and `deno task test:integration` (api-test stack up) in `supabase/functions/api` if function code changed. Paste the output into the PR description.
- [ ] UI changes: iOS simulator screenshots under `docs/evidence/phase-3/`, linked in the PR.
- [ ] Tick the task box(es) in `ROADMAP.md` §11 only when the accept criterion is met; set the Phase 3 status row to ◐.
- [ ] Append a `PROMPT_LOG.md` entry (Appendix B). Update `CLAUDE.md` → **Current status** and **Commands**.
- [ ] Conventional Commit(s), push the branch, open the PR with the Appendix C checklist in the body.
- [ ] 🧑 **HUMAN:** merge once CI is green.

---

## Shared interfaces (used by several PRs)

### `packages/game-core` (PR 1)

```ts
// types.ts: the §9.0 contract, verbatim, plus:
export type AnyGameModule = GameModule<unknown, unknown, unknown, unknown, unknown, unknown, unknown>;
export type GameEntry = { module: AnyGameModule; rated: boolean };
export type GameRegistry = Partial<Record<GameId, GameEntry>>;

// rng.ts
export type Rng = { next(): number; int(min: number, max: number): number; shuffle<T>(items: readonly T[]): T[] };
export function createRng(seed: string): Rng;

// economy.ts
export function settleAmounts(stake: number): { pot: number; fee: number; winnerReceives: number };
export function expectedValue(stake: number, p: number): number;
export function breakEvenWinProbability(stake: number): number;
export function isValidStake(stake: number, minStake: number, maxStake: number): boolean;

// elo.ts
export type Rated = { rating: number; ratedGames: number };
export type RatingChange = { before: number; after: number };
export function expectedScore(rating: number, opponentRating: number): number;
export function kFactor(ratedGames: number): number;
export function rateMatch(a: Rated, b: Rated, outcome: 'a' | 'b' | 'draw'): { a: RatingChange; b: RatingChange };

// guardrail.ts
export type GapLabel = 'even' | 'tough' | 'long_shot';
export type Guardrail = {
  gap: number;
  label: GapLabel;
  /** The highest stake allowed, already limited to the game's own range. */
  maxStake: number;
  needsConfirmation: boolean;
  /** Win probability of the lower-rated player. */
  underdogWinProbability: number;
  newcomer: boolean;
};
export function gapLabel(gap: number): GapLabel;
export function stakeGuardrail(input: { a: Rated; b: Rated; minStake: number; maxStake: number }): Guardrail;

// settlement.ts
export type SeatStatus = 'waiting' | 'playing' | 'finished' | 'forfeited';
export type Seat<S> = { status: SeatStatus; state: S | null };
export type Settlement =
  | { kind: 'wait' }
  | { kind: 'void' }
  | { kind: 'draw'; reason: 'draw' }
  | { kind: 'win'; winner: 'a' | 'b'; reason: 'score' | 'tiebreak' | 'forfeit' };
export function decideSettlement<S>(
  game: { score(state: S): number; tiebreak(a: S, b: S): number },
  a: Seat<S>,
  b: Seat<S>,
): Settlement;

// games/registry.ts
export const GAMES: GameRegistry; // { dev_tap: { module: devTap, rated: true } }
export function getGame(registry: GameRegistry, id: string): GameEntry | null;
```

### SQL (PR 2, PR 3, PR 5)

Rule violations are SQLSTATE `P0001` with the code as the message, as in `0001` and `0002`.

| Function | Who may execute | Returns | Raises |
|---|---|---|---|
| `match_view_for(p_match_id uuid, p_user_id uuid)` | `service_role` | `jsonb` view | `match_not_found` |
| `get_match_view(p_match_id uuid)` | `authenticated` | `jsonb` view for `auth.uid()` | `match_not_found` |
| `get_my_match_views(p_limit int default 50)` | `authenticated` | `jsonb` array, newest first | — |
| `lock_stake(p_match_id uuid, p_user_id uuid)` | nobody (internal) | `bigint` txn id | `match_not_found`, `profile_required`, `insufficient_funds` |
| `refund_match(p_match_id uuid, p_new_status text)` | `service_role` | `boolean` (false when already closed) | `match_not_found`, `match_not_pending`, `match_not_active` |
| `settle_match(p_match_id uuid, p_winner_id uuid, p_result jsonb, p_ratings jsonb default null)` | `service_role` | `boolean` (false when already settled) | `match_not_found`, `match_not_active`, `rating_stale`, plain exceptions for a call the rules do not allow |
| `create_challenge(p_challenger uuid, p_opponent uuid, p_game_id text, p_stake int, p_origin text default 'challenge')` | `service_role` | `uuid` match id | `game_not_available`, `invalid_stake`, `user_not_found`, `not_friends`, `profile_required`, `insufficient_funds` |
| `respond_challenge(p_match_id uuid, p_user_id uuid, p_accept boolean, p_seed text default null, p_config jsonb default null)` | `service_role` | `text` `'active'` or `'declined'` | `match_not_found`, `not_recipient`, `match_not_pending`, `challenge_expired`, `insufficient_funds` |
| `cancel_challenge(p_match_id uuid, p_user_id uuid)` | `service_role` | `boolean` | `match_not_found`, `not_challenger`, `match_not_pending` |
| `match_player_context(p_match_id uuid, p_user_id uuid)` | `service_role` | `jsonb` (below) | `match_not_found` |
| `start_round(p_match_id uuid, p_user_id uuid, p_state jsonb, p_round_ms int, p_lead_ms int)` | `service_role` | `jsonb` context | `match_not_found`, `match_not_active`, `play_window_closed` |
| `record_action(p_match_id uuid, p_user_id uuid, p_seq int, p_action jsonb, p_outcome jsonb, p_elapsed_ms int, p_state jsonb, p_score int, p_finished boolean)` | `service_role` | `boolean` | `match_not_found`, `match_not_active`, `not_playing`, `seq_conflict`, `round_over` |
| `finish_round(p_match_id uuid, p_user_id uuid)` | `service_role` | `boolean` | — |
| `forfeit_player(p_match_id uuid, p_user_id uuid)` | `service_role` | `boolean` | `match_not_found`, `match_not_active` |
| `settle_context(p_match_id uuid)` | `service_role` | `jsonb` or null | — |
| `sweep_due(p_limit int default 200, p_now timestamptz default now())` | `service_role` | `jsonb` `{"expired": [ids], "settle": [ids]}` | — |
| `invoke_sweep()` | nobody (`pg_cron` runs it as owner) | `void` | — |

`match_player_context` returns `{ game_id, match_status, play_by, player_status, state, next_seq, score, config, elapsed_ms, started_at, deadline_at, past_deadline, server_now }`. `elapsed_ms` is negative during the 3 s lead-in and null before `/start`.

The match view (`match_view_for`) is `{ id, game_id, origin, play_mode, status, stake, rules_version, challenger_id, opponent_id, respond_by, play_by, live_start_at, winner_id, result, created_at, responded_at, settled_at, server_now, me: { user_id, status, score, started_at, deadline_at, finished_at, rating_before, rating_after }, opponent: { user_id, status, score, started_at, finished_at, rating_before, rating_after } }`. `opponent.score` is null unless the match is settled or void, the mode is live, or the caller has finished or forfeited.

`matches.result`, written at settle: `{ "scores": { "<user id>": 12, "<user id>": 9 }, "reason": "score" | "tiebreak" | "forfeit" | "draw", "pot": 100, "fee": 10, "winner_receives": 90 }` (`fee` 0 and no `winner_receives` for a draw).

`p_ratings`: `[{ "user_id": "…", "before": 1200, "after": 1220 }, …]`, or null for an unrated game.

### HTTP contract additions: `supabase/functions/api/contract.ts` (PR 4, PR 5)

```ts
// Added to ApiErrorCode:
  | 'not_friends' // 403: challenges only go to accepted friends
  | 'not_challenger' // 403: only the challenger can cancel
  | 'match_not_found' // 404: unknown match, or the caller is not in it
  | 'game_not_available' // 409: unknown or disabled game
  | 'insufficient_funds' // 409: the stake is more than the balance
  | 'guardrail_confirmation_required' // 409: rating gap of 300 or more; resend with confirmGuardrail
  | 'match_not_pending' // 409
  | 'match_not_active' // 409
  | 'play_window_closed' // 409: the 24 h to play are over
  | 'not_playing' // 409: the caller's round has not started, is finished, or was forfeited
  | 'round_not_started' // 409: the 3 s countdown is still running
  | 'round_over' // 409: the round's time is up
  | 'seq_conflict' // 409: seq is not the next expected action number
  | 'challenge_expired' // 410: the 24 h to respond are over
  | 'invalid_stake' // 422: outside the game's range, or not a multiple of 5
  | 'stake_over_limit' // 422: above the guardrail cap for these two players
  | 'invalid_action' // 422: the game refused the action

export type MatchStatus = 'pending' | 'declined' | 'cancelled' | 'expired' | 'active' | 'settled' | 'void';
export type PlayerStatus = 'waiting' | 'playing' | 'finished' | 'forfeited';

// POST /api/challenges
export type CreateChallengeRequest = { opponentId: string; gameId: string; stake: number; confirmGuardrail?: boolean };
export type CreateChallengeResponse = { matchId: string };
// POST /api/challenges/:id/respond
export type RespondChallengeRequest = { accept: boolean; confirmGuardrail?: boolean };
export type RespondChallengeResponse = { matchId: string; status: 'active' | 'declined' };
// POST /api/challenges/:id/cancel
export type CancelChallengeResponse = { matchId: string; status: 'cancelled' };

export type MatchSeat = {
  userId: string;
  status: PlayerStatus | null; // null while the challenge is pending
  score: number | null; // the opponent's is null until the caller may see it
  startedAt: string | null;
  finishedAt: string | null;
  ratingBefore: number | null;
  ratingAfter: number | null;
};
export type MatchResult = {
  scores: Record<string, number | null>;
  reason: 'score' | 'tiebreak' | 'forfeit' | 'draw';
  pot: number;
  fee: number;
  winnerReceives: number | null;
};
// GET /api/matches/:id
export type MatchView = {
  id: string;
  gameId: string;
  origin: 'challenge' | 'invite' | 'quickmatch';
  playMode: 'async' | 'live';
  status: MatchStatus;
  stake: number;
  rulesVersion: number;
  challengerId: string;
  opponentId: string;
  respondBy: string;
  playBy: string | null;
  winnerId: string | null;
  result: MatchResult | null;
  createdAt: string;
  settledAt: string | null;
  serverNow: string;
  me: MatchSeat & { deadlineAt: string | null };
  opponent: MatchSeat;
};
// POST /api/matches/:id/start (safe to repeat: it never restarts the clock)
export type StartMatchResponse = {
  gameId: string;
  publicConfig: unknown;
  publicState: unknown;
  nextSeq: number;
  score: number;
  serverNow: string;
  startedAt: string;
  deadlineAt: string;
  roundLimitMs: number;
  finished: boolean;
};
// POST /api/matches/:id/action
export type MatchActionRequest = { seq: number; action: unknown };
export type MatchActionResponse = {
  outcome: unknown;
  publicState: unknown;
  score: number;
  finished: boolean;
  matchStatus: MatchStatus;
};
// POST /api/matches/:id/forfeit
export type ForfeitResponse = { matchStatus: MatchStatus };
// POST /api/internal/sweep (pg_cron only)
export type SweepResponse = { expired: number; settled: number; voided: number; failed: number };
```

`PushNotification['data']['url']` in `_shared/push.ts` becomes `'/friends' | `/challenge/${string}` | `/match/${string}` | `/match/${string}/results``.

### App modules (PR 6, PR 7)

```ts
// apps/mobile/src/lib/match-view.ts (pure, Vitest)
export type HomeSections = {
  incoming: MatchView[]; // pending, I am the opponent
  yourTurn: MatchView[]; // active, my status is waiting or playing
  waiting: MatchView[]; // active and I am done; or pending and I am the challenger
  recent: MatchView[]; // settled, void, declined, cancelled, expired (newest 10)
};
export function toMatchView(row: unknown): MatchView | null; // snake_case view → contract type
export function homeSections(views: MatchView[]): HomeSections;
export type Outcome = { kind: 'won' | 'lost' | 'draw' | 'void'; myScore: number | null; theirScore: number | null; coinChange: number; ratingChange: number | null };
export function outcomeFor(view: MatchView): Outcome | null;

// apps/mobile/src/lib/server-clock.ts (pure)
export function clockOffsetMs(serverNowIso: string, localNowMs: number): number;
export function serverNowMs(offsetMs: number, localNowMs: number): number;

// apps/mobile/src/lib/action-queue.ts (pure)
export type ActionQueue = { push(action: unknown): void; idle(): Promise<void>; stop(): void };
export function createActionQueue(opts: {
  firstSeq: number;
  send(seq: number, action: unknown): Promise<MatchActionResponse>;
  onResult(res: MatchActionResponse): void;
  onStop(reason: 'round_over' | 'finished' | 'error'): void;
}): ActionQueue;

// apps/mobile/src/games/registry.ts
export type GameRendererProps = {
  publicConfig: unknown;
  publicState: unknown;
  score: number;
  /** Server ms: when the round starts (after the countdown) and when it ends. */
  startsAtMs: number;
  endsAtMs: number;
  /** Server time now, from the measured offset. */
  nowMs(): number;
  act(action: unknown): void;
};
export type ClientGame = { name: string; devOnly: boolean; Renderer: ComponentType<GameRendererProps> };
export const CLIENT_GAMES: Partial<Record<GameId, ClientGame>>;

// apps/mobile/src/hooks/use-matches.ts
export const MATCHES_KEY = ['matches'] as const;
export const matchKey = (id: string) => ['matches', id] as const;
export function useMatches(): UseQueryResult<MatchView[]>; // get_my_match_views
export function useMatch(id: string): UseQueryResult<MatchView>; // GET /api/matches/:id
export function useMatchesSync(): void; // Realtime on `matches`, mounted in (tabs)/_layout.tsx
```

---

## PR 1 · `game-core` foundations + `dev_tap` (tasks 3.1, 3.2)

**Files:**
- Create: `packages/game-core/src/types.ts`, `rng.ts`, `economy.ts`, `elo.ts`, `guardrail.ts`, `settlement.ts`, `games/registry.ts`, `games/dev-tap/index.ts`
- Create: `packages/game-core/test/rng.test.ts`, `economy.test.ts`, `elo.test.ts`, `guardrail.test.ts`, `settlement.test.ts`, `dev-tap.test.ts`
- Modify: `packages/game-core/src/config.ts` (the rest of Appendix A), `test/config.test.ts`, `src/index.ts`
- Modify: `apps/mobile/src/lib/rules-content.ts` (use `settleAmounts`; keep `feeExample`'s output shape so its test passes unchanged)
- Modify: `supabase/functions/api/app.ts` (`MAX_BODY_BYTES` → `LIMITS.MAX_ACTION_BYTES`)
- Create: `docs/decisions/0004-match-engine-rules.md` (D18)
- Modify: `ROADMAP.md`, `CLAUDE.md` (only the lines ADR 0004 changes, Step 10)

**Interfaces:** Produces everything under "`packages/game-core`" in "Shared interfaces". Consumes nothing.

### Steps

- [ ] **Step 1: Branch.** `git fetch origin && git checkout -b feat/game-core-foundations origin/main`.

- [ ] **Step 2: `config.ts`.** Extend `test/config.test.ts` first with one `toEqual` per new constant, copied from ROADMAP Appendix A: `TIMERS`, `ELO`, `GUARDRAIL`, `QUICKMATCH`, `LIMITS`, `TRIVIA_CSP`, `BOARD_SEARCH`, `BOT_ESTIMATE`, `INTEGRITY`. Run `pnpm --filter @versus/game-core test`: fails. Add the constants to `config.ts` exactly as Appendix A has them (`as const`). The three functions at the end of Appendix A go in `economy.ts` (Step 4), not here. Export all from `src/index.ts`. Run: passes.

- [ ] **Step 3: `types.ts`.** The §9.0 block verbatim, plus `AnyGameModule`, `GameEntry`, `GameRegistry` from "Shared interfaces". The interface uses method syntax on purpose: it lets a concrete module be stored as `AnyGameModule` without a cast, so every module must check the shape of the `action` it is given (it arrives as untrusted JSON).

- [ ] **Step 4: `rng.ts`, test first.** `test/rng.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/index.ts';

const take = (seed: string, n: number) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe('createRng', () => {
  it('gives the same sequence for the same seed', () => {
    expect(take('match-1', 50)).toEqual(take('match-1', 50));
  });
  it('gives a different sequence for a different seed', () => {
    expect(take('match-1', 5)).not.toEqual(take('match-2', 5));
  });
  it('stays in [0, 1)', () => {
    for (const x of take('range', 10_000)) expect(x >= 0 && x < 1).toBe(true);
  });
  it('is roughly uniform', () => {
    const mean = take('mean', 20_000).reduce((a, b) => a + b, 0) / 20_000;
    expect(Math.abs(mean - 0.5)).toBeLessThan(0.01);
  });
  it('int() covers both ends and nothing else', () => {
    const rng = createRng('int');
    const seen = new Set(Array.from({ length: 2_000 }, () => rng.int(3, 6)));
    expect([...seen].sort()).toEqual([3, 4, 5, 6]);
  });
  it('shuffle() keeps every item, does not change its input, and is seeded', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const once = createRng('s').shuffle(items);
    expect([...once].sort()).toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(createRng('s').shuffle(items)).toEqual(once);
  });
  it('pins the algorithm: the first value for a fixed seed never changes', () => {
    expect(createRng('versus').next()).toMatchInlineSnapshot();
  });
});
```

Implement `cyrb128` (string → four 32-bit integers) feeding `sfc32`, as ROADMAP §9.0 names them:

```ts
function cyrb128(text: string): [number, number, number, number] {
  let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export function createRng(seed: string): Rng {
  let [a, b, c, d] = cyrb128(seed);
  const next = () => {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next(); // warm-up
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    shuffle(items) {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
```

Run with `-u` once to write the inline snapshot, read the value, and commit it: from then on a change to the algorithm fails the test (stored seeds must keep producing the same rounds). Prettier will reflow the code above.

- [ ] **Step 5: `economy.ts`, test first.** `test/economy.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { breakEvenWinProbability, expectedValue, isValidStake, settleAmounts } from '../src/index.ts';

describe('settleAmounts (ROADMAP §8 table)', () => {
  it.each([
    [10, 20, 2, 18],
    [50, 100, 10, 90],
    [500, 1000, 100, 900],
    [15, 30, 3, 27],
  ])('stake %i', (stake, pot, fee, winnerReceives) => {
    expect(settleAmounts(stake)).toEqual({ pot, fee, winnerReceives });
  });
  it('never creates or destroys a coin', () => {
    for (let stake = 10; stake <= 500; stake += 5) {
      const { pot, fee, winnerReceives } = settleAmounts(stake);
      expect(fee + winnerReceives).toBe(pot);
    }
  });
});

describe('expectedValue (ROADMAP §8, §10.4-A)', () => {
  it('an even match loses 5 coins per 50 staked', () => expect(expectedValue(50, 0.5)).toBe(-5));
  it('is zero at break-even', () => expect(expectedValue(50, 1 / 1.8)).toBeCloseTo(0, 9));
  it('heavy underdog', () => expect(expectedValue(50, 0.15)).toBeCloseTo(-36.5, 9));
  it('clear favorite', () => expect(expectedValue(50, 0.65)).toBeCloseTo(8.5, 9));
  it('equals stake × (1.8p − 1) for multiples of 5', () => {
    for (const stake of [10, 55, 500]) {
      for (const p of [0, 0.3, 0.5, 0.9, 1]) {
        expect(expectedValue(stake, p)).toBeCloseTo(stake * (1.8 * p - 1), 9);
      }
    }
  });
  it('rises with p', () => {
    let last = -Infinity;
    for (let p = 0; p <= 1; p += 0.05) {
      const ev = expectedValue(100, p);
      expect(ev).toBeGreaterThan(last);
      last = ev;
    }
  });
});

describe('breakEvenWinProbability', () => {
  it('is 1 / 1.8', () => expect(breakEvenWinProbability(50)).toBeCloseTo(0.5556, 4));
  it('is an Elo edge of about 38.8 points', () => {
    const p = breakEvenWinProbability(50);
    expect(400 * Math.log10(p / (1 - p))).toBeCloseTo(38.8, 1);
  });
});

describe('isValidStake', () => {
  it.each([
    [10, true], [500, true], [55, true],
    [5, false], [505, false], [12, false], [10.5, false], [-10, false], [Number.NaN, false],
  ])('%s → %s', (stake, ok) => expect(isValidStake(stake as number, 10, 500)).toBe(ok));
});
```

Implement: the three functions from the end of Appendix A, unchanged, plus `isValidStake = Number.isInteger(stake) && stake >= minStake && stake <= maxStake && stake % ECONOMY.STAKE_STEP === 0`. In `apps/mobile/src/lib/rules-content.ts`, make `feeExample` call `settleAmounts` and keep its return shape; `pnpm --filter @versus/mobile test` must pass with no test change.

- [ ] **Step 6: `elo.ts`, test first.** `test/elo.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { expectedScore, kFactor, rateMatch } from '../src/index.ts';

const fresh = { rating: 1200, ratedGames: 0 };

describe('expectedScore', () => {
  it('is 0.5 for equal ratings', () => expect(expectedScore(1200, 1200)).toBe(0.5));
  it('gives the underdog about 15% at a 300 gap', () =>
    expect(expectedScore(1200, 1500)).toBeCloseTo(0.151, 3));
  it('gives the underdog about 5% at a 500 gap', () =>
    expect(expectedScore(1200, 1700)).toBeCloseTo(0.053, 3));
  it('gives about 76% at a 200 gap (the Darts Bot calibration target)', () =>
    expect(expectedScore(1400, 1200)).toBeCloseTo(0.76, 2));
  it('sums to 1 for the two players', () =>
    expect(expectedScore(1310, 1275) + expectedScore(1275, 1310)).toBeCloseTo(1, 12));
});

describe('kFactor', () => {
  it('is 40 for the first 15 rated games, then 20', () => {
    expect([0, 14, 15, 99].map(kFactor)).toEqual([40, 40, 20, 20]);
  });
});

describe('rateMatch', () => {
  it('1200 vs 1200, a wins, K = 40 → 1220 / 1180', () => {
    expect(rateMatch(fresh, fresh, 'a')).toEqual({
      a: { before: 1200, after: 1220 },
      b: { before: 1200, after: 1180 },
    });
  });
  it('a draw between equals changes nothing', () => {
    expect(rateMatch(fresh, fresh, 'draw')).toEqual({
      a: { before: 1200, after: 1200 },
      b: { before: 1200, after: 1200 },
    });
  });
  it('a draw moves the lower-rated player up', () => {
    const r = rateMatch({ rating: 1000, ratedGames: 20 }, { rating: 1400, ratedGames: 20 }, 'draw');
    expect(r.a.after).toBeGreaterThan(1000);
    expect(r.b.after).toBeLessThan(1400);
  });
  it('each player uses their own K', () => {
    const r = rateMatch({ rating: 1200, ratedGames: 15 }, fresh, 'a');
    expect(r).toEqual({ a: { before: 1200, after: 1210 }, b: { before: 1200, after: 1180 } });
  });
  it('an upset moves more than an expected win', () => {
    const low = { rating: 1000, ratedGames: 30 };
    const high = { rating: 1400, ratedGames: 30 };
    const upset = rateMatch(low, high, 'a').a.after - 1000;
    const expected = rateMatch(high, low, 'a').a.after - 1400;
    expect(upset).toBeGreaterThan(expected);
  });
});
```

Implement per §10.2-A: `expectedScore = 1 / (1 + 10 ** ((opponentRating - rating) / 400))`; `kFactor = ratedGames < ELO.NEW_PLAYER_GAMES ? ELO.K_NEW : ELO.K_ESTABLISHED`; `rateMatch` computes `after = Math.round(rating + k × (s − expected))` for each side with `s` = 1 / 0.5 / 0.

- [ ] **Step 7: `guardrail.ts`, test first.** `test/guardrail.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { gapLabel, stakeGuardrail } from '../src/index.ts';

const seasoned = (rating: number) => ({ rating, ratedGames: 30 });
const range = { minStake: 10, maxStake: 500 };
const at = (gap: number) => stakeGuardrail({ a: seasoned(1200), b: seasoned(1200 + gap), ...range });

describe('gapLabel', () => {
  it.each([
    [0, 'even'], [99, 'even'], [100, 'tough'], [299, 'tough'], [300, 'long_shot'], [900, 'long_shot'],
  ] as const)('%i → %s', (gap, label) => expect(gapLabel(gap)).toBe(label));
});

describe('stakeGuardrail', () => {
  it('299: no warning, full range', () =>
    expect(at(299)).toMatchObject({ gap: 299, needsConfirmation: false, maxStake: 500 }));
  it('300: warning, full range', () =>
    expect(at(300)).toMatchObject({ gap: 300, needsConfirmation: true, maxStake: 500 }));
  it('499: warning, full range', () =>
    expect(at(499)).toMatchObject({ needsConfirmation: true, maxStake: 500 }));
  it('500: warning, stake capped at the minimum', () =>
    expect(at(500)).toMatchObject({ needsConfirmation: true, maxStake: 10 }));
  it('does not depend on which player is stronger', () => {
    const flipped = stakeGuardrail({ a: seasoned(1700), b: seasoned(1200), ...range });
    expect(flipped).toEqual(at(500));
  });
  it('reports the underdog win probability', () =>
    expect(at(300).underdogWinProbability).toBeCloseTo(0.151, 3));
  it('caps at 100 when either player has fewer than 5 rated games', () => {
    const newcomer = { rating: 1200, ratedGames: 4 };
    expect(stakeGuardrail({ a: newcomer, b: seasoned(1200), ...range })).toMatchObject({
      newcomer: true,
      maxStake: 100,
    });
    expect(stakeGuardrail({ a: seasoned(1200), b: newcomer, ...range }).maxStake).toBe(100);
    expect(
      stakeGuardrail({ a: { rating: 1200, ratedGames: 5 }, b: seasoned(1200), ...range }).maxStake,
    ).toBe(500);
  });
  it('the 500-gap cap wins over the newcomer cap', () =>
    expect(
      stakeGuardrail({ a: { rating: 1200, ratedGames: 0 }, b: seasoned(1700), ...range }).maxStake,
    ).toBe(10));
  it('never raises a game maximum that is already lower', () =>
    expect(
      stakeGuardrail({ a: { rating: 1200, ratedGames: 0 }, b: seasoned(1200), minStake: 10, maxStake: 50 })
        .maxStake,
    ).toBe(50));
});
```

Implement from `GUARDRAIL`: `gap = |a.rating − b.rating|`; `label` from `EVEN_GAP` and `WARN_GAP`; `needsConfirmation = gap >= WARN_GAP`; `newcomer = min(a.ratedGames, b.ratedGames) < NEWCOMER_GAMES`; `maxStake = gap >= BLOCK_GAP ? minStake : newcomer ? min(maxStake, NEWCOMER_MAX_STAKE) : maxStake`; `underdogWinProbability = expectedScore(min rating, max rating)`. The module returns facts only. It has no "suggested stake" (§3.16).

- [ ] **Step 8: `settlement.ts`, test first.** `test/settlement.test.ts` covers every row of the §8 settlement table with a stub game `{ score: (s: { pts: number; tb: number }) => s.pts, tiebreak: (a, b) => a.tb - b.tb }`:

```ts
const fin = (pts: number, tb = 0) => ({ status: 'finished' as const, state: { pts, tb } });
const seat = (status: 'waiting' | 'playing' | 'forfeited') => ({ status, state: null });

it.each([
  ['higher score wins', fin(9), fin(7), { kind: 'win', winner: 'a', reason: 'score' }],
  ['higher score wins (b)', fin(3), fin(7), { kind: 'win', winner: 'b', reason: 'score' }],
  ['equal scores go to the tiebreak', fin(7, 1), fin(7, 2), { kind: 'win', winner: 'b', reason: 'tiebreak' }],
  ['equal scores and tiebreak are a draw', fin(7, 1), fin(7, 1), { kind: 'draw', reason: 'draw' }],
  ['finished beats forfeited', fin(0), seat('forfeited'), { kind: 'win', winner: 'a', reason: 'forfeit' }],
  ['a forfeit ends it even if the other has not played', seat('forfeited'), seat('waiting'), { kind: 'win', winner: 'b', reason: 'forfeit' }],
  ['a forfeit ends it while the other is playing', seat('playing'), seat('forfeited'), { kind: 'win', winner: 'a', reason: 'forfeit' }],
  ['both forfeited is void', seat('forfeited'), seat('forfeited'), { kind: 'void' }],
  ['one finished, one waiting: wait', fin(5), seat('waiting'), { kind: 'wait' }],
  ['one finished, one playing: wait', seat('playing'), fin(5), { kind: 'wait' }],
  ['nobody has played: wait', seat('waiting'), seat('waiting'), { kind: 'wait' }],
])('%s', (_name, a, b, expected) => {
  expect(decideSettlement(stub, a, b)).toEqual(expected);
});
```

Implement in that order: both forfeited → void; exactly one forfeited → the other wins by `forfeit`; both finished → compare `score`, then `tiebreak` (only when scores are equal), then draw; anything else → wait. A finished seat with a null state is a programming error: throw.

- [ ] **Step 9: `dev_tap`, test first (task 3.2).** `test/dev-tap.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { devTap, GAMES, getGame } from '../src/index.ts';

const config = devTap.createConfig('any-seed', null);
const tap = { type: 'tap' } as const;
const play = (times: number[]) =>
  times.reduce((state, elapsedMs) => devTap.apply(config, state, tap, { elapsedMs }).state,
    devTap.initialState(config));

describe('dev_tap', () => {
  it('is a 5 s round inside the global limit', () => {
    expect(devTap.roundLimitMs).toBe(5_000);
    expect(config).toEqual({ windowMs: 5_000, minIntervalMs: 40 });
  });
  it('is the same for every seed', () =>
    expect(devTap.createConfig('other', null)).toEqual(config));
  it('counts taps', () => expect(devTap.score(play([0, 100, 200]))).toBe(3));
  it('ignores a tap less than 40 ms after the last counted one', () => {
    expect(devTap.score(play([100, 139]))).toBe(1);
    expect(devTap.score(play([100, 140]))).toBe(2);
  });
  it('measures the interval from the last counted tap, not the last tap', () =>
    expect(devTap.score(play([100, 130, 141]))).toBe(2));
  it('reports whether each tap counted', () => {
    const first = devTap.apply(config, devTap.initialState(config), tap, { elapsedMs: 10 });
    expect(first.outcome).toEqual({ counted: true, taps: 1 });
    expect(devTap.apply(config, first.state, tap, { elapsedMs: 20 }).outcome).toEqual({
      counted: false,
      taps: 1,
    });
  });
  it('accepts taps only inside the window', () => {
    const state = devTap.initialState(config);
    expect(devTap.validate(config, state, tap, { elapsedMs: 0 }).ok).toBe(true);
    expect(devTap.validate(config, state, tap, { elapsedMs: 4_999 }).ok).toBe(true);
    expect(devTap.validate(config, state, tap, { elapsedMs: 5_000 }).ok).toBe(false);
    expect(devTap.validate(config, state, tap, { elapsedMs: -1 }).ok).toBe(false);
  });
  it('refuses anything that is not a tap', () => {
    const state = devTap.initialState(config);
    for (const bad of [null, 7, 'tap', {}, { type: 'score', value: 99 }, { type: 'tap', taps: 99 }]) {
      expect(devTap.validate(config, state, bad as never, { elapsedMs: 1 }).ok).toBe(false);
    }
  });
  it('is finished at 5 s, not before', () => {
    const state = devTap.initialState(config);
    expect(devTap.isFinished(config, state, { elapsedMs: 4_999 })).toBe(false);
    expect(devTap.isFinished(config, state, { elapsedMs: 5_000 })).toBe(true);
  });
  it('has no tiebreak', () => expect(devTap.tiebreak(play([1]), play([2]))).toBe(0));
  it('does not change the state it is given', () => {
    const before = devTap.initialState(config);
    devTap.apply(config, before, tap, { elapsedMs: 5 });
    expect(before).toEqual({ taps: 0, lastTapMs: null });
  });
  it('shows nothing hidden: public config and state equal the real ones', () => {
    expect(devTap.publicConfig(config)).toEqual(config);
    expect(devTap.publicState(config, play([1]))).toEqual(play([1]));
  });
});

describe('registry', () => {
  it('finds dev_tap and nothing else yet', () => {
    expect(getGame(GAMES, 'dev_tap')?.module.id).toBe('dev_tap');
    expect(getGame(GAMES, 'darts')).toBeNull();
    expect(getGame(GAMES, '__proto__')).toBeNull();
  });
});
```

Implement `games/dev-tap/index.ts` from the `demo/mvp` version (`git show origin/demo/mvp:packages/game-core/src/games/dev-tap/index.ts`), with one change: `isDevTapAction` accepts only an object whose single key is `type: 'tap'` (the test above passes `{ type: 'tap', taps: 99 }` and expects a refusal). `games/registry.ts`: `GAMES = { dev_tap: { module: devTap, rated: true } }`; `getGame` uses `Object.hasOwn` so `'__proto__'` returns null.

- [ ] **Step 10: ADR 0004.** `docs/decisions/0004-match-engine-rules.md`, following `0000-template.md`: context (the gaps in §8 and §10 that Phase 3 has to fill), the decisions D1 (renumbering), D5, D6, D7, D11 with their reasons from this plan, the alternatives (no lead-in; wait for the other player after a forfeit; `dev_tap` unrated with the rating path tested through an injected registry; service key for the sweep), and the consequences. Status: accepted when this PR is merged. In the same commit, make the ROADMAP edits the ADR decides, and nothing else: §6 and §7 migration file names (`0004_match_functions`, `0005_sweep`, `0006_content`, `0007_quickmatch`); §8 timers, a new row "Round countdown · 3 s after `/start`"; §8 settlement table, "One forfeited, other not → the other player wins"; §10.2-A "Unrated: practice"; §5 sweep row "`pg_cron` (sweep secret)"; Phase 5 and 7 task text that names migration 0004 or 0005. Mirror them in `CLAUDE.md` (key numbers, "Where things live").

- [ ] **Step 11: Exports and bridge.** `src/index.ts` exports every module above. `supabase/functions/_shared/game-core.ts` already re-exports the index. In `supabase/functions/api/app.ts` replace the literal with `LIMITS.MAX_ACTION_BYTES` and remove the comment about task 3.1. Run `pnpm lint && pnpm typecheck && pnpm test`, then in `supabase/functions/api`: `deno task lint && deno task check && deno task test`, and `curl …/api/health` through `pnpm dev:api` (ADR 0001: prove the Deno side still imports the package).
- [ ] **Step 12: Closing routine.** Tick 3.1 and 3.2. PR title `feat: Phase 3 PR 1, game-core contract, rng, economy, elo, guardrail, settlement and dev_tap`.

---

## PR 2 · Migration 0003: match tables, RLS, read functions (task 3.3)

**Files:**
- Create: `supabase/tests/database/030_match_schema.test.sql`, `031_match_rls.test.sql`, `032_match_view.test.sql`
- Create: `supabase/migrations/0003_matches_ratings.sql`
- Modify: `supabase/tests/database/010_social_schema.test.sql` (test 21 allowlist), `012_friendships_invites_rls.test.sql` (games fixture)

**Interfaces:** Produces the six tables of §7 and `match_view_for`, `get_match_view`, `get_my_match_views`. Consumes `profiles`, `games`, `accounts`, `ledger_txns`.

### Steps

- [ ] **Step 1: Branch.** `git fetch origin && git checkout -b feat/db-matches origin/main`. `pnpm exec supabase db start`.

- [ ] **Step 2: Write `030_match_schema.test.sql`** (`plan(30)`), in the style of `020_wallet_schema.test.sql`:
  1–6. `has_table` for `matches`, `match_secrets`, `match_players`, `match_actions`, `ratings`, `integrity_flags`.
  7. RLS is enabled on every table in `public` (the same `is_empty` query as 010 test 6).
  8–13. `table_privs_are(…, 'anon', array[]::text[])` for the six tables.
  14–16. `authenticated` has exactly `SELECT` on `matches`, `match_actions`, `ratings`.
  17–19. `authenticated` has nothing on `match_secrets`, `match_players`, `integrity_flags`.
  20–25. `service_role` has exactly `SELECT` on each of the six.
  26–27. `fk_ok('public', 'accounts', 'match_id', 'public', 'matches', 'id')` and the same for `ledger_txns`.
  28. `results_eq($$select id, enabled, dev_only, supports_live from public.games order by id$$, $$values ('darts', false, false, false), ('dev_tap', true, true, false), ('pool', false, false, false), ('trivia', false, false, true), ('word_race', false, false, false)$$)`.
  29. `matches` is in the `supabase_realtime` publication (`pg_publication_tables`).
  30. `throws_ok` on `update public.match_actions set seq = seq` after inserting one fixture action as the test runner: message `match_actions_append_only`.

- [ ] **Step 3: Write `031_match_rls.test.sql`** (`plan(14)`). Fixtures as the test runner: three `auth.users` and profiles (alice, bob, carol); one `active` match alice vs bob with `match_secrets`, two `match_players` rows, one `match_actions` row each for alice and bob, a `ratings` row for alice, an `integrity_flags` row. Then, with `set local role authenticated` and `set local request.jwt.claims` (the pattern in `023_wallet_rls.test.sql`):
  1–2. alice and bob each read exactly one row from `matches`.
  3. carol reads zero rows from `matches` (**accept: non-participants can't read a match**).
  4–6. `throws_ok(…, '42501')` for alice selecting from `match_secrets` (**accept: unreadable by clients**), `match_players`, `integrity_flags`.
  7. alice reads only her own `match_actions` row.
  8. carol reads zero `match_actions` rows.
  9. carol can read alice's `ratings` row (ratings are public to signed-in users).
  10–13. `throws_ok(…, '42501')` for alice: `update matches set winner_id`, `insert into match_actions`, `update ratings set rating = 3000`, `insert into matches`.
  14. as `anon`: selecting from `matches` throws `42501`.

- [ ] **Step 4: Write `032_match_view.test.sql`** (`plan(16)`). Same three users; match `M` alice (challenger) vs bob, `active`, async, both `playing`, alice's score 7 and bob's 4. Tests 1–9 call `match_view_for` as the test runner; 10–16 switch roles.
  1. `match_view_for(M, alice) -> 'me' ->> 'score'` is `7`.
  2. `… -> 'opponent' -> 'score'` is JSON null while alice is `playing` (**accept: redacted until the caller finishes**).
  3. the view has no `state`, `seed` or `config` key at any level (`view::text !~ '"(state|seed|config)"'`).
  4. after `update match_players set status = 'finished'` for alice: `opponent.score` is `4`.
  5. bob (still `playing`) does not see alice's score.
  6. a forfeited caller sees the opponent's score.
  7. with `play_mode = 'live'` and both `playing`: scores are visible.
  8. with `status = 'settled'`: both see both scores.
  9. `match_view_for(M, carol)` throws `match_not_found`; so does a random uuid.
  10. as alice (`authenticated`): `get_match_view(M) ->> 'id'` is `M`.
  11. as carol: `get_match_view(M)` throws `match_not_found`.
  12. as alice: `get_my_match_views()` has length 1; as carol: `'[]'`.
  13. as alice: `select match_view_for(M, bob)` throws `42501` (clients cannot pick the viewer).
  14. as `anon`: `get_match_view(M)` throws `42501`.
  15. a pending match (no `match_players` rows) gives `me.status` JSON null and does not throw.
  16. `get_my_match_views(1000)` returns at most 100 views (insert 101 pending matches for alice first with `generate_series`).

  Run `pnpm exec supabase test db`: the three new files fail (no tables).

- [ ] **Step 5: Fix the two Phase 1 tests.** In `012_friendships_invites_rls.test.sql`: delete the `insert into public.games … 'dev_tap'` fixture line and change test 9 to `select results_eq($$select id from public.games where id = 'dev_tap'$$, $$values ('dev_tap'::text)$$, 'signed-in users can read games')`. In `010_social_schema.test.sql` test 21: add `and p.proname not in ('get_match_view', 'get_my_match_views')` and reword the description to `clients can execute only the two match read functions in public`.

- [ ] **Step 6: Write `supabase/migrations/0003_matches_ratings.sql`.**

```sql
-- 0003 · Phase 3: matches, secrets, players, actions, ratings, integrity flags (ROADMAP §7, task 3.3).
-- Clients read their own matches and actions and everyone's ratings. They write nothing here.
-- service_role has SELECT only: every write goes through the SECURITY DEFINER functions in 0004.
-- Rule violations are SQLSTATE P0001 with a code as the message, as in 0001 and 0002.

-- ------------------------------------------------------------------ tables

create table public.matches (
  id             uuid primary key default gen_random_uuid(),
  game_id        text not null references public.games(id),
  origin         text not null check (origin in ('challenge', 'invite', 'quickmatch')),
  play_mode      text not null default 'async' check (play_mode in ('async', 'live')),
  status         text not null check (status in
                   ('pending', 'declined', 'cancelled', 'expired', 'active', 'settled', 'void')),
  challenger_id  uuid not null references public.profiles(id),
  opponent_id    uuid not null references public.profiles(id),
  stake          int  not null check (stake > 0 and stake % 5 = 0),
  rules_version  int  not null,
  respond_by     timestamptz not null,
  play_by        timestamptz,               -- set on accept
  live_start_at  timestamptz,               -- live mode only (Phase 5)
  winner_id      uuid references public.profiles(id),  -- null while unsettled; null + settled = draw
  result         jsonb,                     -- scores, reason, pot and fee, written at settle
  created_at     timestamptz not null default now(),
  responded_at   timestamptz,
  settled_at     timestamptz,
  check (challenger_id <> opponent_id),
  check (winner_id is null or winner_id in (challenger_id, opponent_id)),
  check (winner_id is null or status = 'settled')
);
create index matches_challenger_idx on public.matches (challenger_id, created_at desc);
create index matches_opponent_idx   on public.matches (opponent_id, created_at desc);
create index matches_pending_idx    on public.matches (respond_by) where status = 'pending';
create index matches_active_idx     on public.matches (play_by) where status = 'active';

create table public.match_secrets (          -- no client access at all
  match_id  uuid primary key references public.matches(id) on delete cascade,
  seed      text not null,
  config    jsonb not null                   -- full round config incl. answers / word lists
);

create table public.match_players (
  match_id      uuid not null references public.matches(id) on delete cascade,
  user_id       uuid not null references public.profiles(id),
  status        text not null default 'waiting'
                  check (status in ('waiting', 'playing', 'finished', 'forfeited')),
  started_at    timestamptz,                 -- /start + the countdown
  deadline_at   timestamptz,                 -- started_at + round limit + grace
  finished_at   timestamptz,
  next_seq      int  not null default 0 check (next_seq >= 0),
  state         jsonb,                       -- server copy of this player's game state
  score         int,
  rating_before int,
  rating_after  int,
  primary key (match_id, user_id)
);
create index match_players_user_idx    on public.match_players (user_id);
create index match_players_playing_idx on public.match_players (deadline_at) where status = 'playing';

create table public.match_actions (          -- append-only input log
  match_id    uuid not null,
  user_id     uuid not null,
  seq         int  not null check (seq >= 0),
  action      jsonb not null,
  outcome     jsonb not null,
  elapsed_ms  int  not null,                 -- server-measured since started_at
  received_at timestamptz not null default now(),
  primary key (match_id, user_id, seq),
  foreign key (match_id, user_id) references public.match_players(match_id, user_id)
);

create table public.ratings (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  game_id     text not null references public.games(id),
  rating      int  not null default 1200,    -- ELO.INITIAL
  rated_games int  not null default 0 check (rated_games >= 0),
  updated_at  timestamptz not null default now(),
  primary key (user_id, game_id)
);

create table public.integrity_flags (
  id         bigint generated always as identity primary key,
  match_id   uuid not null references public.matches(id),
  user_id    uuid not null references public.profiles(id),
  rule       text not null,
  details    jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.accounts    add foreign key (match_id) references public.matches(id);
alter table public.ledger_txns add foreign key (match_id) references public.matches(id);

-- The input log is evidence: it can be added to, never changed.
create function public.match_actions_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'P0001', message = 'match_actions_append_only';
end;
$$;
create trigger match_actions_append_only before update or delete on public.match_actions
  for each row execute function public.match_actions_append_only();
create trigger match_actions_no_truncate before truncate on public.match_actions
  for each statement execute function public.match_actions_append_only();

-- ------------------------------------------------------------------ games

-- In the migration, not seed.sql, so hosted projects get the rows too. Later phases enable games
-- with an UPDATE in their own migration.
insert into public.games (id, name, enabled, dev_only, supports_live) values
  ('dev_tap',   'Tap Race',  true,  true,  false),
  ('darts',     'Darts',     false, false, false),
  ('trivia',    'Trivia',    false, false, true),
  ('word_race', 'Word Race', false, false, false),
  ('pool',      'Pool',      false, false, false);

-- ------------------------------------------------------------------ row-level security

alter table public.matches         enable row level security;
alter table public.match_secrets   enable row level security;   -- no policy: no client access
alter table public.match_players   enable row level security;   -- no policy: use get_match_view()
alter table public.match_actions   enable row level security;
alter table public.ratings         enable row level security;
alter table public.integrity_flags enable row level security;   -- no policy: no client access

create policy matches_read_own on public.matches
  for select to authenticated using ((select auth.uid()) in (challenger_id, opponent_id));
create policy match_actions_read_own on public.match_actions
  for select to authenticated using (user_id = (select auth.uid()));
create policy ratings_read on public.ratings
  for select to authenticated using (true);

revoke all on table public.matches, public.match_secrets, public.match_players,
  public.match_actions, public.ratings, public.integrity_flags
  from public, anon, authenticated, service_role;
grant select on table public.matches, public.match_actions, public.ratings to authenticated;
grant select on table public.matches, public.match_secrets, public.match_players,
  public.match_actions, public.ratings, public.integrity_flags to service_role;

-- The app follows its matches over Realtime (task 3.7). Postgres Changes checks the SELECT
-- policy for every event, so only the two players receive a match's changes. A match row never
-- holds a score before it is settled.
alter publication supabase_realtime add table public.matches;

-- ------------------------------------------------------------------ read functions

-- The match as one participant may see it. The opponent's score is hidden in async mode until
-- the viewer has finished or forfeited, or the match is over (ROADMAP §3.11). Game state, the
-- seed and the config are never part of the view.
create function public.match_view_for(p_match_id uuid, p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m      public.matches;
  v_me     public.match_players;
  v_them   public.match_players;
  v_other  uuid;
  v_reveal boolean;
begin
  select * into v_m from public.matches where id = p_match_id;
  if not found or p_user_id is null or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  v_other := case when p_user_id = v_m.challenger_id then v_m.opponent_id else v_m.challenger_id end;
  select * into v_me   from public.match_players where match_id = p_match_id and user_id = p_user_id;
  select * into v_them from public.match_players where match_id = p_match_id and user_id = v_other;
  v_reveal := v_m.status in ('settled', 'void')
           or v_m.play_mode = 'live'
           or coalesce(v_me.status in ('finished', 'forfeited'), false);

  return jsonb_build_object(
    'id', v_m.id, 'game_id', v_m.game_id, 'origin', v_m.origin, 'play_mode', v_m.play_mode,
    'status', v_m.status, 'stake', v_m.stake, 'rules_version', v_m.rules_version,
    'challenger_id', v_m.challenger_id, 'opponent_id', v_m.opponent_id,
    'respond_by', v_m.respond_by, 'play_by', v_m.play_by, 'live_start_at', v_m.live_start_at,
    'winner_id', v_m.winner_id, 'result', v_m.result,
    'created_at', v_m.created_at, 'responded_at', v_m.responded_at, 'settled_at', v_m.settled_at,
    'server_now', clock_timestamp(),
    'me', jsonb_build_object(
      'user_id', p_user_id, 'status', v_me.status, 'score', v_me.score,
      'started_at', v_me.started_at, 'deadline_at', v_me.deadline_at,
      'finished_at', v_me.finished_at,
      'rating_before', v_me.rating_before, 'rating_after', v_me.rating_after),
    'opponent', jsonb_build_object(
      'user_id', v_other, 'status', v_them.status,
      'score', case when v_reveal then v_them.score end,
      'started_at', v_them.started_at, 'finished_at', v_them.finished_at,
      'rating_before', v_them.rating_before, 'rating_after', v_them.rating_after));
end;
$$;

-- For the app: the caller is always auth.uid(), so nobody can ask for another player's view.
create function public.get_match_view(p_match_id uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  select public.match_view_for(p_match_id, (select auth.uid()));
$$;

-- For Home: the caller's newest matches as views, newest first. At most 100.
create function public.get_my_match_views(p_limit int default 50)
returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(
    jsonb_agg(public.match_view_for(m.id, (select auth.uid())) order by m.created_at desc),
    '[]'::jsonb)
  from (
    select id, created_at from public.matches
    where (select auth.uid()) in (challenger_id, opponent_id)
    order by created_at desc
    limit least(greatest(coalesce(p_limit, 50), 1), 100)
  ) m;
$$;

revoke execute on function
  public.match_actions_append_only(),
  public.match_view_for(uuid, uuid),
  public.get_match_view(uuid),
  public.get_my_match_views(int)
  from public, anon, authenticated, service_role;
grant execute on function public.match_view_for(uuid, uuid) to service_role;
grant execute on function public.get_match_view(uuid), public.get_my_match_views(int) to authenticated;
```

- [ ] **Step 7: Run until green.** `pnpm exec supabase db reset && pnpm exec supabase test db`: all files pass, including 010 and 012. If `get_my_match_views` errors on `jsonb_agg(… order by m.created_at desc)` inside a `language sql` function body, keep the query and make the function `plpgsql` with `return (select …)`. Commit `feat: add match tables, RLS and the redacted match view`.
- [ ] **Step 8: Closing routine.** Tick 3.3. PR title `feat: Phase 3 PR 2, match schema, RLS and read functions (please review: RLS)`.

---

## PR 3 · Migration 0004: the functions that move stakes and record play (task 3.4)

**Files:**
- Create: `supabase/tests/database/040_challenge_flow.test.sql`, `041_settle_refund.test.sql`, `042_round_functions.test.sql`
- Create: `supabase/migrations/0004_match_functions.sql`
- Modify: `supabase/functions/api/integration/ledger-invariant.test.ts`

**Interfaces:** Consumes PR 2's tables and `post_txn` (0002). Produces every function from `lock_stake` to `settle_context` in "Shared interfaces".

### Steps

- [ ] **Step 1: Branch** from `feat/db-matches` (or `main` once PR 2 is merged). `pnpm exec supabase db start`.

- [ ] **Step 2: Write `041_settle_refund.test.sql` first** (the coin-moving functions, §0.3). Complete file:

```sql
-- Phase 3 money functions: lock, settle, refund (ROADMAP §8, task 3.4). Written before 0004.
begin;
select plan(46);

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
  ('22222222-2222-2222-2222-222222222222', 'bob@example.com');
select public.claim_profile('11111111-1111-1111-1111-111111111111', 'alice', null, 1);
select public.claim_profile('22222222-2222-2222-2222-222222222222', 'bob', null, 1);
insert into public.friendships (user_a, user_b, requested_by, status, accepted_at) values
  ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
   '11111111-1111-1111-1111-111111111111', 'accepted', now());

-- Helpers. alice = challenger, bob = opponent.
create function pg_temp.bal(p_username text) returns bigint language sql as $$
  select a.balance from public.accounts a join public.profiles p on p.id = a.user_id
  where p.username = p_username;
$$;
create function pg_temp.house() returns bigint language sql as $$
  select balance from public.accounts where kind = 'house';
$$;
create function pg_temp.escrow(p_match uuid) returns bigint language sql as $$
  select balance from public.accounts where match_id = p_match;
$$;
-- An active match with both stakes locked.
create function pg_temp.active_match(p_stake int) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := public.create_challenge('11111111-1111-1111-1111-111111111111',
        '22222222-2222-2222-2222-222222222222', 'dev_tap', p_stake);
  perform public.respond_challenge(v, '22222222-2222-2222-2222-222222222222', true, 'seed', '{}'::jsonb);
  return v;
end;
$$;
-- Sets both players' status and score directly (the test runner owns the tables).
create function pg_temp.seats(p_match uuid, p_a_status text, p_a_score int, p_b_status text, p_b_score int)
returns void language sql as $$
  update public.match_players set status = p_a_status, score = p_a_score
   where match_id = p_match and user_id = '11111111-1111-1111-1111-111111111111';
  update public.match_players set status = p_b_status, score = p_b_score
   where match_id = p_match and user_id = '22222222-2222-2222-2222-222222222222';
$$;

-- ---- lock: 1–6
create temp table t on commit drop as select pg_temp.active_match(50) as m;
select is(pg_temp.bal('alice'), 950::bigint, 'the challenger''s stake left their wallet');
select is(pg_temp.bal('bob'), 950::bigint, 'the opponent''s stake left their wallet');
select is(pg_temp.escrow((select m from t)), 100::bigint, 'escrow holds both stakes');
select is((select count(*) from public.ledger_txns where match_id = (select m from t) and kind = 'stake_lock'),
  2::bigint, 'one stake_lock transaction per player');
select lives_ok($$select public.lock_stake((select m from t), '11111111-1111-1111-1111-111111111111')$$,
  'locking the same stake again does not fail');
select is(pg_temp.bal('alice'), 950::bigint, '… and moves nothing');

-- ---- settle with a winner: 7–17
select throws_ok($$select public.settle_match((select m from t), '11111111-1111-1111-1111-111111111111', '{}', null)$$,
  null, null, 'cannot settle while both are still waiting');
select pg_temp.seats((select m from t), 'finished', 9, 'finished', 7);
select throws_ok($$select public.settle_match((select m from t), '22222222-2222-2222-2222-222222222222', '{}', null)$$,
  null, null, 'the lower score cannot be the winner');
select throws_ok($$select public.settle_match((select m from t), null, '{}', null)$$,
  null, null, 'different scores cannot be a draw');
select is(pg_temp.escrow((select m from t)), 100::bigint, 'a refused settle moves nothing');
select is(public.settle_match((select m from t), '11111111-1111-1111-1111-111111111111',
  '{"scores": {}, "reason": "score"}', null), true, 'settle returns true');
select is(pg_temp.bal('alice'), 1040::bigint, 'the winner nets +40 on a 50 stake');
select is(pg_temp.bal('bob'), 950::bigint, 'the loser nets −50');
select is(pg_temp.house(), 10::bigint, 'the house gets floor(100 × 10%) = 10');
select is(pg_temp.escrow((select m from t)), 0::bigint, 'escrow is empty');
select results_eq(
  $$select status, winner_id, (result ->> 'pot')::int, (result ->> 'fee')::int,
           (result ->> 'winner_receives')::int, result ->> 'reason', settled_at is not null
    from public.matches where id = (select m from t)$$,
  $$values ('settled'::text, '11111111-1111-1111-1111-111111111111'::uuid, 100, 10, 90, 'score'::text, true)$$,
  'the match row records the outcome');
select is(public.ledger_invariant(), 0::bigint, 'the ledger still sums to zero');

-- ---- double settle: 18–20
select is(public.settle_match((select m from t), '11111111-1111-1111-1111-111111111111', '{}', null),
  false, 'a second settle returns false');
select is(pg_temp.bal('alice'), 1040::bigint, '… and pays nothing');
select is((select count(*) from public.ledger_txns where match_id = (select m from t) and kind = 'settle'),
  1::bigint, 'one settle transaction exists');

-- ---- fee rounding at the smallest stake: 21–22
create temp table t10 on commit drop as select pg_temp.active_match(10) as m;
select pg_temp.seats((select m from t10), 'finished', 1, 'finished', 2);
select public.settle_match((select m from t10), '22222222-2222-2222-2222-222222222222', '{}', null);
select is(pg_temp.bal('bob'), 958::bigint, 'stake 10: the winner receives 18');
select is(pg_temp.house(), 12::bigint, 'stake 10: fee 2');

-- ---- draw: 23–27
create temp table td on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from td), 'finished', 5, 'finished', 5);
select is((select count(*) from public.match_players where match_id = (select m from td) and score = 5),
  2::bigint, 'fixture: both players finished on 5');
select is(public.settle_match((select m from td), null, '{"reason": "draw"}', null), true, 'a draw settles');
select results_eq($$select pg_temp.bal('alice'), pg_temp.bal('bob'), pg_temp.house()$$,
  $$values (1030::bigint, 958::bigint, 12::bigint)$$, 'a draw refunds both stakes in full, no fee');
select results_eq($$select status, winner_id, (result ->> 'fee')::int from public.matches where id = (select m from td)$$,
  $$values ('settled'::text, null::uuid, 0)$$, 'settled with no winner is a draw');
select is((select kind from public.ledger_txns where idempotency_key = 'settle:' || (select m from td)),
  'refund', 'a draw is booked as a refund');

-- ---- tiebreak winner with equal scores: 28
create temp table tt on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tt), 'finished', 5, 'finished', 5);
select is(public.settle_match((select m from tt), '22222222-2222-2222-2222-222222222222',
  '{"reason": "tiebreak"}', null), true, 'equal scores may settle with a tiebreak winner');

-- ---- forfeits: 29–34
create temp table tf on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tf), 'waiting', null, 'forfeited', null);
select throws_ok($$select public.settle_match((select m from tf), '22222222-2222-2222-2222-222222222222', '{}', null)$$,
  null, null, 'a player who forfeited cannot win');
select is(public.settle_match((select m from tf), '11111111-1111-1111-1111-111111111111',
  '{"reason": "forfeit"}', null), true, 'the other player wins a forfeit without having played');
create temp table tv on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tv), 'forfeited', null, 'forfeited', null);
select throws_ok($$select public.settle_match((select m from tv), null, '{}', null)$$,
  null, null, 'both forfeited is not a draw');
select is(public.refund_match((select m from tv), 'void'), true, 'both forfeited: void');
select results_eq($$select status, (select balance from public.accounts where match_id = (select m from tv))
                    from public.matches where id = (select m from tv)$$,
  $$values ('void'::text, 0::bigint)$$, 'void empties the escrow');
select is(public.refund_match((select m from tv), 'void'), false, 'a second void returns false');

-- ---- settle on the wrong status: 35–37
create temp table tp on commit drop as
  select public.create_challenge('11111111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222', 'dev_tap', 50) as m;
select throws_ok($$select public.settle_match((select m from tp), '11111111-1111-1111-1111-111111111111', '{}', null)$$,
  'P0001', 'match_not_active', 'a pending match cannot be settled');
select throws_ok($$select public.settle_match(gen_random_uuid(), null, '{}', null)$$,
  'P0001', 'match_not_found', 'an unknown match cannot be settled');
select throws_ok($$select public.refund_match((select m from tp), 'void')$$,
  'P0001', 'match_not_active', 'a pending match is cancelled, declined or expired, never voided');

-- ---- refund of a pending challenge: 38–40
select is(public.refund_match((select m from tp), 'expired'), true, 'an expired challenge is refunded');
select is(pg_temp.escrow((select m from tp)), 0::bigint, 'the challenger''s stake came back');
select is(public.refund_match((select m from tt), 'cancelled'), false,
  'a settled match is already closed: refund returns false');

-- ---- ratings: 41–45
create temp table tr on commit drop as select pg_temp.active_match(50) as m;
select pg_temp.seats((select m from tr), 'finished', 9, 'finished', 7);
select throws_ok($$select public.settle_match((select m from tr), '11111111-1111-1111-1111-111111111111', '{}',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "before": 1300, "after": 1320},
    {"user_id": "22222222-2222-2222-2222-222222222222", "before": 1200, "after": 1180}]')$$,
  'P0001', 'rating_stale', 'a rating that changed since it was read stops the settle');
select is((select status from public.matches where id = (select m from tr)), 'active', '… and nothing was written');
select is(public.settle_match((select m from tr), '11111111-1111-1111-1111-111111111111', '{}',
  '[{"user_id": "11111111-1111-1111-1111-111111111111", "before": 1200, "after": 1220},
    {"user_id": "22222222-2222-2222-2222-222222222222", "before": 1200, "after": 1180}]'), true,
  'settle with ratings');
select results_eq(
  $$select p.username, r.rating, r.rated_games from public.ratings r
    join public.profiles p on p.id = r.user_id where r.game_id = 'dev_tap' order by p.username$$,
  $$values ('alice'::text, 1220, 1), ('bob'::text, 1180, 1)$$, 'ratings and game counts are updated');
select results_eq(
  $$select rating_before, rating_after from public.match_players where match_id = (select m from tr)
    order by rating_after desc$$,
  $$values (1200, 1220), (1200, 1180)$$, 'the match keeps both players'' rating change');

-- ---- 46
select is(public.ledger_invariant(), 0::bigint, 'after everything, the ledger sums to zero');

select * from finish();
rollback;
```

The expected balances follow the order of the matches in the file: alice 1,000 → 950 → 1,040 (won 50) → 1,030 (lost 10) → 1,030 (draw) → 980 (lost the tiebreak) → 1,020 (forfeit win) → 1,020 (void) → 1,020 (expired) → 1,060 (won 50); the house ends at 42. With equal scores the tiebreak winner is the API's call (D8), so test 28 passes a winner and SQL accepts it. Run `pnpm exec supabase test db`: fails (no functions).

- [ ] **Step 3: Write `040_challenge_flow.test.sql`** (the numbers are a guide: set `plan()` to the count you end up with). Users alice, bob (friends), carol (no friend), dave (a profile with no coins left: drain him with `post_txn`).
  1. `create_challenge(alice, bob, 'dev_tap', 50)` returns a uuid; the row is `pending`, `origin = 'challenge'`, `rules_version = 1`, `respond_by` within a second of `now() + 24 h`.
  2. alice's balance is 950, escrow 50.
  3–8. `throws_ok`, one assertion each: `game_not_available` for `'darts'` (disabled) and for `'nope'`; `invalid_stake` for 5, 505, 12 and null; `not_friends` for alice → carol.
  9. `not_friends` for alice → alice.
  10. `user_not_found` for a random uuid.
  11. `insufficient_funds` when dave challenges a friend for 50; no match row and no escrow account remain (`is_empty`).
  12. bob declines: returns `'declined'`, status `declined`, `responded_at` set, alice back at 1,000.
  13. responding again: `match_not_pending`.
  14. alice responding to her own challenge: `not_recipient`.
  15. carol responding: `match_not_found`.
  16. accept without a seed: plain exception (not a `P0001` API code).
  17. bob accepts with `('seed-1', '{"windowMs": 5000}')`: returns `'active'`; `play_by` within a second of `now() + 24 h`; one `match_secrets` row; two `match_players` rows, both `waiting`, `next_seq = 0`.
  18. both balances are 950 and escrow is 100.
  19. accepting with too few coins (drain bob first on a new challenge): `insufficient_funds`, the match stays `pending`, alice's stake stays in escrow, no `match_secrets` row.
  20. `respond_by` in the past (`update matches set respond_by = now() - interval '1 second'`): accept raises `challenge_expired`.
  21. `cancel_challenge` by bob: `not_challenger`. 22. by carol: `match_not_found`.
  23. by alice: `true`, status `cancelled`, stake refunded. 24. again: `match_not_pending`.
  25. cancel on an active match: `match_not_pending`.
  26. `ledger_invariant()` = 0.

- [ ] **Step 4: Write `042_round_functions.test.sql`** (about 30 assertions). One active 50-coin match between alice and bob (`seed-1`, config `{"windowMs": 5000}`).
  1. `match_player_context(M, alice)` before `/start`: `player_status = 'waiting'`, `elapsed_ms` null, `config ->> 'windowMs' = '5000'`, `next_seq = 0`.
  2. context for carol: `match_not_found`.
  3. `start_round(M, alice, '{"taps": 0}', 10000, 3000)`: status `playing`, `score = 0`, `started_at` is about 3 s in the future, `deadline_at − started_at = 10 s`, `elapsed_ms` negative.
  4. a second `start_round` changes neither `started_at` nor `state` (compare before and after).
  5. `start_round` on a pending match: `match_not_active`.
  6. `start_round` when `play_by` has passed and the player is `waiting`: `play_window_closed`.
  7–8. `record_action(M, alice, 0, '{"type":"tap"}', '{"counted":true}', 120, '{"taps":1}', 1, false)` returns true; one `match_actions` row with those values; `next_seq = 1`, `score = 1`, status still `playing`.
  9. the same `seq` again: `seq_conflict`. 10. `seq = 5` (a gap): `seq_conflict`. 11. nothing was written by 9 and 10.
  12. bob (still `waiting`) recording an action: `not_playing`.
  13. carol: `match_not_found`.
  14. with `deadline_at` in the past: `round_over`, nothing written.
  15. `record_action(…, p_finished => true)`: status `finished`, `finished_at` set.
  16. an action after that: `not_playing`.
  17. `finish_round(M, bob)` while bob is `waiting`: false. 18. after bob starts: true, status `finished`, `finished_at <= deadline_at`. 19. again: false.
  20. `forfeit_player` on a `waiting` player: true, status `forfeited`. 21. on a `playing` player: true. 22. on a `finished` player: false, status unchanged. 23. on a pending match: `match_not_active`. 24. by carol: `match_not_found`.
  25. `settle_context(M)`: `players` has two entries with `status`, `state`, `score`, `rating` 1200 and `rated_games` 0 when no `ratings` row exists.
  26. with a `ratings` row (1310, 7 games) for alice: the context shows it.
  27. `settle_context(random uuid)` is null.
  28. on a settled match, `record_action`: `match_not_active`.
  29–30. `function_privs_are`: `service_role` can execute `record_action`; nobody but the owner can execute `lock_stake` (`has_function_privilege('service_role', …)` is false).

- [ ] **Step 5: Write `supabase/migrations/0004_match_functions.sql`.**

```sql
-- 0004 · Phase 3: the functions that lock stakes, record play and settle (ROADMAP §7, §8, task 3.4).
-- Every function is SECURITY DEFINER with an empty search_path and is executable only by
-- service_role (lock_stake and stake_refund_entries by nobody: other functions call them).
-- The api Edge Function decides rules with game-core and passes the result in; these functions
-- check what can be checked without the rules and write everything in one transaction.
-- Lock order everywhere: matches row, then match_players rows, then accounts (inside post_txn).

-- ------------------------------------------------------------------ money

-- Moves the match stake from the user to the match's escrow account. Idempotent per user.
create function public.lock_stake(p_match_id uuid, p_user_id uuid)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_stake  int;
  v_user   bigint;
  v_escrow bigint;
begin
  select stake into v_stake from public.matches
   where id = p_match_id and p_user_id in (challenger_id, opponent_id);
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  select id into v_user from public.accounts where user_id = p_user_id;
  if not found then raise exception using errcode = 'P0001', message = 'profile_required'; end if;

  insert into public.accounts (kind, match_id) values ('escrow', p_match_id)
    on conflict (match_id) do nothing;
  select id into v_escrow from public.accounts where match_id = p_match_id;

  return public.post_txn('stake_lock', p_match_id,
    format('stake_lock:%s:%s', p_match_id, p_user_id), jsonb_build_array(
      jsonb_build_object('account_id', v_user, 'amount', -v_stake),
      jsonb_build_object('account_id', v_escrow, 'amount', v_stake)));
end;
$$;

-- Ledger entries that empty the escrow back to whoever paid in, or null when it is empty.
create function public.stake_refund_entries(p_match_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('account_id', x.account_id, 'amount', x.amount))
  from (
    select e.account_id, -sum(e.amount) as amount
    from public.ledger_entries e
    join public.ledger_txns t on t.id = e.txn_id
    where t.match_id = p_match_id and t.kind = 'stake_lock'
    group by e.account_id
  ) x
  where exists (select 1 from public.accounts a where a.match_id = p_match_id and a.balance > 0);
$$;

-- Returns the escrow to whoever paid in and closes the match. declined / cancelled / expired
-- close a pending match; void closes an active one. False when the match is already closed.
create function public.refund_match(p_match_id uuid, p_new_status text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status  text;
  v_entries jsonb;
begin
  if p_new_status not in ('declined', 'cancelled', 'expired', 'void') then
    raise exception 'refund_match: bad status %', p_new_status;
  end if;
  select status into v_status from public.matches where id = p_match_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status not in ('pending', 'active') then return false; end if;
  if p_new_status = 'void' and v_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  if p_new_status <> 'void' and v_status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'match_not_pending';
  end if;

  v_entries := public.stake_refund_entries(p_match_id);
  if v_entries is not null then
    perform public.post_txn('refund', p_match_id, 'refund:' || p_match_id, v_entries);
  end if;
  update public.matches set
    status = p_new_status,
    responded_at = case when p_new_status = 'declined' then now() else responded_at end,
    settled_at   = case when p_new_status = 'void' then now() else settled_at end
  where id = p_match_id;
  return true;
end;
$$;

-- Pays out an active match. The winner (null = draw), the result and the new ratings come from
-- game-core in the api function. This function refuses a call the stored statuses and scores
-- do not allow, so a wrong call fails instead of paying the wrong person. A second call
-- returns false and moves nothing.
create function public.settle_match(
  p_match_id uuid, p_winner_id uuid, p_result jsonb, p_ratings jsonb default null)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_m       public.matches;
  v_c       public.match_players;   -- challenger
  v_o       public.match_players;   -- opponent
  v_w       public.match_players;   -- winner
  v_l       public.match_players;   -- loser
  v_escrow  bigint;
  v_pot     bigint;
  v_fee     bigint := 0;
  v_winner  bigint;
  v_house   bigint;
  v_r       record;
  v_current int;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_m.status = 'settled' then return false; end if;
  if v_m.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;

  select * into v_c from public.match_players
   where match_id = p_match_id and user_id = v_m.challenger_id for update;
  select * into v_o from public.match_players
   where match_id = p_match_id and user_id = v_m.opponent_id for update;

  if p_winner_id is null then
    if v_c.status <> 'finished' or v_o.status <> 'finished' or v_c.score is distinct from v_o.score then
      raise exception 'settle_match: a draw needs two finished players with equal scores';
    end if;
  else
    if p_winner_id = v_m.challenger_id then v_w := v_c; v_l := v_o;
    elsif p_winner_id = v_m.opponent_id then v_w := v_o; v_l := v_c;
    else raise exception 'settle_match: the winner is not in this match';
    end if;
    if v_w.status = 'forfeited' then
      raise exception 'settle_match: a player who forfeited cannot win';
    end if;
    if v_l.status <> 'forfeited'
       and not (v_w.status = 'finished' and v_l.status = 'finished' and v_w.score >= v_l.score) then
      raise exception 'settle_match: the scores and statuses do not allow this winner';
    end if;
  end if;

  select id, balance into v_escrow, v_pot from public.accounts where match_id = p_match_id;
  if v_pot is distinct from 2 * v_m.stake::bigint then
    raise exception 'settle_match: escrow holds %, expected %', v_pot, 2 * v_m.stake;
  end if;

  if p_winner_id is null then
    -- Draw: both stakes back in full, no fee.
    perform public.post_txn('refund', p_match_id, 'settle:' || p_match_id,
      public.stake_refund_entries(p_match_id));
  else
    v_fee := v_pot * 1000 / 10000;                       -- floor(pot × 10%), ECONOMY.FEE_BPS
    select id into v_winner from public.accounts where user_id = p_winner_id;
    select id into v_house from public.accounts where kind = 'house';
    perform public.post_txn('settle', p_match_id, 'settle:' || p_match_id, jsonb_build_array(
      jsonb_build_object('account_id', v_escrow, 'amount', -v_pot),
      jsonb_build_object('account_id', v_winner, 'amount', v_pot - v_fee),
      jsonb_build_object('account_id', v_house, 'amount', v_fee)));
  end if;

  -- Ratings, in user id order so two settles can never deadlock. `before` must still be the
  -- player's rating: if another match changed it, the api function reads again and retries.
  for v_r in
    select (e ->> 'user_id')::uuid as user_id, (e ->> 'before')::int as before, (e ->> 'after')::int as after
    from jsonb_array_elements(coalesce(p_ratings, '[]'::jsonb)) e
    order by 1
  loop
    if v_r.user_id not in (v_m.challenger_id, v_m.opponent_id) then
      raise exception 'settle_match: rating for a user who is not in this match';
    end if;
    insert into public.ratings (user_id, game_id) values (v_r.user_id, v_m.game_id)
      on conflict (user_id, game_id) do nothing;
    select rating into v_current from public.ratings
     where user_id = v_r.user_id and game_id = v_m.game_id for update;
    if v_current <> v_r.before then
      raise exception using errcode = 'P0001', message = 'rating_stale';
    end if;
    update public.ratings set rating = v_r.after, rated_games = rated_games + 1, updated_at = now()
     where user_id = v_r.user_id and game_id = v_m.game_id;
    update public.match_players set rating_before = v_r.before, rating_after = v_r.after
     where match_id = p_match_id and user_id = v_r.user_id;
  end loop;

  update public.matches set
    status = 'settled',
    winner_id = p_winner_id,
    result = coalesce(p_result, '{}'::jsonb)
             || jsonb_build_object('pot', v_pot, 'fee', v_fee)
             || case when p_winner_id is null then '{}'::jsonb
                     else jsonb_build_object('winner_receives', v_pot - v_fee) end,
    settled_at = now()
  where id = p_match_id;
  return true;
end;
$$;

-- ------------------------------------------------------------------ challenge flow

-- Creates a pending challenge and locks the challenger's stake, in one transaction.
create function public.create_challenge(
  p_challenger uuid, p_opponent uuid, p_game_id text, p_stake int, p_origin text default 'challenge')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_game  public.games;
  v_match uuid;
begin
  if p_origin not in ('challenge', 'invite') then
    raise exception 'create_challenge: bad origin %', p_origin;
  end if;
  select * into v_game from public.games where id = p_game_id and enabled;
  if not found then raise exception using errcode = 'P0001', message = 'game_not_available'; end if;
  if p_stake is null or p_stake < v_game.min_stake or p_stake > v_game.max_stake
     or p_stake % 5 <> 0 then                            -- ECONOMY.STAKE_STEP
    raise exception using errcode = 'P0001', message = 'invalid_stake';
  end if;
  if p_challenger <> p_opponent
     and not exists (select 1 from public.profiles where id = p_opponent) then
    raise exception using errcode = 'P0001', message = 'user_not_found';
  end if;
  if not exists (select 1 from public.friendships
                 where user_a = least(p_challenger, p_opponent)
                   and user_b = greatest(p_challenger, p_opponent)
                   and status = 'accepted') then
    raise exception using errcode = 'P0001', message = 'not_friends';
  end if;

  insert into public.matches (game_id, origin, status, challenger_id, opponent_id, stake,
                              rules_version, respond_by)
  values (p_game_id, p_origin, 'pending', p_challenger, p_opponent, p_stake,
          v_game.rules_version, now() + interval '24 hours')   -- TIMERS.RESPOND_BY_H
  returning id into v_match;
  perform public.lock_stake(v_match, p_challenger);
  return v_match;
end;
$$;

-- The opponent declines (refund) or accepts: their stake is locked, the seed and config are
-- stored, both player rows are created and the match becomes active, all in one transaction.
create function public.respond_challenge(
  p_match_id uuid, p_user_id uuid, p_accept boolean, p_seed text default null, p_config jsonb default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.matches;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  if p_user_id <> v_m.opponent_id then
    raise exception using errcode = 'P0001', message = 'not_recipient';
  end if;
  if v_m.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'match_not_pending';
  end if;
  if now() > v_m.respond_by then
    raise exception using errcode = 'P0001', message = 'challenge_expired';
  end if;

  if not p_accept then
    perform public.refund_match(p_match_id, 'declined');
    return 'declined';
  end if;

  if p_seed is null or p_config is null then
    raise exception 'respond_challenge: accepting needs a seed and a config';
  end if;
  perform public.lock_stake(p_match_id, p_user_id);
  insert into public.match_secrets (match_id, seed, config) values (p_match_id, p_seed, p_config);
  insert into public.match_players (match_id, user_id)
  values (p_match_id, v_m.challenger_id), (p_match_id, v_m.opponent_id);
  update public.matches set
    status = 'active', responded_at = now(),
    play_by = now() + interval '24 hours'                -- TIMERS.PLAY_BY_H
  where id = p_match_id;
  return 'active';
end;
$$;

-- The challenger takes back a challenge nobody has answered yet.
create function public.cancel_challenge(p_match_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_m public.matches;
begin
  select * into v_m from public.matches where id = p_match_id for update;
  if not found or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  if p_user_id <> v_m.challenger_id then
    raise exception using errcode = 'P0001', message = 'not_challenger';
  end if;
  if v_m.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'match_not_pending';
  end if;
  return public.refund_match(p_match_id, 'cancelled');
end;
$$;

-- ------------------------------------------------------------------ playing a round

-- What the api function needs to judge one action: statuses, the stored state and config, and
-- the time since this player's round started, measured by the database clock.
create function public.match_player_context(p_match_id uuid, p_user_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m   public.matches;
  v_p   public.match_players;
  v_now timestamptz := clock_timestamp();
begin
  select * into v_m from public.matches where id = p_match_id;
  if not found or p_user_id is null or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  select * into v_p from public.match_players where match_id = p_match_id and user_id = p_user_id;
  return jsonb_build_object(
    'game_id', v_m.game_id,
    'match_status', v_m.status,
    'play_by', v_m.play_by,
    'player_status', v_p.status,
    'state', v_p.state,
    'next_seq', v_p.next_seq,
    'score', v_p.score,
    'config', (select s.config from public.match_secrets s where s.match_id = p_match_id),
    'elapsed_ms', floor(extract(epoch from (v_now - v_p.started_at)) * 1000)::bigint,
    'started_at', v_p.started_at,
    'deadline_at', v_p.deadline_at,
    'past_deadline', coalesce(v_now > v_p.deadline_at, false),
    'server_now', v_now);
end;
$$;

-- Starts this player's clock, once. The round begins p_lead_ms from now (the countdown) and
-- actions are accepted until p_round_ms after that (round limit + grace). Calling it again
-- changes nothing and returns the same context, so the app can re-enter a round.
create function public.start_round(
  p_match_id uuid, p_user_id uuid, p_state jsonb, p_round_ms int, p_lead_ms int)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_m     public.matches;
  v_now   timestamptz := clock_timestamp();
  v_start timestamptz;
begin
  select * into v_m from public.matches where id = p_match_id for share;
  if not found or p_user_id is null or p_user_id not in (v_m.challenger_id, v_m.opponent_id) then
    raise exception using errcode = 'P0001', message = 'match_not_found';
  end if;
  if v_m.status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  if p_round_ms is null or p_round_ms <= 0 or p_round_ms > 125000 or p_lead_ms is null
     or p_lead_ms < 0 or p_lead_ms > 10000 then          -- LIMITS.MAX_ROUND_MS + grace
    raise exception 'start_round: bad timing % / %', p_round_ms, p_lead_ms;
  end if;

  v_start := v_now + p_lead_ms * interval '1 millisecond';
  update public.match_players set
    status = 'playing', started_at = v_start, state = p_state, score = 0,
    deadline_at = v_start + p_round_ms * interval '1 millisecond'
  where match_id = p_match_id and user_id = p_user_id and status = 'waiting'
    and v_now <= v_m.play_by;
  if not found and exists (select 1 from public.match_players
                           where match_id = p_match_id and user_id = p_user_id and status = 'waiting') then
    raise exception using errcode = 'P0001', message = 'play_window_closed';
  end if;
  return public.match_player_context(p_match_id, p_user_id);
end;
$$;

-- Stores one judged action: the input log row and the player's new state and score, only if
-- p_seq is still the player's next action number and the deadline has not passed.
create function public.record_action(
  p_match_id uuid, p_user_id uuid, p_seq int, p_action jsonb, p_outcome jsonb,
  p_elapsed_ms int, p_state jsonb, p_score int, p_finished boolean)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_p      public.match_players;
  v_now    timestamptz := clock_timestamp();
begin
  -- A shared lock: actions of both players run side by side, a settle waits for them.
  select status into v_status from public.matches
   where id = p_match_id and p_user_id in (challenger_id, opponent_id) for share;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;

  select * into v_p from public.match_players
   where match_id = p_match_id and user_id = p_user_id for update;
  if v_p.status is distinct from 'playing' then
    raise exception using errcode = 'P0001', message = 'not_playing';
  end if;
  if v_p.next_seq <> p_seq then
    raise exception using errcode = 'P0001', message = 'seq_conflict';
  end if;
  if v_now > v_p.deadline_at then
    raise exception using errcode = 'P0001', message = 'round_over';
  end if;

  insert into public.match_actions (match_id, user_id, seq, action, outcome, elapsed_ms)
  values (p_match_id, p_user_id, p_seq, p_action, p_outcome, p_elapsed_ms);
  update public.match_players set
    state = p_state, score = p_score, next_seq = next_seq + 1,
    status = case when p_finished then 'finished' else status end,
    finished_at = case when p_finished then v_now else finished_at end
  where match_id = p_match_id and user_id = p_user_id;
  return true;
end;
$$;

-- Ends a round whose time is up: the score stands. The api function decides when (the game
-- says the round is over, or the deadline has passed). False when the player is not playing.
create function public.finish_round(p_match_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.match_players p set
    status = 'finished', finished_at = least(clock_timestamp(), p.deadline_at)
  from public.matches m
  where m.id = p.match_id and m.status = 'active'
    and p.match_id = p_match_id and p.user_id = p_user_id and p.status = 'playing';
  return found;
end;
$$;

-- The player gives up. False when they have already finished or forfeited.
create function public.forfeit_player(p_match_id uuid, p_user_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  select status into v_status from public.matches
   where id = p_match_id and p_user_id in (challenger_id, opponent_id) for share;
  if not found then raise exception using errcode = 'P0001', message = 'match_not_found'; end if;
  if v_status <> 'active' then
    raise exception using errcode = 'P0001', message = 'match_not_active';
  end if;
  update public.match_players set status = 'forfeited', finished_at = clock_timestamp()
   where match_id = p_match_id and user_id = p_user_id and status in ('waiting', 'playing');
  return found;
end;
$$;

-- Everything the api function needs to decide a settlement in one read. Null for an unknown id.
create function public.settle_context(p_match_id uuid)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', m.status, 'game_id', m.game_id, 'stake', m.stake,
    'challenger_id', m.challenger_id, 'opponent_id', m.opponent_id,
    'config', (select s.config from public.match_secrets s where s.match_id = m.id),
    'players', (
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'status', p.status, 'state', p.state, 'score', p.score,
        'rating', coalesce(r.rating, 1200),              -- ELO.INITIAL
        'rated_games', coalesce(r.rated_games, 0)))
      from public.match_players p
      left join public.ratings r on r.user_id = p.user_id and r.game_id = m.game_id
      where p.match_id = m.id))
  from public.matches m where m.id = p_match_id;
$$;

revoke execute on function
  public.lock_stake(uuid, uuid),
  public.stake_refund_entries(uuid),
  public.refund_match(uuid, text),
  public.settle_match(uuid, uuid, jsonb, jsonb),
  public.create_challenge(uuid, uuid, text, int, text),
  public.respond_challenge(uuid, uuid, boolean, text, jsonb),
  public.cancel_challenge(uuid, uuid),
  public.match_player_context(uuid, uuid),
  public.start_round(uuid, uuid, jsonb, int, int),
  public.record_action(uuid, uuid, int, jsonb, jsonb, int, jsonb, int, boolean),
  public.finish_round(uuid, uuid),
  public.forfeit_player(uuid, uuid),
  public.settle_context(uuid)
  from public, anon, authenticated, service_role;
grant execute on function
  public.refund_match(uuid, text),
  public.settle_match(uuid, uuid, jsonb, jsonb),
  public.create_challenge(uuid, uuid, text, int, text),
  public.respond_challenge(uuid, uuid, boolean, text, jsonb),
  public.cancel_challenge(uuid, uuid),
  public.match_player_context(uuid, uuid),
  public.start_round(uuid, uuid, jsonb, int, int),
  public.record_action(uuid, uuid, int, jsonb, jsonb, int, jsonb, int, boolean),
  public.finish_round(uuid, uuid),
  public.forfeit_player(uuid, uuid),
  public.settle_context(uuid)
  to service_role;
```

- [ ] **Step 6: Run until green.** `pnpm exec supabase db reset && pnpm exec supabase test db`. Expect to fix the tests' own arithmetic and `plan()` counts before touching the SQL; when a test and the SQL disagree, decide from ROADMAP §8 which one is wrong and say so in the PR. Two things to watch: `post_txn` rejects an entry list with fewer than two entries, so `stake_refund_entries` must never return a one-element array (it cannot: every `stake_lock` has a user and an escrow side); and 010 test 21 must still pass (no new function is client-executable). Commit `feat: add the stake, settlement and round functions`.

- [ ] **Step 7: Extend the randomized invariant test (2.4 → 3.4).** In `integration/ledger-invariant.test.ts`:
  - `Model` gains `friends: Set<string>` (pair keys `a|b`, smaller id first) and `matches: { id: string; a: Player; b: Player; stake: number; status: 'pending' | 'active'; escrow: number }[]`.
  - Remove `spend` from the list (`replay` goes with it: `post_txn` idempotency is covered by pgTAP 021 and by `lock_stake` in 041). Keep `overdraw` and `unbalanced`. To keep refills reachable, `challenge` picks "everything the player can stake" one time in four.
  - New operations, each asserting the RPC result and then updating the model:
    - **`challenge`** (weight 5; ready when two players exist and one has ≥ 10 coins): pick two players; if the pair is not in `friends`, make them friends with `request_friend` + `respond_friend` and add the key. Stake = a random multiple of 5 from 10 to `min(500, balance)`. `create_challenge` → model: challenger − stake, new pending match with `escrow = stake`.
    - **`overstake`** (weight 1): stake = the smallest multiple of 5 above the balance, at least 10, at most 500; ready only when such a stake exists. Must fail with `insufficient_funds`; then `matches` has no new row for that challenger (compare a `count` before and after).
    - **`decline`**, **`cancel`**, **`expire`** (weight 1 each; ready when a pending match exists): `respond_challenge(…, false)`, `cancel_challenge`, `refund_match(id, 'expired')` → challenger + stake, match removed.
    - **`accept`** (weight 4): if the opponent's balance ≥ stake: `respond_challenge(…, true, 'seed', {})` → opponent − stake, `escrow = 2 × stake`, status `active`. Otherwise it must fail with `insufficient_funds` and the model is unchanged.
    - **`settle`** (weight 4; ready when an active match exists): `start_round` for both (`p_round_ms: 10000, p_lead_ms: 0`), then one `record_action` each with `p_finished: true` and random scores 0–20. Winner = the higher score; equal scores → `settle_match(id, null, …)`. Model: winner + `settleAmounts(stake).winnerReceives`, house + fee; or both + stake for a draw. Then call `settle_match` again with the same arguments: it must return `false`, model unchanged.
    - **`forfeit`** (weight 2): `forfeit_player` for one player, then `settle_match` with the other as the winner (model as for a win); or for both players, then `refund_match(id, 'void')` (both + stake). Chosen at random.
  - `check()` adds: for every model match, the escrow account's balance equals the model (read `accounts` by `match_id in (…)`, at most 100 ids per request); every closed match's escrow is 0.
  - Rename the list to `PHASE_3_OPS = [grant, refill, overdraw, unbalanced, challenge, overstake, decline, cancel, expire, accept, settle, forfeit]` and run the test with it. The final assertion becomes: players' balances + house delta + open escrows = coins issued in this run.
  - At 300 steps or more, also assert that at least one settle, one draw-or-forfeit and one refill happened, so a run cannot pass by doing nothing.

  Run it with three random seeds and with `LEDGER_SEED=1`. Expected runtime under 3 minutes; if CI is slower, set `LEDGER_STEPS=400` in the `functions` job and say so in the PR. Commit `test: extend the ledger invariant test with lock, settle and refund`.
- [ ] **Step 8: Closing routine.** Tick 3.4. PR title `feat: Phase 3 PR 3, stake lock, settlement, refund and round functions (please review: settlement)`.

---

## PR 4 · Challenge and match routes, inline settlement, pushes (tasks 3.5, most of 3.8)

**Files:**
- Modify: `supabase/functions/api/contract.ts`, `errors.ts`, `errors.test.ts`, `deps.ts`, `testing/fakes.ts`, `app.ts`, `app.test.ts`, `routes/friends.ts` (use the shared UUID helper), `supabase/functions/_shared/push.ts` (the `data.url` type)
- Create: `supabase/functions/api/lib/ids.ts`, `lib/match-context.ts`, `lib/match-context.test.ts`, `lib/match-engine.ts`, `lib/match-engine.test.ts`, `lib/match-pushes.ts`, `lib/match-pushes.test.ts`
- Create: `supabase/functions/api/routes/challenges.ts`, `routes/matches.ts`
- Create: `supabase/functions/api/integration/match-helpers.ts`, `integration/challenges.test.ts`, `integration/matches.test.ts`
- Modify: `apps/mobile/src/api/client.ts` (`apiGet`, the new paths), `apps/mobile/src/lib/push-logic.ts` + test (the new routes), so the app keeps compiling against the contract

**Interfaces:** Consumes PR 1 (`getGame`, `decideSettlement`, `rateMatch`, `stakeGuardrail`, `isValidStake`, `TIMERS`, `LIMITS`) and PR 3's SQL functions. Produces the routes and types in "HTTP contract additions".

`AppDeps` gains:

```ts
  /** The games this server can run. Injected so tests can shorten a round or switch rating off. */
  games: GameRegistry;
  /** Countdown between /start and the round (TIMERS.LIVE_COUNTDOWN_MS). Tests use 0 or 150. */
  roundLeadMs: number;
```

`createDepsFromEnv` sets `games: GAMES, roundLeadMs: TIMERS.LIVE_COUNTDOWN_MS`; `fakeDeps` the same defaults.

### Steps

- [ ] **Step 1: Branch** from `main` (PR 1 and PR 3 merged). `pnpm test:api:up`. Read the docs for the pinned versions (§0.8) and note the links in the PR: Hono 4.13 routing with path parameters and `c.req.param`; supabase-js 2.118 `rpc()` error shape (`code`, `message`).

- [ ] **Step 2: Contract, errors, small helpers.**
  - Add the codes and types from "HTTP contract additions" to `contract.ts`, and each code with its status to `ERROR_STATUS` in `errors.ts` (the `satisfies` clause fails the type check until all are there). Update the exact-table test in `errors.test.ts`. Add: `failureFromDb({ code: 'P0001', message: 'seq_conflict' }).code === 'seq_conflict'`, and `rating_stale` and `match_actions_append_only` both map to `internal`.
  - `lib/ids.ts`: `export const UUID = /^[0-9a-f]{8}-…$/i` (moved from `routes/friends.ts`), `readUuid(value: unknown, field: string): string` (throws `bad_request`), `matchIdParam(raw: string): string` (throws `match_not_found` for a malformed id: same answer as an unknown one).
  - `_shared/push.ts`: widen `PushNotification['data']['url']` as in "Shared interfaces". Nothing else changes there.
  - `lib/match-pushes.ts` (pure) with a test first: `challengeReceived(match, challengerUsername, gameName)`, `challengeAccepted(matchId, opponentUsername)`, `opponentFinished(matchId, username)`, `matchSettled(matchId)` each return a `PushNotification`. Titles and bodies: "New challenge" / "@alice challenges you to Tap Race for 50 coins" → `/challenge/<id>`; "Challenge accepted" / "@bob accepted. Your turn." → `/match/<id>`; "Your turn" / "@bob has played their round" → `/match/<id>`; "Match finished" / "See how it went" → `/match/<id>/results`. Tests: the settled push never contains a score, a winner or a coin amount; no body contains the word "bet" or a stake suggestion.

- [ ] **Step 3: Write the integration tests first.** `integration/match-helpers.ts`:

```ts
export type Pair = { app: ApiApp; push: ReturnType<typeof recordingPush>; a: TestUser; b: TestUser };
/** Two claimed users who are friends, and an app with a 300 ms dev_tap and no countdown. */
export async function friendsPair(s: Stack, overrides?: Partial<AppDeps>): Promise<Pair>;
export const FAST_GAMES: GameRegistry; // dev_tap with windowMs 300, rated: true
export async function challenge(p: Pair, stake?: number): Promise<string>; // a → b, returns matchId
export async function accept(p: Pair, matchId: string): Promise<void>;
/** /start, then `taps` taps 45 ms apart, then waits for the window to close and GETs the match. */
export async function playRound(p: Pair, user: TestUser, matchId: string, taps: number): Promise<MatchView>;
export function get(app: ApiApp, path: string, token: string | null): Promise<Response>;
export async function balanceOf(s: Stack, userId: string): Promise<number>;
export async function houseBalance(s: Stack): Promise<number>;
```

`FAST_GAMES` wraps the real module: `{ ...devTap, roundLimitMs: 300, createConfig: () => ({ windowMs: 300, minIntervalMs: 40 }) }`. Friendship is made through the API (`/api/friends/request` then `/respond`).

`integration/challenges.test.ts`, one `Deno.test` each:
  1. *create locks the challenger's stake*: 200 with a `matchId`; a's balance 950; the `matches` row (read as a through `userClient`) is `pending` with `rules_version` 1; one push to b with url `/challenge/<id>`.
  2. *stake must be a valid amount*: 12, 5, 505, 10.5, `"50"` → 422 `invalid_stake` (400 `bad_request` for the string); no match row, balance unchanged (**3.8: stake not a multiple of 5**).
  3. *newcomer cap*: stake 105 between two new players → 422 `stake_over_limit`; 100 works.
  4. *insufficient balance*: drain a to 20 with `post_txn`, challenge for 50 → 409 `insufficient_funds`; no match row, no escrow account (**3.8**).
  5. *only friends*: a challenges a stranger → 403 `not_friends`; an unknown user id → 404 `user_not_found`; a challenges a → 403 `not_friends`.
  6. *unknown or disabled game*: `'darts'`, `'nope'` → 409 `game_not_available`.
  7. *decline* (**3.8**): b declines → 200 `declined`; a's balance back to 1,000; a second respond → 409 `match_not_pending`.
  8. *only the opponent responds*: a responds → 403 `not_recipient`; a third user → 404 `match_not_found`.
  9. *accept*: 200 `active`; both at 950; `play_by` about 24 h away; one push to a with url `/match/<id>`; `match_secrets` is not readable through `userClient` for either player.
  10. *accept with too few coins*: drain b, accept → 409 `insufficient_funds`; the match is still `pending`.
  11. *cancel* (**3.8**): b cancels → 403 `not_challenger`; a cancels → 200 `cancelled`, balance 1,000; again → 409 `match_not_pending`; cancelling an active match → 409 `match_not_pending`.
  12. *guardrail confirmation* (unit level, in `lib/match-engine.test.ts`, because integration tests cannot write ratings): with a fake `admin` whose `ratings` read returns 1200 and 1500 with 30 games each, `POST /challenges` without `confirmGuardrail` → 409 `guardrail_confirmation_required`; with it → the `create_challenge` RPC is called; at 1200 vs 1700 a stake of 15 → 422 `stake_over_limit`.

`integration/matches.test.ts`:
  1. *happy path* (**3.8, and the phase accept in miniature**): 50-coin match; a plays 4 taps, b plays 2. After b's round: status `settled`, `winnerId` a, `result` = scores 4 and 2, reason `score`, pot 100, fee 10, winnerReceives 90. Balances: a 1,040, b 950, house +10 since the start of the test. Ratings: a 1220, b 1180, `rated_games` 1 each; `ratingBefore`/`ratingAfter` in both views. `ledger_invariant()` = 0. Each player's own `match_actions` rows are readable through `userClient` and number 4 and 2. Pushes recorded, in order: challenge received (b), accepted (a), opponent finished (to b after a's round), settled (both).
  2. *the opponent's score stays hidden*: after a finishes and before b starts, b's `GET` shows `opponent.status = 'finished'` and `opponent.score = null`; a's `GET` shows `opponent.score = null` too (b has no score yet); after b finishes both see both. b's `supabase.rpc('get_match_view')` gives the same redaction.
  3. *draw* (**3.8**): both play 0 taps → `settled`, `winnerId` null, reason `draw`, both back at 1,000, house unchanged, ratings rows exist with 1200 and `rated_games` 1.
  4. *one forfeit* (**3.8**): a plays, b forfeits → a wins, reason `forfeit`, a 1,040. Variant: b forfeits before a has started → a wins at once; a's later `/start` → 409 `match_not_active`.
  5. *both forfeit → void* (**3.8**): status `void`, both at 1,000, no fee, no rating rows written.
  6. *parallel settle* (**3.8**): both rounds are over by the clock but not yet synced; `Promise.all` of both players' `GET` → both 200, the match is `settled`, exactly one `settle` transaction exists for the match, one "settled" push batch was sent, balances are right.
  7. *replayed and skipped seq* (**3.8**): after a tap with `seq` 0, sending `seq` 0 again → 409 `seq_conflict`; `seq` 5 → 409 `seq_conflict`; the score is still 1.
  8. *action after the deadline* (**3.8**): wait 350 ms after the start, tap → 409 `round_over`; the player is now `finished` with the score they had.
  9. *action before the countdown ends*: with `roundLeadMs: 150`, a tap right after `/start` → 409 `round_not_started`; after 160 ms it counts.
  10. *non-participant* (**3.8**): a third user on `GET`, `/start`, `/action`, `/forfeit`, `/respond`, `/cancel` → 404 `match_not_found` every time; a malformed id gives the same.
  11. *not playing*: `/action` before `/start` → 409 `not_playing`; `/action` on a pending match → 409 `match_not_active`.
  12. *a client cannot send a score*: `{ seq: 0, action: { type: 'tap', taps: 99 } }` → 422 `invalid_action`; `{ seq: 0, action: { type: 'tap' }, score: 999, finished: true }` → 200 with `score` 1 and `finished` false.
  13. *`/start` can be repeated*: two calls return the same `startedAt` and `deadlineAt`; the second shows the current `nextSeq` and `score`.
  14. *`/start` response*: has `publicConfig`, `publicState`, `serverNow`, `deadlineAt`; its JSON text contains neither `"seed"` nor the match's seed value (read with `adminClient`).
  15. *unrated game*: with `{ dev_tap: { module, rated: false } }` the match settles, no `ratings` row is written, `ratingAfter` is null.
  16. *oversized action*: a 5 KB body → 413 `payload_too_large`.
  17. *clients cannot write*: through `userClient`, `rpc('settle_match', …)`, `rpc('record_action', …)`, `from('matches').update(…)`, `from('match_players').select()` all fail or change nothing.
  18. *`rules_version` is stored*: the `matches` row has `rules_version` equal to `games.rules_version`.

  Run `deno task test:integration`: the two new files fail (404 routes).

- [ ] **Step 4: `lib/match-context.ts`** (test first, `lib/match-context.test.ts`). Pure parsers from the SQL functions' `jsonb` to typed values; anything malformed throws `ApiFailure('internal')`, a null `settle_context` throws `match_not_found`:

```ts
export type PlayerContext = {
  gameId: string; matchStatus: MatchStatus; playerStatus: PlayerStatus | null;
  state: unknown; nextSeq: number; score: number; config: unknown;
  elapsedMs: number | null; startedAt: string | null; deadlineAt: string | null;
  pastDeadline: boolean; serverNow: string;
};
export function parsePlayerContext(data: unknown): PlayerContext;
export type SettleSeat = { userId: string; status: PlayerStatus; state: unknown; score: number | null; rating: number; ratedGames: number };
export type SettleContext = { status: MatchStatus; gameId: string; stake: number; config: unknown; challenger: SettleSeat; opponent: SettleSeat };
export function parseSettleContext(data: unknown): SettleContext;
export function toMatchView(data: unknown): MatchView; // snake_case view → contract type
```

  `next_seq`, `score` and `player_status` are null in the database before a challenge is accepted, and `score` is null before `/start`: `parsePlayerContext` reads a null `next_seq` or `score` as 0. Tests: a full valid object round-trips; a pending match's context parses; a missing field, a wrong type and `null` each throw the right failure; `toMatchView` never copies an unknown key (pass a view with an extra `state` key and assert it is absent).

- [ ] **Step 5: `lib/match-engine.ts`.** The two operations every route and the sweep share:

```ts
const internal = () => new ApiFailure('internal', 'internal error');
const MAX_SETTLE_ATTEMPTS = 3;

async function rpc(deps: AppDeps, fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await deps.admin.rpc(fn, args);
  if (error) throw failureFromDb(error);
  return data;
}

export async function loadContext(deps: AppDeps, matchId: string, userId: string) {
  const ctx = parsePlayerContext(
    await rpc(deps, 'match_player_context', { p_match_id: matchId, p_user_id: userId }),
  );
  const entry = getGame(deps.games, ctx.gameId);
  if (!entry) throw new ApiFailure('game_not_available');
  return { ctx, game: entry.module };
}

/** True when the caller's round is over by the server's clock but not yet marked finished. */
export function roundIsOver(ctx: PlayerContext, game: AnyGameModule): boolean {
  if (ctx.matchStatus !== 'active' || ctx.playerStatus !== 'playing' || ctx.elapsedMs === null) return false;
  if (ctx.pastDeadline) return true;
  return ctx.elapsedMs >= 0 && game.isFinished(ctx.config, ctx.state, { elapsedMs: ctx.elapsedMs });
}

/**
 * Settles the match if the rules allow it now. Returns the match status afterwards. Safe to call
 * at any time and from several requests at once: settle_match and refund_match pay at most once.
 */
export async function trySettle(deps: AppDeps, matchId: string): Promise<MatchStatus> {
  for (let attempt = 0; attempt < MAX_SETTLE_ATTEMPTS; attempt++) {
    const ctx = parseSettleContext(await rpc(deps, 'settle_context', { p_match_id: matchId }));
    if (ctx.status !== 'active') return ctx.status;
    const entry = getGame(deps.games, ctx.gameId);
    if (!entry) throw internal();
    const { challenger: a, opponent: b } = ctx;
    const decision = decideSettlement(
      entry.module,
      { status: a.status, state: a.state },
      { status: b.status, state: b.state },
    );
    if (decision.kind === 'wait') return 'active';

    const everyone = [a.userId, b.userId];
    if (decision.kind === 'void') {
      const closed = await rpc(deps, 'refund_match', { p_match_id: matchId, p_new_status: 'void' });
      if (closed === true) await notify(deps, everyone, matchSettled(matchId));
      return 'void';
    }

    const outcome = decision.kind === 'draw' ? 'draw' : decision.winner;
    const winnerId = outcome === 'draw' ? null : outcome === 'a' ? a.userId : b.userId;
    const rated = entry.rated
      ? rateMatch(
          { rating: a.rating, ratedGames: a.ratedGames },
          { rating: b.rating, ratedGames: b.ratedGames },
          outcome,
        )
      : null;
    const settled = await deps.admin.rpc('settle_match', {
      p_match_id: matchId,
      p_winner_id: winnerId,
      p_result: { scores: { [a.userId]: a.score, [b.userId]: b.score }, reason: decision.reason },
      p_ratings: rated && [
        { user_id: a.userId, ...rated.a },
        { user_id: b.userId, ...rated.b },
      ],
    });
    // Another of this player's matches changed their rating since we read it: read again.
    if (settled.error?.message === 'rating_stale') continue;
    if (settled.error) throw failureFromDb(settled.error);
    // Only the call that settled sends the push; a concurrent call gets false.
    if (settled.data === true) await notify(deps, everyone, matchSettled(matchId));
    return 'settled';
  }
  throw internal();
}

/** After a round ended: settle if possible, otherwise tell the other player it is their turn. */
export async function afterRoundEnd(deps: AppDeps, matchId: string, userId: string): Promise<MatchStatus> {
  const status = await trySettle(deps, matchId);
  if (status === 'active') await notifyOpponentFinished(deps, matchId, userId);
  return status;
}
```

  `notify` wraps `deps.push.notifyUsers` in the same try/catch as `routes/friends.ts` (a failed push never fails the request). `notifyOpponentFinished` reads the two player ids and the finisher's username with `deps.admin.from('matches')` / `from('profiles')` and pushes only when the other player is still `waiting` or `playing`.

  `lib/match-engine.test.ts` (unit, fake `admin.rpc` that answers from a script and records calls): `rating_stale` once → `settle_context` is read twice and `settle_match` called twice; `rating_stale` three times → `internal`; `settle_match` returning `false` → no push; a `wait` decision → no write RPC at all; a draw passes `p_winner_id: null` and ratings with a 0.5 score; an unrated entry passes `p_ratings: null`; plus test 12 of `challenges.test.ts` (the guardrail).

- [ ] **Step 6: `routes/challenges.ts`.**
  - `POST /` — body `{ opponentId, gameId, stake, confirmGuardrail? }`. `readUuid(opponentId)`; `gameId` a string of at most 32 characters; `stake` a number (else `bad_request`); `confirmGuardrail` absent or boolean. Then: `getGame(deps.games, gameId)` and the `games` row (`deps.admin.from('games').select('id, name, enabled, min_stake, max_stake').eq('id', gameId).maybeSingle()`), either missing or `enabled = false` → `game_not_available`. `isValidStake(stake, min, max)` else `invalid_stake`. Read both players' ratings for the game (`from('ratings').select('user_id, rating, rated_games').eq('game_id', gameId).in('user_id', [me, opponentId])`, defaults `ELO.INITIAL` and 0) → `stakeGuardrail`. `stake > maxStake` → `stake_over_limit`; `needsConfirmation && confirmGuardrail !== true` → `guardrail_confirmation_required`. Then the one write: `rpc('create_challenge', { p_challenger: me, p_opponent: opponentId, p_game_id: gameId, p_stake: stake })`. Push `challengeReceived` to the opponent. Respond `{ matchId }`.
  - `POST /:id/respond` — body `{ accept, confirmGuardrail? }`. For a decline: `rpc('respond_challenge', { p_match_id, p_user_id: me, p_accept: false })`. For an accept: read the match (`from('matches').select('game_id, challenger_id, opponent_id').eq('id', id).maybeSingle()`; missing, or the caller is in neither column → `match_not_found`); the guardrail as above with the same confirmation rule (the cap is not re-checked, D10); `seed` = 16 bytes from `deps.randomBytes` as hex; `config = entry.module.createConfig(seed, null)` (a per-game content loader arrives with Trivia in Phase 5; `dev_tap` has no content); then `rpc('respond_challenge', { …, p_accept: true, p_seed: seed, p_config: config })`. Push `challengeAccepted` to the challenger. Respond `{ matchId, status }`.
  - `POST /:id/cancel` — `rpc('cancel_challenge', …)` → `{ matchId, status: 'cancelled' }`.

- [ ] **Step 7: `routes/matches.ts`.**

```ts
export function matchesRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>()
    // Sync, then view (plan D4): a round that ended by time is finished and settled here.
    .get('/:id', requireUser(deps), async (c) => {
      const matchId = matchIdParam(c.req.param('id'));
      const userId = c.get('userId');
      const { ctx, game } = await loadContext(deps, matchId, userId);
      if (roundIsOver(ctx, game)) {
        const ended = await rpc(deps, 'finish_round', { p_match_id: matchId, p_user_id: userId });
        if (ended === true) await afterRoundEnd(deps, matchId, userId);
      } else if (ctx.matchStatus === 'active') {
        await trySettle(deps, matchId); // picks up a settle that an earlier request could not finish
      }
      const view = await rpc(deps, 'match_view_for', { p_match_id: matchId, p_user_id: userId });
      return c.json<MatchView>(toMatchView(view));
    })
    .post('/:id/start', requireUser(deps), async (c) => {
      const matchId = matchIdParam(c.req.param('id'));
      const userId = c.get('userId');
      const first = await loadContext(deps, matchId, userId);
      if (first.ctx.matchStatus !== 'active') throw new ApiFailure('match_not_active');
      if (first.ctx.playerStatus === 'forfeited') throw new ApiFailure('not_playing');
      const game = first.game;
      let ctx = first.ctx;
      if (ctx.playerStatus === 'waiting') {
        ctx = parsePlayerContext(
          await rpc(deps, 'start_round', {
            p_match_id: matchId,
            p_user_id: userId,
            p_state: game.initialState(ctx.config),
            p_round_ms: game.roundLimitMs + TIMERS.DEADLINE_GRACE_MS,
            p_lead_ms: deps.roundLeadMs,
          }),
        );
      }
      if (!ctx.startedAt || !ctx.deadlineAt) throw new ApiFailure('internal', 'internal error');
      return c.json<StartMatchResponse>({
        gameId: ctx.gameId,
        publicConfig: game.publicConfig(ctx.config),
        publicState: game.publicState(ctx.config, ctx.state),
        nextSeq: ctx.nextSeq,
        score: ctx.score,
        serverNow: ctx.serverNow,
        startedAt: ctx.startedAt,
        deadlineAt: ctx.deadlineAt,
        roundLimitMs: game.roundLimitMs,
        finished: ctx.playerStatus === 'finished',
      });
    })
    .post('/:id/action', requireUser(deps), async (c) => {
      const matchId = matchIdParam(c.req.param('id'));
      const userId = c.get('userId');
      // Only seq and action are read. Any other field in the body (a score, say) is ignored.
      const { seq, action } = await readJsonObject(c);
      if (typeof seq !== 'number' || !Number.isInteger(seq) || seq < 0) {
        throw new ApiFailure('bad_request', 'seq must be a whole number');
      }
      const { ctx, game } = await loadContext(deps, matchId, userId);
      if (ctx.matchStatus !== 'active') throw new ApiFailure('match_not_active');
      if (ctx.playerStatus !== 'playing' || ctx.elapsedMs === null) throw new ApiFailure('not_playing');
      if (seq !== ctx.nextSeq) throw new ApiFailure('seq_conflict');
      if (ctx.elapsedMs < 0) throw new ApiFailure('round_not_started');
      if (roundIsOver(ctx, game)) {
        const ended = await rpc(deps, 'finish_round', { p_match_id: matchId, p_user_id: userId });
        if (ended === true) await afterRoundEnd(deps, matchId, userId);
        throw new ApiFailure('round_over');
      }

      // The only clock that counts is the server's: elapsedMs comes from Postgres.
      const time = { elapsedMs: ctx.elapsedMs };
      const check = game.validate(ctx.config, ctx.state, action, time);
      if (!check.ok) throw new ApiFailure('invalid_action', check.message);
      const { state, outcome } = game.apply(ctx.config, ctx.state, action, time);
      const score = game.score(state);
      const finished = game.isFinished(ctx.config, state, time);
      await rpc(deps, 'record_action', {
        p_match_id: matchId, p_user_id: userId, p_seq: seq, p_action: action, p_outcome: outcome,
        p_elapsed_ms: ctx.elapsedMs, p_state: state, p_score: score, p_finished: finished,
      });
      const matchStatus = finished ? await afterRoundEnd(deps, matchId, userId) : 'active';
      return c.json<MatchActionResponse>({
        outcome, publicState: game.publicState(ctx.config, state), score, finished, matchStatus,
      });
    })
    .post('/:id/forfeit', requireUser(deps), async (c) => {
      const matchId = matchIdParam(c.req.param('id'));
      await rpc(deps, 'forfeit_player', { p_match_id: matchId, p_user_id: c.get('userId') });
      return c.json<ForfeitResponse>({ matchStatus: await trySettle(deps, matchId) });
    });
}
```

  `rpc` is exported from `lib/match-engine.ts`. Mount both in `app.ts`: `.route('/challenges', challengesRoutes(deps))`, `.route('/matches', matchesRoutes(deps))`. The route-table test in `app.test.ts` covers the new routes without change (it replaces `:id` with a uuid and expects 401); add its `GET` case if the loop only sends bodies with `POST`.

- [ ] **Step 8: Run until green:** `deno task lint && deno task check && deno task test && deno task test:integration`, then `pnpm typecheck && pnpm test`. In the app: add `apiGet<TRes>(path)` beside `apiPost` in `src/api/client.ts` (same token, timeout and error handling; `ApiPath` gains `` `/challenges` | `/challenges/${string}/respond` | `/challenges/${string}/cancel` | `/matches/${string}` | `/matches/${string}/start` | `/matches/${string}/action` | `/matches/${string}/forfeit` ``); in `src/lib/push-logic.ts` replace the exact-match allowlist with `'/friends'` or a match of `^/challenge/<uuid>$`, `^/match/<uuid>$`, `^/match/<uuid>/results$`, with tests for each and for `'/match/../debug'`, `'https://evil.example/match/<uuid>'` and `'/match/<uuid>/results?x=1'` (all null). Commit `feat: add challenge and match routes with inline settlement`.

- [ ] **Step 9: Smoke through the real function.** `pnpm dev:api:auth`; create two users with `createTestUser`, make them friends, and run the whole loop with `curl` (create, accept, start, a few actions, wait 10 s, `GET` as both). Paste the final `GET` JSON and both balances into the PR. This is the first run with the real 5 s window and the 3 s countdown.
- [ ] **Step 10: Closing routine.** Tick 3.5. Leave 3.8 unticked until PR 5. PR title `feat: Phase 3 PR 4, challenge and match API with inline settlement and pushes (please review: settlement)`.

---

## PR 5 · The sweep (task 3.6, rest of 3.8)

**Files:**
- Create: `supabase/tests/database/050_sweep.test.sql`, `supabase/migrations/0005_sweep.sql`
- Create: `supabase/functions/api/routes/internal.ts`, `integration/sweep.test.ts`
- Modify: `supabase/functions/_shared/env.ts` (+ `env.test.ts`), `api/deps.ts`, `testing/fakes.ts`, `app.ts`, `app.test.ts`, `contract.ts` (`SweepResponse`), `integration/ledger-invariant.test.ts` (close its open matches at the end)
- Modify: `README.md` or `docs/` runbook section "Scheduled sweep" (how to set the two secrets)

**Interfaces:** Consumes `trySettle` (PR 4), `refund_match` (PR 3). Produces `sweep_due`, `invoke_sweep`, `POST /api/internal/sweep`, `AppDeps.sweepSecret: string | null`, `ServerEnv.sweepSecret` (from `SWEEP_SECRET`).

### Steps

- [ ] **Step 1: Prove the extensions exist locally and in CI before writing anything else.** With `pnpm exec supabase db start` running: `psql "$(pnpm exec supabase status -o env | sed -n 's/^DB_URL=//p' | tr -d '"')" -c "select name, installed_version from pg_available_extensions where name in ('pg_cron', 'pg_net', 'supabase_vault')"`. All three must be listed. Read the docs for the pinned CLI (§0.8) and note the links in the PR: Supabase "Scheduling Edge Functions" (`cron.schedule`, `net.http_post`, Vault), `pg_cron` on Supabase, and the Vault guide. If `pg_cron` or `pg_net` cannot be created in the local image, stop and report: the fallback is to keep `sweep_due` and the route in this PR and move the `cron.schedule` call to a documented manual step (H3), and that changes this PR's accept criterion.

- [ ] **Step 2: Write `050_sweep.test.sql`** (`plan(20)`). Fixtures: alice, bob (friends), built with the 0004 functions; rows are back-dated by the test runner with `update`.
  1. a pending match whose `respond_by` is in the past: `sweep_due()` puts its id in `expired`; status `expired`; the challenger's stake is back.
  2. a pending match that is not due is untouched.
  3. `sweep_due(p_now => now() + interval '25 hours')` expires that one too (the test seam).
  4–6. an active match, both `waiting`, `play_by` in the past: both become `forfeited`; the id is in `settle`; the status is still `active` (the API settles or voids).
  7–9. an active match, alice `finished`, bob `waiting`, `play_by` in the past: bob `forfeited`, alice still `finished`, id in `settle`.
  10–12. an active match, alice `playing` with `deadline_at` in the past and score 3: alice `finished`, `finished_at = deadline_at`, score still 3; the id is **not** in `settle` while bob is `waiting` and `play_by` is in the future.
  13. a `playing` player whose deadline is in the future is untouched, even when `play_by` has passed (they started in time).
  14. an active match with both `finished` (an inline settle that never ran) is in `settle`.
  15. settled, void and declined matches are never returned.
  16. `p_limit => 1` returns at most one id per list.
  17. `sweep_due()` twice in a row: the second call expires nothing new.
  18. `service_role` can execute `sweep_due`; `authenticated` and `anon` cannot.
  19. `select count(*) from cron.job where jobname = 'versus-sweep'` is 1, with schedule `* * * * *`.
  20. `invoke_sweep()` with no Vault secrets set `lives_ok` and queues no request (`net.http_request_queue` count unchanged); `service_role` cannot execute it.

- [ ] **Step 3: Write `supabase/migrations/0005_sweep.sql`.**

```sql
-- 0005 · Phase 3: the time-based transitions and their schedule (ROADMAP §8 timers, task 3.6).
-- sweep_due() does everything time decides on its own: it expires unanswered challenges
-- (refund), ends rounds whose deadline passed (the score stands) and forfeits players who never
-- started before play_by. It returns the matches that are now ready to settle or void; the api
-- function decides those with game-core. pg_cron calls the api route every minute.

create function public.sweep_due(p_limit int default 200, p_now timestamptz default now())
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id      uuid;
  v_expired uuid[] := '{}';
  v_settle  uuid[];
  v_limit   int := least(greatest(coalesce(p_limit, 200), 1), 1000);
begin
  -- 1. Unanswered challenges: refund the challenger. skip locked: a response in flight wins.
  for v_id in
    select id from public.matches
    where status = 'pending' and respond_by < p_now
    order by respond_by limit v_limit
    for update skip locked
  loop
    if public.refund_match(v_id, 'expired') then v_expired := v_expired || v_id; end if;
  end loop;

  -- 2. Rounds whose deadline (round limit + grace) has passed: finished, the score stands.
  update public.match_players p set status = 'finished', finished_at = p.deadline_at
  from public.matches m
  where m.id = p.match_id and m.status = 'active'
    and p.status = 'playing' and p.deadline_at < p_now;

  -- 3. Players who never started within the 24 h to play: forfeited.
  update public.match_players p set status = 'forfeited', finished_at = p_now
  from public.matches m
  where m.id = p.match_id and m.status = 'active'
    and p.status = 'waiting' and m.play_by < p_now;

  -- 4. Active matches the rules can close now: someone forfeited, or nobody is left to play.
  --    This is decided by state, not by time, so it also finds a settle that failed earlier.
  select coalesce(array_agg(id), '{}') into v_settle from (
    select m.id from public.matches m
    where m.status = 'active'
      and (exists (select 1 from public.match_players p
                   where p.match_id = m.id and p.status = 'forfeited')
           or not exists (select 1 from public.match_players p
                          where p.match_id = m.id and p.status in ('waiting', 'playing')))
    order by m.play_by limit v_limit
  ) due;

  return jsonb_build_object('expired', to_jsonb(v_expired), 'settle', to_jsonb(v_settle));
end;
$$;

revoke execute on function public.sweep_due(int, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.sweep_due(int, timestamptz) to service_role;

-- ------------------------------------------------------------------ schedule

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Calls POST <api_url>/internal/sweep with the sweep secret. Both values live in Vault and are
-- set per environment by a person (see the README, "Scheduled sweep"). Without them this does
-- nothing, which is the state of every local, test and CI database.
create function public.invoke_sweep()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url    text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'api_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'sweep_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url || '/internal/sweep',
    headers := jsonb_build_object(
      'Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000);
end;
$$;
revoke execute on function public.invoke_sweep() from public, anon, authenticated, service_role;

select cron.schedule('versus-sweep', '* * * * *', $$select public.invoke_sweep()$$);
```

  Check against the docs read in Step 1: the schema `pg_net` installs its functions in (`net`), the argument names of `net.http_post`, and whether `create extension pg_cron` needs `with schema pg_catalog` on the pinned image. `cron.schedule` with an existing job name replaces the job, so `db reset` is safe.

- [ ] **Step 4: The route.** `ServerEnv.sweepSecret = get('SWEEP_SECRET') || null` (test in `env.test.ts`: unset → null; set → the value; an error message never contains it). `AppDeps.sweepSecret`. `routes/internal.ts`:

```ts
const BEARER = /^Bearer +(\S+)$/i;
const BATCH = 200;

/** Compares without stopping at the first different character. */
function sameSecret(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i % b.length];
  return diff === 0;
}

/** Only pg_cron calls this. A user token is not accepted, and with no secret set, nothing is. */
function requireSweepSecret(deps: AppDeps): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    const token = BEARER.exec(c.req.header('Authorization') ?? '')?.[1];
    if (!deps.sweepSecret || !token || !sameSecret(token, deps.sweepSecret)) {
      throw new ApiFailure('unauthorized');
    }
    await next();
  };
}

export function internalRoutes(deps: AppDeps) {
  return new Hono<ApiEnv>().post('/sweep', requireSweepSecret(deps), async (c) => {
    const due = (await rpc(deps, 'sweep_due', { p_limit: BATCH })) as { expired?: unknown; settle?: unknown };
    const expired = Array.isArray(due.expired) ? due.expired.length : 0;
    const ids = Array.isArray(due.settle) ? due.settle.filter((id) => typeof id === 'string') : [];
    const result: SweepResponse = { expired, settled: 0, voided: 0, failed: 0 };
    for (const id of ids) {
      try {
        const status = await trySettle(deps, id);
        if (status === 'settled') result.settled += 1;
        else if (status === 'void') result.voided += 1;
      } catch {
        // One broken match must not block the others. Ids only: no state in the logs.
        console.error('sweep: could not settle', id);
        result.failed += 1;
      }
    }
    return c.json<SweepResponse>(result);
  });
}
```

  Mount with `.route('/internal', internalRoutes(deps))`. The route-table test in `app.test.ts` already expects 401 without a valid bearer; add: a valid **user** token → 401; `sweepSecret: null` with any bearer → 401; the right secret → the handler runs (fake `rpc` returning `{ expired: [], settle: [] }` → 200 with zeros); one `trySettle` that throws → `failed: 1` and the next id is still processed.

- [ ] **Step 5: `integration/sweep.test.ts`** (the rest of 3.8). The app is built with `sweepSecret: 'test-sweep-secret'` and `FAST_GAMES`. Because the database is shared with other tests, each test loops "call `sweep_due` with a future `p_now` through `adminClient`, then `POST /api/internal/sweep`" until its own match has changed, at most 5 times.
  1. *expire* (**3.8**): a pending challenge; `rpc('sweep_due', { p_now: now + 25 h, p_limit: 1000 })` → the match is `expired`, the challenger has 1,000 again; `/respond` now → 409 `match_not_pending`.
  2. *forfeit past `play_by`*: a plays, b never starts; sweep at +25 h, then the route → `settled`, a wins by `forfeit`, a 1,040, a "settled" push to both.
  3. *nobody played*: sweep at +25 h, then the route → `void`, both at 1,000.
  4. *auto-finish past the deadline*: a starts, taps twice and never calls `GET`; b plays one tap and finishes; `sweep_due` at +1 min, then the route → a is `finished` with score 2 and wins.
  5. *the route is idempotent*: a second call reports `settled: 0` for these matches and moves no coins.
  6. *auth*: no header, a wrong secret, a real user token → 401; an app built with `sweepSecret: null` → 401 even with a bearer.
  7. `ledger_invariant()` = 0 at the end.

  Also in this step: `ledger-invariant.test.ts` closes what it opened when the run ends (cancel its pending matches; forfeit both players of its active ones and void them), with the same model checks, so a sweep in a later test does not have to work through hundreds of left-over matches.

- [ ] **Step 6: Try the schedule for real, locally.** `pnpm dev:api:auth`, set `SWEEP_SECRET` for the served function (`supabase/functions/.env`, git-ignored: the value is one you generate for this test, never committed), and in `psql`: `select vault.create_secret('http://kong:8000/functions/v1/api', 'api_url'); select vault.create_secret('<the same value>', 'sweep_secret');`. Create a challenge and back-date it (`update public.matches set respond_by = now() - interval '1 minute' …` as the `postgres` user). Within about a minute the match is `expired`; `select status, return_message from cron.job_run_details order by start_time desc limit 3` and `select status_code from net._http_response order by created desc limit 3` show the calls. If `kong:8000` does not resolve from the database container, find the right host with `docker network inspect` and record it in the README. Paste the three outputs into the PR. Afterwards `pnpm exec supabase db reset` clears the Vault secrets.
- [ ] **Step 7: Runbook.** README section "Scheduled sweep": what it does, the two Vault secrets and the function secret, the exact commands for local and hosted (H3), how to see whether it ran, and that the sweep is off wherever the secrets are missing.
- [ ] **Step 8: Closing routine.** Tick 3.6 and 3.8. PR title `feat: Phase 3 PR 5, the sweep and its pg_cron schedule (please review: settlement)`.

---

## PR 6 · App: Home, New Challenge, Challenge detail (task 3.7, first half)

**Files:**
- Create: `apps/mobile/src/lib/match-view.ts` + `match-view.test.ts`, `apps/mobile/src/api/matches.ts`, `apps/mobile/src/hooks/use-matches.ts`, `apps/mobile/src/hooks/use-games.ts`, `apps/mobile/src/hooks/use-ratings.ts`
- Create: `apps/mobile/src/components/match-row.tsx`, `stake-picker.tsx`
- Create: `apps/mobile/src/app/challenge/new.tsx`, `apps/mobile/src/app/challenge/[id].tsx`
- Create: `apps/mobile/src/games/registry.ts` (`dev_tap` with its name, `devOnly: true` and a stub `Renderer` that renders nothing; PR 7 replaces the stub)
- Modify: `apps/mobile/src/app/_layout.tsx` (the two routes inside the `hasProfile` guard), `(tabs)/_layout.tsx` (`useMatchesSync()`), `(tabs)/index.tsx` (Home), `(tabs)/friends.tsx` + `components/friend-row.tsx` ("Challenge" on a friend), `hooks/use-push-registration.ts` (open the new routes when a push is tapped)

**Interfaces:** Consumes the contract types, `get_my_match_views`, `get_match_view`, the `games` and `ratings` tables under RLS, `stakeGuardrail` and `settleAmounts` from `@versus/game-core`. Produces the app modules in "Shared interfaces" except the renderer, clock and queue.

### Steps

- [ ] **Step 1: Branch** from `main` (PR 4 merged). `pnpm dev:api:auth`. Read the docs (§0.8) and note the links: expo-router 58 dynamic routes and `router.push` with params; supabase-js 2.118 Postgres Changes without a filter (RLS decides which events arrive; `OR` filters do not exist); TanStack Query v5 `invalidateQueries`.

- [ ] **Step 2: Pure logic, tests first.** `src/lib/match-view.test.ts` builds views with a small `view(overrides)` factory:
  - `toMatchView`: maps every snake_case field of a real `match_view_for` result (paste one from PR 4's smoke test as the fixture); returns null for `null`, `{}` and a view with a wrong `status`.
  - `homeSections`: a pending match where I am the opponent → `incoming`; pending where I am the challenger → `waiting`; active with `me.status` `waiting` or `playing` → `yourTurn`; active with `me.status` `finished` → `waiting`; settled, void, declined, cancelled and expired → `recent`, newest first, at most 10; nothing appears twice; `incoming` is ordered by `respondBy` (soonest first).
  - `outcomeFor`: a settled 50-coin win → `{ kind: 'won', coinChange: 40, … }`; the loss → `−50`; a draw → `0`; void → `{ kind: 'void', coinChange: 0 }`; `ratingChange` = `ratingAfter − ratingBefore`, or null when either is null; a pending or active match → null. `coinChange` comes from the server's `result` (`winnerReceives − stake`), never from a calculation of the fee on the phone.

  Run `pnpm --filter @versus/mobile test`: fails. Implement. The module imports only types and `@versus/game-core`.

- [ ] **Step 3: Data layer.** `src/api/matches.ts`: `fetchMyMatches()` = `supabase.rpc('get_my_match_views', { p_limit: 50 })` mapped through `toMatchView`; `fetchChallenge(id)` = `supabase.rpc('get_match_view', { p_match_id: id })`; `createChallenge(body)`, `respondChallenge(id, body)`, `cancelChallenge(id)` through `apiPost`. `use-games.ts`: the enabled `games` rows, filtered by `CLIENT_GAMES` and, when `!__DEV__`, without `devOnly` games. `use-ratings.ts`: `useRatings(gameId, userIds)` reads `ratings` and fills in 1200 / 0 for a missing row. `use-matches.ts`: `useMatches()`; `useMatchesSync()` opens one channel `matches:<userId>` on `postgres_changes` (`event: '*'`, `table: 'matches'`, no filter) that invalidates `MATCHES_KEY`; it is mounted once in `(tabs)/_layout.tsx` next to `useWalletSync()`. Home also refetches on focus (the fallback when the socket is down). A mutation's success invalidates `MATCHES_KEY` and the wallet keys.

- [ ] **Step 4: Home** (`(tabs)/index.tsx`). `BalanceHeader`, a "New challenge" button (`testID="new-challenge"`), then the four sections from `homeSections`, each a list of `MatchRow` (opponent name from the profiles query, game name, stake, and a status line: "Wants to play · answer by <time>", "Your turn · play by <time>", "Waiting for @bob", "Won +40" / "Lost −50" / "Draw" / "Void" / "Declined" / "Cancelled" / "Expired"). Empty state: "No matches yet. Challenge a friend." Rows open `/challenge/<id>` (pending), `/match/<id>` (active, my turn), `/match/<id>/results` (anything closed, and active when I am done). Pull to refresh. Give the list `contentInsetAdjustmentBehavior="automatic"`.

- [ ] **Step 5: New Challenge** (`challenge/new.tsx`, optional param `friendId`). One screen, three steps kept in component state: **friend** (the accepted friends from `useFriends`; skipped when `friendId` is given), **game** (from `use-games`; with one game it is preselected), **stake** (`StakePicker`: − and + in steps of `ECONOMY.STAKE_STEP`, from the game's `min_stake` to `min(guardrail.maxStake, my balance rounded down to a multiple of 5)`; it starts at the minimum). Under the picker, plain facts only: "Pot 100 · fee 10 · winner receives 90" from `settleAmounts`, and, when the cap is below the game's maximum, why ("New players can stake up to 100 for their first 5 rated games"). No suggested stake, no "most popular" marker, no pre-selected higher amount (§3.16). The win chance and expected value arrive in task 7.4.
  Send → `createChallenge`. On `guardrail_confirmation_required`: an `Alert` with the underdog's win chance from `stakeGuardrail` ("This is a long shot: the lower-rated player wins about 15% of the time. Send anyway?") and "Send" resends with `confirmGuardrail: true` (task 7.2 replaces the alert with its screen). Other errors map to one line each: `insufficient_funds` "You don't have enough coins for this stake", `stake_over_limit`, `not_friends`, `game_not_available`. On success: `router.replace('/challenge/<id>')`.

- [ ] **Step 6: Challenge detail** (`challenge/[id].tsx`). Reads `get_match_view`. Pending and I am the opponent: who, game, stake, "Answer by <time>", **Accept** (`testID="challenge-accept"`) and **Decline**; accept handles `guardrail_confirmation_required` like Step 5, `insufficient_funds`, `challenge_expired`; on success `router.replace('/match/<id>')`. Pending and I am the challenger: "Waiting for @bob" and **Cancel challenge** (confirm first). Any other status: redirect to `/match/<id>` (active) or `/match/<id>/results`.

- [ ] **Step 7: Entry points.** A "Challenge" button on each friend row → `/challenge/new?friendId=<id>`. `use-push-registration.ts`: a tapped push opens the route `notificationRoute` returns (the allowlist from PR 4), and a push received while the app is open invalidates `MATCHES_KEY`.

- [ ] **Step 8: Verify on the iOS simulator** (Metro without `CI=1`), with a second user driven through the API (`createTestUser` + `curl`, as in Phase 1): send a challenge from the app and watch it move to "Waiting" on Home; have the second user challenge the simulator user and watch it appear under "Challenges for you" **without touching the phone** (Realtime); accept one, decline one, cancel one; check the balance after each. Screenshots: `3.7-ios-01-home-empty.png`, `-02-new-challenge-stake.png`, `-03-home-waiting.png`, `-04-incoming-live.png`, `-05-challenge-detail.png`.
- [ ] **Step 9: Closing routine.** 3.7 stays unticked until PR 7. PR title `feat: Phase 3 PR 6, Home, New Challenge and Challenge detail`.

---

## PR 7 · App: match screen, `dev_tap`, Results (task 3.7, second half)

**Files:**
- Create: `apps/mobile/src/lib/server-clock.ts` + test, `apps/mobile/src/lib/action-queue.ts` + test
- Create: `apps/mobile/src/hooks/use-match-round.ts`, `apps/mobile/src/games/dev-tap/dev-tap-game.tsx`
- Create: `apps/mobile/src/app/match/[id]/index.tsx`, `apps/mobile/src/app/match/[id]/results.tsx`
- Modify: `apps/mobile/src/games/registry.ts` (the `dev_tap` renderer), `apps/mobile/src/app/_layout.tsx` (the two routes), `apps/mobile/src/api/matches.ts` (`fetchMatch`, `startMatch`, `sendAction`, `forfeitMatch`), `hooks/use-matches.ts` (`useMatch`), `(tabs)/wallet.tsx` (history rows with a `matchId` open the results screen: Phase 2 D10), `src/lib/rules-content.ts` only if a rule's meaning changed

**Interfaces:** Consumes `StartMatchResponse`, `MatchActionResponse`, `MatchView`. Produces `GameRendererProps` and `CLIENT_GAMES` as in "Shared interfaces".

### Steps

- [ ] **Step 1: Branch** from `main` (PR 6 merged).

- [ ] **Step 2: Clock, test first.** `server-clock.test.ts`: `clockOffsetMs('2026-11-20T10:00:05.000Z', Date.parse('2026-11-20T10:00:00.000Z'))` is `5000`; `serverNowMs(5000, t)` is `t + 5000`; a phone 2 s ahead gives a negative offset; an unparsable date throws. The offset is measured once per `/start` response as `server time − (send time + receive time) / 2`, so half the round trip is not counted as clock difference: `clockOffsetMs` takes that midpoint as `localNowMs`.

- [ ] **Step 3: Action queue, test first.** `action-queue.test.ts`, with a fake `send` whose promises the test resolves by hand:
  - three `push` calls send `seq` 0, then 1, then 2, never two at once;
  - `onResult` is called once per answer, in order;
  - an answer with `finished: true` stops the queue (`onStop('finished')`), and later `push` calls send nothing;
  - `round_over` and `match_not_active` errors stop it with `onStop('round_over')` and drop what was queued;
  - `seq_conflict` stops it with `onStop('error')` (the screen then calls `/start` again to get the real `nextSeq`);
  - a network error retries the **same** `seq` once after 300 ms, then stops with `'error'`;
  - `idle()` resolves when nothing is queued or in flight;
  - at most 20 actions wait in the queue; further ones are dropped (a tap game can produce input faster than the network answers, D16).

- [ ] **Step 4: `use-match-round.ts`.** One hook that owns a round: calls `startMatch(id)` (safe to repeat, so a relaunch in the middle of a round resumes it), measures the clock offset, creates the action queue from `nextSeq`, and exposes `{ phase: 'loading' | 'countdown' | 'playing' | 'syncing' | 'done' | 'error', publicConfig, publicState, score, startsAtMs, endsAtMs, nowMs, act }`. `endsAtMs = startedAt + roundLimitMs`. When the server clock passes `endsAtMs`, or the queue stops with `finished` or `round_over`: phase `syncing`; wait for `queue.idle()`, then `fetchMatch(id)` (the `GET` that finishes and settles) every 700 ms, at most 10 times, until `me.status` is `finished`; then `done`. Timers use `setInterval` at 100 ms against `nowMs()`, never a count of ticks.

- [ ] **Step 5: `dev_tap` renderer.** `games/dev-tap/dev-tap-game.tsx`: a large round button (`testID="dev-tap-button"`, `accessibilityLabel="Tap"`), the count from the server's last answer, and the time left from `endsAtMs − nowMs()`. Each press calls `act({ type: 'tap' })`. The number shown is the server's count, so a player sees exactly what will be scored. Plain React Native views: no Skia until Darts. Register it in `CLIENT_GAMES.dev_tap` (`name: 'Tap Race'`, `devOnly: true`).

- [ ] **Step 6: Match screen** (`match/[id]/index.tsx`). From `useMatch(id)`:
  - pending → redirect to `/challenge/<id>`; closed, or active with `me.status` finished or forfeited → redirect to `/match/<id>/results`;
  - active and `me.status` `waiting`: the brief (opponent, game, stake, pot and what the winner receives, "Play by <time>", one line of how to play) and **Start** (`testID="match-start"`). The clock does not start before the press. Also **Forfeit** behind a confirmation ("You lose your 50-coin stake. Forfeit?");
  - after Start, or when `me.status` is already `playing`: `use-match-round`. `countdown` shows 3, 2, 1 from `startsAtMs − nowMs()`; `playing` renders the game's `Renderer` from `CLIENT_GAMES`; `syncing` shows "Checking your score…"; `done` → `router.replace('/match/<id>/results')`; `error` shows "Connection lost" with **Try again** (re-runs `/start`, which never restarts the clock);
  - leaving the screen mid-round asks for confirmation; the round keeps running on the server either way (say so in the dialog);
  - an unknown game id (an old build) shows "Update the app to play this game".

- [ ] **Step 7: Results** (`match/[id]/results.tsx`). From `useMatch(id)` and `outcomeFor`: active and I am done → "You scored 12. Waiting for @bob to play." (the opponent's score is not in the response, so it cannot be shown); settled → the headline (Won / Lost / Draw), both scores, the reason when it is not `score` ("Won on the tiebreak", "@bob forfeited"), coin change ("+40 coins" with "Pot 100 · fee 10"), rating change ("Rating 1200 → 1220"), **Rematch** (opens `/challenge/new?friendId=…` with nothing pre-filled but the friend) and **Done**; void → "Match void. Your 50 coins are back."; declined, cancelled, expired → one line each. The screen refetches when Realtime reports a change on the match (through `MATCHES_KEY`), so the waiting player sees the result arrive.

- [ ] **Step 8: Rules text.** Re-read `src/lib/rules-content.ts` against what the engine now does (forfeit ends the match at once; 3 s countdown; a round that runs out of time keeps its score). If a sentence is now wrong, fix it; if a rule's **meaning** changed, bump `RULES_VERSION` and note it in the PR. Expected: wording only, no bump.

- [ ] **Step 9: Verify on the iOS simulator**, second user through `curl`: (a) full 50-coin match, the simulator user taps, the second user plays 0 taps → Results shows Won, +40, 1200 → 1220; Wallet shows 1,040 and the rows "Stake locked −50", "Match won +90"; `select public.ledger_invariant()` → 0; `select balance from public.accounts where kind = 'house'` rose by 10. (b) the second user plays first: the brief shows no score for them. (c) kill the app during the round and reopen it: the round resumes with the right time left, or goes to "Checking your score…". (d) forfeit. (e) airplane mode during the round: "Connection lost", then **Try again** after reconnecting. Screenshots: `3.7-ios-06-match-brief.png`, `-07-countdown.png`, `-08-playing.png`, `-09-results-won.png`, `-10-results-waiting.png`, `-11-wallet-history.png`, plus the two query outputs in the PR.
- [ ] **Step 10: Closing routine.** Tick 3.7. The Phase 3 row stays ◐ until H5 (two phones). PR title `feat: Phase 3 PR 7, match screen, dev_tap and results`.

---

## PR 8 · Invites with a challenge attached (ROADMAP §8; optional in this phase, Q5)

Not needed for the phase accept. Build it last; if W3 runs out it moves to Phase 7 next to the fair-match UI. Before starting, add a short addendum to this plan with the exact SQL, because it replaces two Phase 1 functions.

**Scope:** `POST /api/invites` accepts optional `{ gameId, stake }` (validated like a challenge, except the guardrail, which cannot run without an opponent); `create_invite` stores them. `accept_invite` creates the friendship as today and then, if the invite carries a game and stake, calls `create_challenge(inviter, new friend, game, stake, 'invite')` inside a sub-block: on `insufficient_funds` (or a game since disabled) the friendship stands, no challenge is created, and the route pushes "Your invite was accepted, but you don't have enough coins for the challenge. Send it again." to the inviter. The stake is locked at accept, not when the link is made (§8). The newcomer cap applies: a stake above 100 on an invite is rejected at creation, because the invited player has no rated games. `AcceptInviteResponse` gains `matchId?: string`. App: on New Challenge's friend step, a row "Someone who isn't on Versus yet" continues to game and stake and ends in the share sheet; the invite screen shows "Accepting also starts a Tap Race challenge for 50 coins" before the person accepts.

**Tests:** pgTAP for both functions (friendship always; challenge only when affordable; nothing locked before accept); integration: accept with a challenge → friendship + pending match + inviter's stake locked + the normal "new challenge" push; inviter too poor → friendship only + the re-send push; an invite for a disabled game → rejected at creation.

---

## Human checkpoints

| # | When | Who | What |
|---|---|---|---|
| H0 | Before anything | A teammate, or Catcher's go-ahead | Approve this plan (§0.2), including D1–D18 and the open questions |
| H1 | PRs 2, 3 and 5 | A teammate, if one is available | Look at RLS, the settlement SQL and the sweep (requested, not required: §0.11) |
| H2 | Every PR | Catcher | Merge once CI is green |
| H3 | When the hosted `dev` project exists (Phase 0.4) | Catcher | `pnpm exec supabase db push`; `pnpm exec supabase functions deploy api`; check that `pg_cron` and `pg_net` are enabled; generate a sweep secret and set it twice: `pnpm exec supabase secrets set SWEEP_SECRET=…` and, in the SQL editor, `select vault.create_secret('https://<ref>.supabase.co/functions/v1/api', 'api_url'); select vault.create_secret('<the same value>', 'sweep_secret');`; check `cron.job_run_details` after two minutes; check that Realtime is on for `matches` |
| H4 | After PR 1 | Catcher | Tell Zach, Jackson and Arman about ADR 0004 (it changes how §8 and §10.2 read) and that Darts can start against `game-core` |
| H5 | When two iPhones, the Apple account and hosted `dev` exist | Two teammates | The phase accept: a 50-coin `dev_tap` match on two phones; record +40 / −50 / house +10, both ratings, `ledger_invariant()` = 0. Then set Phase 3 to ☑ |

No PR in this phase adds a native dependency, so nobody has to rebuild their dev build.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| A settlement bug pays the wrong player or pays twice | `settle_match` re-checks statuses, scores and the escrow amount (D8); idempotency keys `settle:<match>` and `refund:<match>`; pgTAP written first; the parallel-settle integration test; the randomized invariant test now runs lock, settle and refund |
| A match gets stuck `active` because an inline settle failed half-way | Settlement is decided from stored state, so anyone can retry it: the next `GET`, and the sweep every minute (step 4 of `sweep_due`) |
| The SQL in this plan has not been run | Every migration step is preceded by its tests and followed by "run until green"; where a test and the SQL disagree, §8 decides, and the PR says which was wrong |
| `pg_cron` / `pg_net` / Vault are missing from the local or CI image | PR 5 Step 1 checks before any code is written, with a stated fallback |
| The sweep secret leaks | It can only trigger a sweep, which is harmless to repeat. Rotate by setting both copies again |
| Latency eats into a 5 s round | The 3 s lead-in (D5) and the measured clock offset; `dev_tap` is the worst case and is dev-only; later games send few actions |
| A modified client sends taps from a script | Accepted for `dev_tap` (dev builds only). The 40 ms rule caps it at 125 taps. Real games get integrity flags in Phases 4 and 9 |
| Two requests for the same player race | `record_action` locks the player row and checks `seq`; the loser gets 409 `seq_conflict` and the app re-syncs with `/start` |
| Two settles for one player in the same game race on the rating | `rating_stale` and up to three attempts (D9); unit-tested with a scripted fake |
| The opponent's score leaks before the viewer has played | It exists only in `match_players` (no client access) until settle; the view redacts it; tests in pgTAP 032 and `matches.test.ts` 2; the `matches` row is not written during play, so Realtime carries nothing |
| The shared test database makes sweep tests flaky | State-based settle list, the retry loop in the sweep tests, and the invariant test now closes its matches |
| Someone merges `demo/mvp` | Its `0003_matches.sql` collides with `0003_matches_ratings.sql` on every table name, on purpose; `CLAUDE.md` says not to |
| The plan is large for two weeks | PRs 1 and 2 run in parallel; PR 8 is optional; the cut order inside the phase is PR 8, then the "accepted" push, then Home's "recent" section |

## Open questions for the team (defaults apply until someone says otherwise)

| # | Question | Default |
|---|---|---|
| Q1 | ROADMAP disagrees with itself: §10.2-A says `dev_tap` is unrated; the Phase 3 accept line says ratings update after a `dev_tap` match. Which one? | Rated (D7). If the team prefers unrated, flip `rated` to `false`; the rating path stays tested through the injected registry, and the accept line loses "ratings update" until Darts |
| Q2 | Should the person being challenged also have to confirm a 300-point gap (D10)? | Yes |
| Q3 | Is a 3 s countdown before every async round right (D5)? Trivia already has its own 3 s first reveal (§9.3), so Phase 5 must pick one | Yes for the engine; Phase 5 decides for Trivia |
| Q4 | Send a push when a challenge is accepted (D15)? And when one is declined or expires? | Accepted: yes. Declined and expired: no (Home shows them) |
| Q5 | Build invites with a challenge attached (PR 8) in this phase? | Only if PR 7 is merged by Nov 22; otherwise in Phase 7 |
| Q6 | May a player have several open challenges with the same friend and game? | Yes. Each one locks its own stake, so the balance is the limit |
| Q7 | Should `dev_tap` be refused by the server outside dev (`games.dev_only`)? Today only the app hides it | No server check in Phase 3. The `demo` project (task 9.6) sets `enabled = false` for it if the team wants |
| Q8 | Should removing a friend cancel their pending challenges? | No. The challenge can still be accepted, declined or left to expire |
| Q9 | Should a forfeit win count for rating like any other win? | Yes (Elo score 1 / 0) |

## Deliberate deviations from ROADMAP (for the reviewers; ADR 0004 records the starred ones)

- ★ **Migration numbers** (D1): `0004_match_functions.sql` and `0005_sweep.sql` are new; §7's `0004_content.sql` and `0005_quickmatch.sql` become `0006` and `0007`. `CLAUDE.md` ("migrations/0001…0005") and §6/§7 are updated in PR 1.
- ★ **A 3 s countdown before every round** (D5) is new in §8's timer table.
- ★ **A forfeit ends the match at once** (D6): §8's settlement table says "One finished, other forfeited"; the state diagram says "exactly one forfeited". This plan follows the diagram.
- ★ **`dev_tap` is rated** (D7), against §10.2-A and `CLAUDE.md`'s key numbers.
- ★ **The sweep uses its own secret**, not the service key (D11); §5 says "`pg_cron` (service key)".
- **`get_match_view` has two companions** (D3): `match_view_for(match, user)` for the server and `get_my_match_views(limit)` for Home. The view has no `state`.
- **Functions beyond §7's table:** `create_challenge`, `respond_challenge`, `cancel_challenge`, `match_player_context`, `start_round`, `record_action`, `finish_round`, `forfeit_player`, `settle_context`, `sweep_due`, `invoke_sweep`, `stake_refund_entries`. `lock_stake` is not executable by `service_role` (D2).
- **`settle_match` checks more than §7 asks** (D8) and can raise `rating_stale` (D9).
- **Indexes, check constraints and an append-only trigger beyond §7** on the match tables. None changes a table's shape.
- **Games rows are seeded in the migration**, not `seed.sql`.
- **Non-participants get 404** (D14), not the 409/422 of §9.6.
- **Error for an oversized body is 413**, as since Phase 1; §9.6 lists it under 409/422.
- **Four pushes** (D15); §2 lists three.
- **`GET /api/matches/:id` writes** (it may finish a round and settle, D4).
- **`AppDeps` gains `games`, `roundLeadMs`, `sweepSecret`** as test seams (D13).
- **Live mode is untouched:** `play_mode` is always `async`; `/matches/:id/ready` and `live_start_at` arrive in Phase 5.
- **Android is not part of any acceptance step** (iOS only, 2026-11-10). The phase accept needs two iPhones.

## References (check them for the pinned versions before use, §0.8)

- Supabase, scheduling Edge Functions with `pg_cron` and `pg_net`: <https://supabase.com/docs/guides/functions/schedule-functions>
- Supabase Vault: <https://supabase.com/docs/guides/database/vault>
- Supabase Realtime, Postgres Changes (RLS per event, filters, no `OR`): <https://supabase.com/docs/guides/realtime/postgres-changes>
- Supabase database functions and `SECURITY DEFINER`: <https://supabase.com/docs/guides/database/functions>
- Postgres explicit row locks (`FOR UPDATE`, `FOR SHARE`, `SKIP LOCKED`): <https://www.postgresql.org/docs/17/explicit-locking.html>
- pgTAP: <https://pgtap.org/documentation.html>
- Hono routing: <https://hono.dev/docs/api/routing>
- Expo Router dynamic routes: <https://docs.expo.dev/router/basics/notation/>
- TanStack Query v5 `QueryClient`: <https://tanstack.com/query/v5/docs/reference/QueryClient>
