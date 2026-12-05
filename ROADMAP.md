# Versus Minigames — V1 Project Framework & Implementation Roadmap

> **For Claude (and any agentic worker):** This file is the source of truth for V1. Read §0–§10 in full before writing code, then work through §11 phase by phase. Steps use checkbox (`- [ ]`) syntax; tick them as they are finished. Before starting each phase, write a detailed task-level plan for it in `docs/plans/` (use the `writing-plans` skill if it is available) and get a teammate to approve it.

**Goal:** Ship V1 of Versus Minigames for the Fall 2026 Artificial Intelligence class: a friends-only mobile app where two players stake the same amount of **virtual coins** on a short head-to-head skill game, the **server verifies every score**, and the winner's wallet receives the pot minus a 10% platform fee.

**Architecture:** An Expo (React Native, TypeScript) client renders games with Skia and sends only player **inputs** to a single Supabase Edge Function API. A shared, pure-TypeScript `game-core` package runs the same rules on the server (authoritative) and on the phone (practice bot, aim previews). Postgres holds profiles, a double-entry coin ledger, matches and ratings behind row-level security; every coin movement happens inside one SQL function call, in one transaction.

**Tech stack:** TypeScript · Expo + Expo Router · React Native Skia + Reanimated + Gesture Handler · Matter.js (pool) · Supabase (Postgres, Auth, Realtime, Edge Functions, pg_cron) · Vitest / pgTAP / Deno test / Maestro · GitHub Actions + EAS · Sentry · Claude Code, Cursor, GitHub Copilot Pro.

**Spec:** the class pitch deck ("Versus Minigames", Zach · Catcher · Jackson · Arman). Save it as `docs/spec/versus-minigames-deck.pdf`. This roadmap implements the deck's **"V1 · This class"** column only; V2–V4 are listed in §2 as out of scope.

**Course reference:** the team's CIS 370 Exam 2 cheat sheet (Lec 05–08 + AIMA Ch 13). It is course study material and is not kept in the repository (removed on 2026-12-05). §10.3–§10.5 map its concepts onto the project.

## Status

| Phase | Name | Target week | Status | Owner |
|---|---|---|---|---|
| 0 | Foundations | W1 | ◐ In progress | |
| 1 | Accounts & social graph | W1–W2 | ◐ In progress | |
| 2 | Coin wallet & ledger | W2 | ☑ Done | |
| 3 | Match engine (with `dev_tap`) | W2–W3 | ◐ In progress | |
| 4 | Darts + Darts Bot (AI opponent) | W3 | ◐ In progress | |
| 5 | Trivia + AI content pipeline + Live mode | W4 | ☐ Not started | |
| 6 | Word Race | W4 | ◐ In progress | |
| 7 | Ratings, guardrails, friends quick-match | W5 | ☐ Not started | |
| 8 | Pool (4th game, stretch) | W5–W6 | ☐ Not started | |
| 9 | Hardening, AI assets, release, demo | W6 | ☐ Not started | |

Status values: ☐ Not started · ◐ In progress · ☑ Done · ✂ Cut.

---

## 0. How to work on this project (working agreement for Claude)

1. **Scope.** Build only what §2 marks as in scope. If a request would add anything from the out-of-scope list, say so and ask before doing it.
2. **Plan, then build.** At the start of each phase, write `docs/plans/phase-<n>-<slug>.md` with exact files, interfaces, tests and steps. Wait for a teammate's approval, then execute task by task.
3. **Tests first** for everything in `packages/game-core` and for every SQL function that moves coins.
4. **The global constraints in §3 are non-negotiable.** If a task seems to need an exception, stop and ask.
5. **Locked decisions** (the stack in §4, the schema shape in §7, the economy and match rules in §8) change only through an ADR in `docs/decisions/` that a human approved.
6. **After every task:** run `pnpm lint && pnpm typecheck && pnpm test` (plus `supabase test db` if SQL changed), tick the box in §11, append a `PROMPT_LOG.md` entry (Appendix B), and commit with a Conventional Commit message (`feat:`, `fix:`, `test:`, `chore:`).
7. **Evidence before "done".** When reporting a task complete, include the test output, or a screenshot for UI work.
8. **Check the docs, not memory, for library APIs.** Expo, Supabase, Skia and Reanimated change often. Pin versions in Phase 0 (ADR 0002) and consult the official docs for those versions.
9. **Small files with clear homes.** Game-specific code lives in that game's folder on both client and server; shared rules live in `game-core`.
10. **No secrets in git.** Use `.env.local` for the app and `supabase secrets` for functions. The service-role key never ships in the app.
11. **Review is optional.** `main` requires a PR and green CI (`js`, `functions`, `db`). A teammate's approval is not required to merge (changed by Catcher on 2026-11-10; before that it was one review, and two for the ledger, settlement or RLS). For a PR that touches the ledger, settlement or RLS, ask a teammate to look at it; the request does not block the merge.
12. **Write up each course-concept feature.** When a §10.4 feature lands, add a short `docs/ai/<topic>.md`: the concept and lecture, how we applied it, and measured results. The class presentation is built from these.

**Naming conventions:** game ids are snake_case (`word_race`); folders are kebab-case (`word-race/`); SQL is snake_case; TypeScript is camelCase; React components are PascalCase.

---

## 1. Product in one page

**Pitch:** GamePigeon, but the winner takes the pot. Head-to-head mobile mini-games: loser pays, winner cashes out. In V1 the "cash" is virtual coins with no cash value.

**Core loop (from the deck):**

1. **Pick a game.** Darts, trivia, word race, pool. Rounds take under two minutes.
2. **Set the stake.** Both players lock the same amount into escrow before the round starts.
3. **Play.** Real-time (live) or turn-based (async), with the score computed on the server, not the phone.
4. **Payout.** The winner's wallet gets the pot minus a 10% platform fee.

**V1 player journeys:**

| # | Journey | Summary |
|---|---|---|
| J1 | Onboard | Install from TestFlight or an internal build → sign in with an emailed code → pick a username → receive 1,000 starter coins → read and accept the rules. |
| J2 | Add a friend | Send an invite link to a contact through the system share sheet, or search by username. |
| J3 | Challenge | Pick a friend (sorted by how fair the match is) → pick a game → pick a stake (shown with your win chance and expected coin result) → send. The friend gets a push notification and accepts; both stakes lock. |
| J4 | Play | Both players play the **same seeded round**: async (any time within 24 h) or live (synchronized start, opponent's score visible as it changes). |
| J5 | Results | Winner, both scores, coin change and rating change; the entry also appears in wallet history. |
| J6 | Practice | Darts against the AI bot at a chosen level. No coins, no rating. |
| J7 | Quick match | Join a queue for a game and stake; get paired with the closest-rated friend who is also queued. |

---

## 2. V1 scope

### In scope: must ship

- [ ] Email-code sign-in, username, profile
- [ ] Friends: request/accept by username, plus invite links shared to phone contacts (deep links)
- [ ] Virtual coin wallet: starter grant, low-balance refill, history; double-entry ledger
- [ ] Challenge flow: create → accept/decline → escrow → play → settle (10% fee) → ratings update
- [ ] Server-authoritative scoring for every game, from the first game onward
- [ ] Three games: **Darts**, **Trivia**, **Word Race**
- [ ] Elo-style rating per game, a stake guardrail for mismatched players, and opponent suggestions sorted by fairness
- [ ] One AI opponent: the **Darts Bot** in practice mode, with 5 levels calibrated to Elo
- [ ] Course-concept features from CIS 370 Lec 05–08 (§10.4): expected-value stake display, simulated-annealing Word Race boards, CSP-based trivia selection, optimizer's-curse-safe Darts Bot estimates
- [ ] Live mode (real-time) for Trivia
- [ ] In-app rules page (matching, fee, ties, forfeits), versioned
- [ ] Push notifications: challenge received, opponent finished, match settled
- [ ] Prompt log, ADRs and AI-disclosure PR template
- [ ] AI-generated icons, sound effects and copy (Phase 9.2)
- [ ] CI, EAS builds, TestFlight/internal distribution, Sentry

### Should ship (if on schedule)

- [ ] Fourth game: **Pool** (Speed Pool format), Phase 8
- [ ] Friends quick-match queue, Phase 7.3
- [ ] Live mode for Word Race
- [ ] Rule-based integrity flags (impossible scores, bot-like timing), Phase 9.1
- [ ] Naive Bayes suspicion score over those flags (§10.4-D), Phase 9.1
- [ ] "Bot's brain" heatmap overlay in darts practice

### Out of scope for V1 (V2–V4): do not build

- Real money in any form: Stripe, deposits, payouts, coin purchases, cash-out, coin transfers between users
- ID and age verification, geofencing
- Matchmaking with strangers (non-friends), tournaments, leaderboards, group pots
- Anomaly-detection or ML anti-cheat models (V1 uses rule-based flags only)
- SDK for third-party games, AI-generated game variants, adaptive difficulty
- AI opponents for games other than darts (the planned V2+ pool bot design is in §10.5)
- Stake recommendations of any kind (the app shows expected value; it never suggests betting more)
- Chat, public App Store/Play Store release, web app

### Cut order if the demo date gets close

1. Pool (Phase 8) → show it as a V2 preview instead
2. Friends quick-match queue (7.3); keep the guardrail and opponent suggestions
3. Live mode for Word Race; keep live Trivia
4. "Bot's brain" heatmap overlay
5. Integrity flags and the suspicion score, beyond the server-side validation that every action already gets

**Never cut:** server-side verification, ledger integrity, the rules screen, the prompt log, three games, Elo + guardrail, the Darts Bot.

---

## 3. Global constraints

Every task implicitly includes these.

1. **No real money in V1.** Coins cannot be bought, cashed out or sent to another user, and have no cash value. No Stripe SDK, keys or code in the repo. The ledger is designed so V2 can add a funding source later.
2. **Server-authoritative.** The phone sends inputs (aim, release time, answer choice, word). The server computes every outcome and score. No API accepts a score from a client.
3. **Skill only.** No outcome randomness that one player gets and the other doesn't. Every seeded element (sway pattern, question set and order, letter grid, pool rack) is identical for both players in a match.
4. **Equal stakes, locked before play.** Both stakes sit in the match's escrow account before either player can start.
5. **Fee.** `fee = floor(pot × 10%)`, paid to the house account. Winner receives `pot − fee`. Draws refund both stakes in full with no fee.
6. **Money writes only on the server.** Clients have no INSERT/UPDATE/DELETE on `accounts`, `ledger_*`, `matches`, `match_players`, `match_actions`, `match_secrets` or `ratings`. RLS is enabled on every table.
7. **Ledger integrity.** Append-only, double-entry; each transaction's entries sum to 0; user and escrow balances are never negative; all balances across all accounts sum to 0.
8. **`game-core` is pure and deterministic.** No React, no Supabase, no `Math.random`, no `Date.now`. Given the same seed, content and inputs, it returns the same result.
9. **Rounds take two minutes or less** of play time.
10. **Hidden information stays on the server.** Seeds, trivia answers and word lists live in `match_secrets` and content tables that clients cannot read. A player's round content is revealed only when that player starts their clock.
11. **Opponent score is hidden in async mode** until the viewer has finished their own round (or the match is settled).
12. **Distribution is limited to dev builds, TestFlight internal testing and EAS internal distribution.** No public store listing in V1.
13. **Every AI-assisted change gets a `PROMPT_LOG.md` entry.**
14. **TypeScript `strict: true` everywhere**; no `any` in `game-core`.
15. **Every match stores `rules_version`**, and the in-app rules page shows the current version.
16. **Expected-value numbers are informational.** The app shows win chance and expected coin result; it never recommends a stake or nudges toward a bigger one.

---

## 4. Tech stack (locked)

| Layer | Choice | Notes |
|---|---|---|
| AI coding | Claude Code, Cursor, GitHub Copilot Pro | Copilot Pro via the GitHub Student Developer Pack |
| Language | TypeScript (strict) | App, `game-core`, Edge Functions, scripts |
| Monorepo | pnpm workspaces | `.npmrc`: `node-linker=hoisted` (most reliable with React Native/Metro) |
| Mobile app | Expo (latest stable SDK at kickoff), Expo Router, `expo-dev-client` | Use development builds from day one; Expo Go lacks some native modules we need (push) |
| Server state | TanStack Query | Cache + refetch for matches, wallet, friends |
| Local state | Zustand | In-game UI state |
| Rendering | `@shopify/react-native-skia`, `react-native-reanimated`, `react-native-gesture-handler` | 2D canvas for all games |
| Physics | `matter-js` | Pool only, run on the server (see §9.5) |
| Backend | Supabase: Postgres, Auth (email OTP), Realtime, Edge Functions (Deno), `pg_cron` + `pg_net` | One Edge Function named `api` with a Hono router |
| Testing | Vitest (`game-core`), pgTAP via `supabase test db` (SQL), `deno test` (API), Maestro (mobile E2E) | |
| CI/CD | GitHub Actions, EAS Build, EAS Submit → TestFlight, EAS Update | |
| Monitoring | Sentry (`@sentry/react-native`) | Free via the Student Pack |
| Dev environment | GitHub Codespaces devcontainer | Node LTS, pnpm, Deno, Supabase CLI, Docker-in-Docker |
| Domain | Namecheap domain (Student Pack) | Landing page + universal/app links for invites |
| **Not in V1** | Stripe, DigitalOcean game server, MongoDB Atlas, Heroku | Revisit only via ADR |

**Environments:**

| Env | What | Used for |
|---|---|---|
| `local` | `supabase start` in Docker | Tests, CI, solo backend work |
| `dev` | Hosted Supabase project | Team testing on real phones |
| `demo` | Hosted Supabase project | Clean data for demo week; created in Phase 9 |

---

## 5. Architecture

```mermaid
flowchart LR
  subgraph Phone["Expo app (iOS + Android)"]
    UI["Screens · Expo Router"]
    R["Game renderers · Skia"]
    GCc["game-core<br/>(practice bot, previews)"]
  end
  subgraph SB["Supabase"]
    AUTH["Auth (email OTP)"]
    API["Edge Function: api<br/>(Hono router)"]
    GCs["game-core<br/>(authoritative rules)"]
    DB[("Postgres + RLS<br/>ledger · matches · ratings")]
    RT["Realtime"]
    CRON["pg_cron → /internal/sweep"]
  end
  UI -->|"commands (inputs only)"| API
  API --> GCs
  API -->|"SQL functions, one transaction"| DB
  UI -->|"reads under RLS"| DB
  DB -->|"row changes"| RT
  API -->|"live broadcasts"| RT
  RT --> UI
  CRON --> API
  UI --> AUTH
  R --- GCc
```

**Three paths:**

- **Write path:** every mutation goes through `api`. The function verifies the user's JWT, loads state with the service-role client, runs `game-core`, and calls a SQL function that writes everything (ledger, match, ratings) in one transaction.
- **Read path:** the app reads its own rows directly with `supabase-js` under RLS (friends, wallet, match list). Match detail goes through `get_match_view()` so the opponent's score can be redacted.
- **Live path:** the app subscribes to Postgres Changes on `matches` (status updates; RLS applies) and to a private Realtime Broadcast channel `live:<matchId>` that only `api` writes to.

### API routes (single `api` Edge Function)

| Route | Caller | Does |
|---|---|---|
| `GET /health` | anyone | Returns API + `game-core` version |
| `POST /profile/claim` | user | Creates profile (username), user account, 1,000-coin starter grant |
| `POST /friends/request` · `/friends/respond` · `/friends/remove` | user | Friend graph changes |
| `POST /invites` | user | Creates an invite code (optionally with game + stake) → returns URL |
| `POST /invites/accept` | user | Creates friendship; creates the attached challenge if any |
| `POST /wallet/refill` | user | Calls `claim_refill()` |
| `POST /challenges` | user | Validates friend, game, stake, balance and guardrail; locks challenger stake; pushes |
| `POST /challenges/:id/respond` | opponent | Accept: lock stake, generate seed + config, `active`. Decline: refund |
| `POST /challenges/:id/cancel` | challenger | Refund while `pending` |
| `GET /matches/:id` | participant | `get_match_view()` (redacted) |
| `POST /matches/:id/start` | participant | Starts this player's clock; returns public config, initial public state, `serverNow`, `deadlineAt` |
| `POST /matches/:id/action` | participant | `{ seq, action }` → `{ outcome, publicState, score, finished }`; settles if both are done |
| `POST /matches/:id/ready` | participant | Live mode: when both are ready, sets `live_start_at = now + 3 s` |
| `POST /matches/:id/forfeit` | participant | Forfeits this player |
| `POST /quickmatch/join` · `/poll` · `/leave` | user | Friends quick-match queue (Phase 7) |
| `POST /internal/sweep` | `pg_cron` (sweep secret, ADR 0004) | Expire pending, auto-finish past deadline, forfeit past `play_by`, settle, void |

Push tokens are written directly by the app into `push_tokens` (own rows only, via RLS).

---

## 6. Repository layout

```
versus-minigames/
├─ ROADMAP.md                    ← this file
├─ CLAUDE.md                     ← short pointer to ROADMAP.md (Appendix E)
├─ PROMPT_LOG.md                 ← what the AI did vs. what we fixed (Appendix B)
├─ docs/
│  ├─ spec/versus-minigames-deck.pdf
│  ├─ decisions/                 ← ADRs: 0001-shared-code.md, 0002-versions.md, …
│  ├─ plans/                     ← one detailed plan per phase
│  ├─ ai/                        ← darts-bot-calibration.md, trivia-pipeline.md, trivia-csp.md,
│  │                               word-board-search.md, expected-value.md, integrity-suspicion.md
│  └─ demo-script.md
├─ apps/
│  └─ mobile/
│     ├─ app/                    ← Expo Router routes
│     │  ├─ (auth)/sign-in.tsx, verify.tsx, onboarding.tsx
│     │  ├─ (tabs)/index.tsx (Home), friends.tsx, wallet.tsx, profile.tsx
│     │  ├─ challenge/new.tsx, challenge/[id].tsx
│     │  ├─ match/[id].tsx, match/[id]/results.tsx
│     │  ├─ practice/darts.tsx
│     │  ├─ i/[code].tsx         ← invite deep link
│     │  └─ rules.tsx
│     ├─ src/
│     │  ├─ api/                 ← typed client for the `api` routes
│     │  ├─ games/               ← one folder per game: renderer + input + registry entry
│     │  │  ├─ registry.ts
│     │  │  ├─ dev-tap/  darts/  trivia/  word-race/  pool/
│     │  ├─ components/  hooks/  stores/  lib/ (supabase, sentry, push, deep-links)
│     └─ assets/  (icons, sfx) + ATTRIBUTION.md
├─ packages/
│  └─ game-core/
│     ├─ src/
│     │  ├─ index.ts  types.ts  config.ts  rng.ts  economy.ts  elo.ts  guardrail.ts
│     │  ├─ games/
│     │  │  ├─ dev-tap/  darts/  pool/
│     │  │  ├─ trivia/           ← module + select-csp.ts (§10.4-C)
│     │  │  └─ word-race/        ← module + solver.ts (trie DFS)
│     │  ├─ integrity/
│     │  │  └─ suspicion.ts      ← naive Bayes score (§10.4-D)
│     │  └─ ai/
│     │     ├─ darts-bot.ts
│     │     └─ heatmaps/         ← precomputed expected-score maps per bot level
│     └─ test/
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/                ← 0001_… SQL files (see §7)
│  ├─ seed.sql                   ← games rows, dev users, approved content
│  ├─ tests/                     ← pgTAP
│  └─ functions/
│     ├─ _shared/                ← auth, db clients, errors, push, game-core bridge
│     └─ api/                    ← index.ts (Hono) + routes/*.ts + tests
├─ scripts/
│  ├─ generate-trivia.ts         ← LLM → content/trivia/pending/*.json
│  ├─ review-trivia.ts           ← human approve/edit/reject CLI
│  ├─ build-word-boards.ts       ← simulated annealing + solver → word_race_boards seed
│  ├─ build-bot-heatmaps.ts      ← two-stage estimates (§10.4-E)
│  ├─ calibrate-darts-bot.ts
│  ├─ simulate-cheaters.ts       ← fake cheaters for suspicion-score likelihoods
│  ├─ integrity-report.ts        ← matches above the review threshold
│  ├─ tamper-test.ts             ← forged-request suite (§12)
│  └─ void-match.ts              ← admin: void + refund
├─ content/                      ← trivia/{pending,approved}, wordlists/
├─ web/                          ← landing page, apple-app-site-association, assetlinks.json
├─ .devcontainer/
└─ .github/ (workflows/ci.yml, workflows/eas.yml, pull_request_template.md)
```

---

## 7. Data model

Migrations live in `supabase/migrations/`, numbered in build order (the phase that adds each file is noted). Shape is locked (§0.5); column details can be refined in the phase plan.

```sql
-- 0001_games_profiles_social.sql  (Phase 1)
create table games (
  id             text primary key,          -- 'dev_tap' | 'darts' | 'trivia' | 'word_race' | 'pool'
  name           text not null,
  enabled        boolean not null default false,
  dev_only       boolean not null default false,
  supports_live  boolean not null default false,
  rules_version  int  not null default 1,
  min_stake      int  not null default 10,
  max_stake      int  not null default 500
);

create table profiles (
  id                     uuid primary key references auth.users(id) on delete cascade,
  username               text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name           text not null check (char_length(display_name) between 1 and 40),
  avatar_url             text,
  rules_accepted_version int,
  created_at             timestamptz not null default now()
);

create table friendships (
  user_a       uuid not null references profiles(id) on delete cascade,
  user_b       uuid not null references profiles(id) on delete cascade,
  requested_by uuid not null references profiles(id),
  status       text not null check (status in ('pending','accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (user_a, user_b),
  check (user_a < user_b)                   -- one row per pair, canonical order
);

create table invites (
  code        text primary key,             -- 8+ chars, unguessable
  inviter_id  uuid not null references profiles(id) on delete cascade,
  game_id     text references games(id),    -- optional challenge attached to the link
  stake       int,
  expires_at  timestamptz not null,
  used_by     uuid references profiles(id),
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table push_tokens (
  user_id    uuid not null references profiles(id) on delete cascade,
  token      text not null,
  platform   text not null check (platform in ('ios','android')),
  updated_at timestamptz not null default now(),
  primary key (user_id, token)
);

-- 0002_wallet_ledger.sql  (Phase 2)
create table accounts (
  id        bigint generated always as identity primary key,
  kind      text not null check (kind in ('user','escrow','house','mint')),
  user_id   uuid unique references profiles(id),
  match_id  uuid unique,                    -- FK to matches added in 0003
  balance   bigint not null default 0,
  check (kind = 'mint' or balance >= 0),    -- only the mint (coin source) goes negative
  check ((kind = 'user')   = (user_id  is not null)),
  check ((kind = 'escrow') = (match_id is not null))
);

create table ledger_txns (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('grant','refill','stake_lock','settle','refund')),
  match_id        uuid,                     -- FK to matches added in 0003
  idempotency_key text not null unique,     -- e.g. 'stake_lock:<match_id>:<user_id>'
  created_at      timestamptz not null default now()
);

create table ledger_entries (
  id          bigint generated always as identity primary key,
  txn_id      bigint not null references ledger_txns(id),
  account_id  bigint not null references accounts(id),
  amount      bigint not null check (amount <> 0)
);
-- Entries of one txn sum to 0 (checked in post_txn and by a deferred constraint trigger).
-- ledger_txns and ledger_entries are append-only: UPDATE/DELETE triggers raise.
-- accounts.balance changes only inside post_txn().

-- 0003_matches_ratings.sql  (Phase 3)
create table matches (
  id             uuid primary key default gen_random_uuid(),
  game_id        text not null references games(id),
  origin         text not null check (origin in ('challenge','invite','quickmatch')),
  play_mode      text not null default 'async' check (play_mode in ('async','live')),
  status         text not null check (status in
                   ('pending','declined','cancelled','expired','active','settled','void')),
  challenger_id  uuid not null references profiles(id),
  opponent_id    uuid not null references profiles(id),
  stake          int  not null check (stake > 0 and stake % 5 = 0),
  rules_version  int  not null,
  respond_by     timestamptz not null,
  play_by        timestamptz,               -- set on accept
  live_start_at  timestamptz,               -- live mode only
  winner_id      uuid references profiles(id),  -- null while unsettled; null + settled = draw
  result         jsonb,                     -- scores + tiebreak detail, written at settle
  created_at     timestamptz not null default now(),
  responded_at   timestamptz,
  settled_at     timestamptz,
  check (challenger_id <> opponent_id)
);

create table match_secrets (                -- no client access at all
  match_id  uuid primary key references matches(id) on delete cascade,
  seed      text not null,
  config    jsonb not null                  -- full round config incl. answers / word lists
);

create table match_players (
  match_id      uuid not null references matches(id) on delete cascade,
  user_id       uuid not null references profiles(id),
  status        text not null default 'waiting'
                  check (status in ('waiting','playing','finished','forfeited')),
  started_at    timestamptz,
  deadline_at   timestamptz,                -- started_at + round limit + grace
  finished_at   timestamptz,
  next_seq      int  not null default 0,
  state         jsonb,                      -- server copy of this player's game state
  score         int,
  rating_before int,
  rating_after  int,
  primary key (match_id, user_id)
);

create table match_actions (                -- append-only input log
  match_id    uuid not null,
  user_id     uuid not null,
  seq         int  not null,
  action      jsonb not null,
  outcome     jsonb not null,
  elapsed_ms  int  not null,                -- server-measured since started_at
  received_at timestamptz not null default now(),
  primary key (match_id, user_id, seq),
  foreign key (match_id, user_id) references match_players(match_id, user_id)
);

create table ratings (
  user_id     uuid not null references profiles(id) on delete cascade,
  game_id     text not null references games(id),
  rating      int  not null default 1200,
  rated_games int  not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (user_id, game_id)
);

create table integrity_flags (
  id         bigint generated always as identity primary key,
  match_id   uuid not null references matches(id),
  user_id    uuid not null references profiles(id),
  rule       text not null,
  details    jsonb not null,
  created_at timestamptz not null default now()
);

alter table accounts    add foreign key (match_id) references matches(id);
alter table ledger_txns add foreign key (match_id) references matches(id);

-- 0004_match_functions.sql  (Phase 3): the SQL functions that lock stakes, record play, settle and refund
-- 0005_sweep.sql            (Phase 3): the sweep function and its pg_cron schedule
-- (numbered in build order, ADR 0004)

-- 0006_darts_word_race.sql   (Phases 4 and 6, ADR 0005): enables darts and word_race, creates word_race_boards
-- 0007_word_race_boards.sql  (Phase 6, ADR 0005): the generated boards

-- 0008_content.sql  (Phase 5: trivia_questions; word_race_boards is shown here but created in 0006)
create table trivia_questions (
  id           uuid primary key default gen_random_uuid(),
  category     text not null,
  difficulty   smallint not null check (difficulty between 1 and 3),
  prompt       text not null,
  choices      jsonb not null,              -- exactly 4 strings
  answer_index smallint not null check (answer_index between 0 and 3),
  source       text not null default 'ai' check (source in ('ai','human')),
  generator    text,                        -- model + prompt version
  reviewed_by  text,                        -- teammate who approved it
  active       boolean not null default false
);

create table word_race_boards (
  id        int generated always as identity primary key,
  grid      text not null check (char_length(grid) = 16),  -- row-major; 'Q' means "Qu"
  words     text[] not null,                -- every valid word, from the offline solver
  max_score int not null
);

-- 0009_quickmatch.sql  (Phase 7)
create table quickmatch_queue (
  user_id   uuid primary key references profiles(id) on delete cascade,
  game_id   text not null references games(id),
  stake     int  not null,
  rating    int  not null,
  joined_at timestamptz not null default now()
);
```

### SQL functions (callable only by the service role)

| Function | Purpose |
|---|---|
| `post_txn(kind, match_id, idempotency_key, entries jsonb) → txn_id` | The only way coins move. Checks entries sum to 0, updates balances, relies on CHECKs for non-negative, returns the existing txn on a repeated idempotency key. |
| `open_user_account(user_id)` | Creates the user account and posts the 1,000-coin `grant` from `mint`. |
| `claim_refill(user_id)` | If balance < 50 and no refill in 24 h, posts a 500-coin `refill`. |
| `lock_stake(match_id, user_id)` | Creates the escrow account if needed; moves `stake` from the user to escrow. |
| `settle_match(match_id, winner_id, result jsonb, ratings jsonb)` | Locks the match row (`FOR UPDATE`), requires `status = 'active'`, posts payout + fee (or draw refund), writes ratings and `rating_before/after`, sets `settled`. Safe to call twice: the second call is a no-op. |
| `refund_match(match_id, new_status)` | Returns escrow to whoever paid in; sets `declined`/`cancelled`/`expired`/`void`. |
| `get_match_view(match_id)` | Security-definer read for participants; redacts the opponent's `score` and `state` unless the caller has finished, the match is settled, or `play_mode = 'live'`. |
| `ledger_invariant() → bigint` | Sum of all account balances. Must always return 0. |

Winner, tiebreak and new ratings are computed in TypeScript (`game-core`) by `api` and passed into `settle_match`, so the rules have one source of truth.

### Row-level security summary

| Table | Client SELECT | Client writes |
|---|---|---|
| `games` | all authenticated | none |
| `profiles` | all authenticated (public fields) | own row: `display_name`, `avatar_url` |
| `friendships` | rows where they are `user_a` or `user_b` | none (API) |
| `invites` | own | none (API) |
| `accounts` | own user account | none |
| `ledger_txns`, `ledger_entries` | entries on own account (and their txns) | none |
| `matches` | where challenger or opponent | none |
| `match_players` | none (use `get_match_view`) | none |
| `match_actions` | own rows | none |
| `match_secrets`, `trivia_questions`, `word_race_boards`, `integrity_flags`, `quickmatch_queue` | none | none |
| `ratings` | all authenticated | none |
| `push_tokens` | own | own insert/delete |

---

## 8. Match lifecycle & economy rules (locked)

### Match states

```mermaid
stateDiagram-v2
  [*] --> pending: create (lock challenger stake)
  pending --> active: accept (lock opponent stake, seed + config)
  pending --> declined: decline (refund)
  pending --> cancelled: challenger cancels (refund)
  pending --> expired: respond_by passed (refund)
  active --> settled: both finished, or exactly one forfeited
  active --> void: both forfeited, or admin void (refund both)
  declined --> [*]
  cancelled --> [*]
  expired --> [*]
  settled --> [*]
  void --> [*]
```

Quick-match matches are created directly as `active` (both stakes locked in one call).

### Player states (within an active match)

```mermaid
stateDiagram-v2
  [*] --> waiting
  waiting --> playing: /start (clock starts, content revealed)
  playing --> finished: round complete, or deadline_at passed (score stands)
  waiting --> forfeited: play_by passed, or /forfeit
  playing --> forfeited: /forfeit
```

### Settlement

| Situation | Result |
|---|---|
| Both finished, scores differ | Higher score wins |
| Both finished, scores equal | Game's tiebreak decides; if still equal → draw |
| One forfeited, other not | The other player wins at once, whether or not they have played (ADR 0004) |
| Both forfeited | `void`, both refunded |
| Draw | Both refunded in full, no fee; Elo score 0.5 each |

### Timers

| Timer | Value |
|---|---|
| Respond to a challenge (`respond_by`) | 24 h after creation |
| Play your round (`play_by`) | 24 h after acceptance |
| Round countdown | 3 s after `/start` (`started_at = now + 3 s`); an action before that is refused (ADR 0004) |
| Round deadline (`deadline_at`) | `started_at` + game's round limit + 5 s grace |
| Live mode: both ready | Within 120 s, otherwise the match continues as async |
| Live countdown | 3 s (`live_start_at = now + 3 s`) |
| Sweep | `pg_cron` calls `/internal/sweep` every minute |

### Economy

| Rule | Value |
|---|---|
| Starter grant | 1,000 coins at profile creation |
| Refill | +500 if balance < 50, at most once per 24 h |
| Stake | Multiple of 5, from the game's `min_stake` (10) to `max_stake` (500) |
| Pot | `2 × stake` |
| Fee | `floor(pot × 10%)` → house |
| Winner receives | `pot − fee` |
| Transfers, purchases, cash-out | Not possible |

| Stake | Pot | Fee | Winner receives | Winner net | Loser net |
|---|---|---|---|---|---|
| 10 | 20 | 2 | 18 | +8 | −10 |
| 50 | 100 | 10 | 90 | +40 | −50 |
| 500 | 1,000 | 100 | 900 | +400 | −500 |

### Expected value of a match (shown to players)

For a player whose Elo win probability is `p` (draws are rare and fully refunded, so they are ignored here):

`EV = p × (winnerReceives − stake) − (1 − p) × stake`, which for stakes that are multiples of 5 simplifies to **`EV = stake × (1.8p − 1)`**.

| Situation | Rating gap | p | EV at stake 50 |
|---|---|---|---|
| Heavy underdog (guardrail warning) | −300 | 0.15 | ≈ −36 |
| Even match | 0 | 0.50 | −5 |
| Break-even | ≈ +39 | 0.556 | 0 |
| Clear favorite | ≈ +108 | 0.65 | +8.5 |

Two evenly matched players each lose 5 coins per 50-coin match on average; that's the 10% fee acting as a house edge. A player needs a win probability above `stake / winnerReceives` = 1/1.8 ≈ 55.6% (an Elo edge of about 39 points) for positive expected value. The stake and challenge-accept screens show `p` and EV (§10.4-A).

### Invites with a challenge attached

Accepting an invite always creates the friendship. If the invite carries a game and stake, the server then creates a normal `pending` challenge from the inviter and locks the inviter's stake at that moment. If the inviter can't cover it, the friendship still stands and the inviter gets a push asking them to re-send.

---

## 9. Game specs

### 9.0 The game module contract

```ts
// packages/game-core/src/types.ts
export type GameId = 'dev_tap' | 'darts' | 'trivia' | 'word_race' | 'pool';

export interface ActionContext {
  /** Server-measured ms since this player's round started. */
  elapsedMs: number;
}

export type Validation = { ok: true } | { ok: false; code: string; message: string };

export interface GameModule<Content, Config, PublicConfig, State, PublicState, Action, Outcome> {
  id: GameId;
  rulesVersion: number;
  /** ≤ 120_000 */
  roundLimitMs: number;
  /** Server only. Same seed + content ⇒ identical config for both players. */
  createConfig(seed: string, content: Content): Config;
  /** What the phone may see at round start: no answers, no word lists. */
  publicConfig(config: Config): PublicConfig;
  initialState(config: Config): State;
  publicState(config: Config, state: State): PublicState;
  validate(config: Config, state: State, action: Action, ctx: ActionContext): Validation;
  apply(config: Config, state: State, action: Action, ctx: ActionContext): { state: State; outcome: Outcome };
  isFinished(config: Config, state: State, ctx: ActionContext): boolean;
  score(state: State): number;
  /** Called only when scores are equal. > 0: a wins, < 0: b wins, 0: draw. */
  tiebreak(a: State, b: State): number;
}
```

`rng.ts` provides a seeded PRNG (e.g. `cyrb128` hash → `sfc32`). Every module gets randomness only from the seed. The server generates seeds with `crypto.getRandomValues` at accept time.

### 9.1 `dev_tap`: engine test game (dev builds only)

- **Format:** tap as many times as possible in 5 s.
- **Action:** `{ type: 'tap' }`. Counted if within the window and ≥ 40 ms since the previous counted tap.
- **Score:** count. **Tiebreak:** none (draw).
- Used to build and test the match engine (Phase 3) and Maestro flows. `games.dev_only = true`; hidden in production builds.

### 9.2 Darts: "9-Dart Shootout"

- **Format:** 3 visits × 3 darts; highest total wins (max 540). Round limit 90 s.
- **Board:** standard geometry in mm, origin at the bull, +y up. Radii: inner bull 6.35 (50 pts), outer bull 15.9 (25), treble ring 99–107, double ring 162–170, outside 170 = 0. Sectors clockwise from the top: 20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5 (18° each, 20 centered at 90°).
- **Input:** the player drags to place an aim reticle. The reticle drifts on a deterministic sway path, `offset(t) = (A·sin(2π·f₁·t + φ₁ᵢ), A·sin(2π·f₂·t + φ₂ᵢ))`, with A = 14 mm, f₁ and f₂ in [0.4, 0.7] Hz from the seed, and phases φ per dart index *i* from the seed. Lifting the finger throws. Same sway for both players, so no chance element.
- **Action:** `{ type: 'throw', dart: 0–8, aimX, aimY, releaseMs }`, with `|aim| ≤ 200`, `releaseMs ∈ [0, 10_000]`.
- **Server outcome:** `landing = aim + offset(releaseMs)`, quantized to 0.1 mm; `{ landing, segment: 'T20', points: 60 }`.
- **Tiebreak:** most darts in a treble, double or bull; then smallest summed distance from the bull across all 9 darts.
- **Client:** Skia board, reticle, dart flight animation; shows the server's landing (the phone's own computation is only a preview).

### 9.3 Trivia: "Quickfire Trivia"

- **Format:** 10 multiple-choice questions, ≤ 10 s each (≈ 100 s max). Live mode supported.
- **Content:** `createConfig` selects 10 questions by solving a small CSP over a candidate pool (§10.4-C): a difficulty ramp from easy to hard, ≤ 3 per category, no repeats from either player's recent matches, and no two questions sharing a correct answer. Choices are shuffled by seed. Same questions, order and choice order for both players. The server builds the recently-seen set from each player's last 20 trivia `match_secrets.config` rows and passes it in as part of the content.
- **Reveal:** questions arrive one at a time. `/start` returns question 1 with `revealAt = serverNow + 3 s`. Each answer's outcome includes the next question with `revealAt = now + 1.5 s`. Answers are never sent before the player answers.
- **Action:** `{ type: 'answer', q, choice: 0–3, clientMs }`.
- **Timing rule:** `serverMs = receivedAt − revealAt`; `t = clamp(clientMs, serverMs − 1500, serverMs)`. If `serverMs > 11_500` the answer times out (0 points) and the next question is served.
- **Score:** correct → `100 + floor(50 × (1 − t / 10_000))`; wrong or timeout → 0. Max 1,500.
- **Tiebreak:** lower total `t` across correct answers.
- **Outcome:** `{ correct, correctIndex, points, next?: { q, prompt, choices, revealAt } }`.

### 9.4 Word Race

- **Format:** 4×4 letter grid, 90 s. Find words of ≥ 3 letters by tracing adjacent tiles (including diagonals), each tile at most once per word. "Qu" is one tile counting as 2 letters. Live mode is a "should" (§2).
- **Content:** a board picked by seed from `word_race_boards` (pre-generated offline by simulated annealing, §10.4-B; each has 50–80 valid words). Grid is public; the word list is not.
- **Action:** `{ type: 'word', word, path: number[] }`. Valid if `word ∈ config.words` and not already found. `path` is stored for replay and UI only.
- **Score per word (by letters):** 3 → 100, 4 → 150, 5 → 250, 6 → 400, 7 → 600, 8+ → 1,000.
- **Outcome:** `{ accepted, reason?: 'not_a_word' | 'duplicate' | 'too_short', points }`.
- **Tiebreak:** longer longest word; then the earlier `elapsedMs` at which the final score was reached.
- **Post-game:** show the words neither player found (the solver's list).
- **Dictionary:** ENABLE word list (public domain) minus a profanity/slur blocklist.

### 9.5 Pool: "Speed Pool" (stretch, Phase 8)

- **Format:** same seeded rack of 9 object balls for both players; 10 shots or 120 s, whichever comes first. No opponent interaction.
- **Action:** `{ type: 'shot', angle, power }` (no spin in V1).
- **Server:** simulates with Matter.js at a fixed 1/120 s timestep until every ball is at rest (cap 20 s of sim time). Returns final positions, pocket events and compact keyframes at 30 fps. **The phone plays back the server's keyframes**; it never runs its own physics for outcomes, so there is no client/server divergence to reconcile.
- **Score:** 100 per pocketed ball; +50 for each extra ball pocketed on the same shot; scratch −100 (cue ball respawns at the head spot; balls pocketed on that shot still count). Clearing the rack: +300 and +50 per unused shot.
- **Tiebreak:** fewer shots used; then fewer scratches.
- **Client:** aim line with ghost-ball preview (geometry only, no physics), pull-back power control.
- If Matter.js tuning becomes a time sink, a small custom circle-collision sim is an allowed swap (record it in an ADR).

### 9.6 Server-side checks every action gets

Reject (HTTP 409/422, no state change) when: the caller isn't a participant; the match isn't `active`; the player isn't `playing`; `seq ≠ next_seq` (replays and gaps); `elapsedMs > deadline`; the action fails the module's `validate`; the payload exceeds 4 KB.

---

## 10. AI in V1

The deck's framing: AI builds the app (build time), then AI runs inside it (run time).

### 10.1 Build time

| Practice | How |
|---|---|
| Vibe coding | Claude Code, Cursor and Copilot write screens, game logic and SQL from prompts; humans specify, test and review |
| Prompt log | `PROMPT_LOG.md` entry per AI-assisted PR (Appendix B), tagged *mostly AI / mixed / mostly human* so the demo can report the split |
| AI-generated trivia | `scripts/generate-trivia.ts` calls an LLM → `content/trivia/pending/*.json` with `generator` recorded → `scripts/review-trivia.ts` for human approve/edit/reject → approved questions seeded. Reject anything time-sensitive or disputable. Target ≥ 300 approved across 6 categories. |
| AI-generated assets | App icon, game icons, sound effects and UI copy; each listed in `apps/mobile/assets/ATTRIBUTION.md` with tool and prompt; check each tool's terms allow this use |

### 10.2 Run time

**A. Elo rating engine** (`game-core/src/elo.ts`)

- One rating per user per game, starting at 1200.
- `E_A = 1 / (1 + 10^((R_B − R_A) / 400))`; `R_A' = round(R_A + K·(S_A − E_A))` with S = 1 / 0.5 / 0 for win/draw/loss.
- K = 40 while `rated_games < 15`, then 20.
- Rated: challenge and quick-match games, in every game whose registry entry says `rated` (`dev_tap` included, ADR 0004). Unrated: practice.

**B. Fair-match tools** (`game-core/src/guardrail.ts`)

- **Opponent suggestions:** the friend picker sorts friends by rating gap for the chosen game and labels each *Even* (< 100), *Tough* (100–299) or *Long shot* (≥ 300).
- **Stake guardrail** (enforced in `POST /challenges`, shown in the UI):
  - gap ≥ 300 (underdog wins ≈ 15%): warning screen with the win probability; must confirm.
  - gap ≥ 500 (≈ 5%): stake capped at the game's `min_stake`.
  - either player with < 5 rated games in that game: stake capped at 100.
- **Friends quick-match** (should): queue per (game, stake); pair the closest-rated queued friends within ±150, widening by 50 every 10 s up to ±400; entries expire after 60 s. Live mode if the game supports it.

**C. Darts Bot: the one AI opponent** (`game-core/src/ai/darts-bot.ts`)

- **Agent type:** utility-based. It picks the aim point that maximizes **expected score** given its own throwing error. Weak bots should aim away from treble 20 toward safer regions; strong bots go for T20. That behavior emerges from the math rather than being hard-coded.
- **Error model:** the bot uses the same action interface as a human (`aimX, aimY, releaseMs`). It aims with Gaussian error σ_aim and releases near a low-sway moment with Gaussian timing error σ_t. Everything is drawn from the seeded RNG, and its throws go through the same `apply()` as a human's.
- **Policy:** expected-score heatmap over a 2 mm aim grid for each level (Monte Carlo over the error model), precomputed by `scripts/build-bot-heatmaps.ts` and shipped in `game-core/src/ai/heatmaps/`. The bot takes the argmax. To avoid the optimizer's curse, the estimate is two-stage with an independent final measurement (§10.4-E).
- **Levels:** 5 levels mapped to Elo 800 / 1000 / 1200 / 1400 / 1600 (Level 3 ≈ a new player's starting rating). Starting guesses: σ_aim = 40 / 30 / 22 / 15 / 9 mm, σ_t = 120 / 90 / 60 / 40 / 20 ms.
- **Calibration:** `scripts/calibrate-darts-bot.ts` plays 2,000 bot-vs-bot matches between adjacent levels and tunes σ until the stronger level wins ≈ 76% (the Elo expectation for a 200-point gap). Results go in `docs/ai/darts-bot-calibration.md`.
- **Practice mode:** runs fully on the phone (no coins, unrated). Default level = the one nearest the player's darts rating. Optional "Bot's brain" overlay draws the heatmap and the chosen aim point.

**D. Integrity checks (rule-based)**

V1 relies on server authority plus simple plausibility rules that write `integrity_flags` rows. Flags never auto-void a match; `scripts/void-match.ts` lets a human void and refund.

| Game | Flag when |
|---|---|
| Trivia | median `t` on correct answers < 600 ms |
| Word Race | > 1 accepted word/s sustained over 20 s, or > 60% of the board's words found |
| Darts | ≥ 7 of 9 darts in T20, or `releaseMs` lands within 10 ms of a sway minimum on ≥ 7 darts |
| All | repeated seq conflicts, or actions arriving faster than the game's minimum interval |

Known V1 risk: a modified client can compute optimal darts inputs. That's acceptable for friends-only coin play; ML-based detection is V3.

**Suspicion score (should):** the flags for one player in one match are combined into P(cheating | flags) with naive Bayes (§10.4-D). It ranks matches for human review; it still never auto-voids.

### 10.3 Course concepts in the project (CIS 370 Lec 05–08 · AIMA 3rd ed.)

| Concept | Lecture / AIMA | Where it lives | Status |
|---|---|---|---|
| Utility-based agent, maximum expected utility | Lec 08 · Ch 2, 16 | Darts Bot aim selection (§10.2-C) | V1 |
| Optimizer's curse | Lec 08 · Ch 16 | Darts Bot two-stage estimates (§10.4-E) | V1 |
| Lotteries, expected monetary value | Lec 08 · Ch 16 | Expected value on the stake screen (§10.4-A) | V1 |
| Probability model of outcomes | Ch 13 | Elo expected score (§10.2-A) | V1 |
| Monte Carlo simulation, rollouts | Lec 08 | Bot heatmaps and bot-vs-bot calibration | V1 |
| Backtracking search with early pruning | Lec 05 · Ch 3, 6 | Word Race solver (trie DFS) | V1 |
| Local search: hill climbing, simulated annealing | Lec 06 · Ch 4 | Word Race board generator (§10.4-B) | V1 |
| CSP: node consistency, MRV, forward checking, value ordering | Lec 05–06 · Ch 6 | Trivia question selection (§10.4-C) | V1 |
| Bayes' rule, base rates, naive Bayes | Ch 13 | Integrity suspicion score (§10.4-D) | V1 (should) |
| Expectimax, depth-limited search, linear evaluation functions | Lec 07–08 · Ch 5 | Pool bot (§10.5) | V2+ |
| Minimax, alpha-beta, expectiminimax | Lec 07 · Ch 5 | Only with an alternating-turn game (§10.5) | V2+ |
| Decision networks; risk aversion (concave utility of money) | Lec 08 · Ch 16 | Presentation slides only (§10.5) | Slides |
| Learning from data | Ch 18 | V3 anomaly-detection anti-cheat | V3 |

### 10.4 Specs for the course-concept features

**A. Expected value on the stake screen** (Lec 08: lotteries, expected monetary value)

- A match is a lottery `[p, +(winnerReceives − stake); 1 − p, −stake]`, with `p = expectedScore(myRating, theirRating)` from `elo.ts`. Formula and table in §8.
- `economy.ts` exports `expectedValue(stake, p)` and `breakEvenWinProbability(stake)` (= `stake / winnerReceives`).
- The New Challenge stake step and the accept screen show the win chance, the expected coin result at the chosen stake, and one line explaining the fee's effect. If either player has < 5 rated games in that game, the numbers carry a "rating still settling" note.
- The rules screen explains break-even (≈ 55.6%, about 39 Elo points) and restates the guardrail in EV terms: the 300-gap warning is where the underdog's EV drops below −0.7 × stake.
- Informational only (§3.16): no stake suggestions.
- *Tests:* `expectedValue(50, 0.5) = −5`; `expectedValue(50, 1/1.8) ≈ 0`; break-even Elo gap ≈ 38.8; EV is monotonic in `p`.
- *Write-up:* `docs/ai/expected-value.md`.

**B. Simulated annealing for Word Race boards** (Lec 06: local search)

- **State:** a 16-tile grid. **Neighbor:** replace one tile with a letter drawn from English letter frequencies, or swap two tiles.
- **Objective (minimize):** distance from the target band of 50–80 words (0 inside the band), plus a large penalty for < 4 vowels or for a blocklisted word traceable on the grid. Each candidate is scored by the trie DFS solver, which also produces the `words` list stored with the board.
- **Search:** T₀ = 5, geometric cooling × 0.995 per step, 3,000 steps per board; accept a worse neighbor with probability e^(−Δ/T), where Δ > 0 is how much worse it is. Hill climbing is the same loop with T = 0. Runs are seeded, so the board set is reproducible.
- **Experiment:** run random generate-and-test, hill climbing and annealing for 1,000 attempts each. Report success rate (board lands in band), word-count distribution and time per board in `docs/ai/word-board-search.md`. Use annealing unless the numbers say otherwise.
- *Accept:* ≥ 500 boards, all in band; the comparison report is committed.

**C. Trivia question selection as a CSP** (Lec 05–06)

- **Variables:** 10 slots S₁…S₁₀.
- **Domains:** approved questions whose difficulty matches the slot's ramp `[1,1,1,2,2,2,2,3,3,3]`.
- **Unary constraints** (node consistency, applied once before search): not seen by either player in their last 20 trivia matches.
- **Other constraints:** all different (by id); no two selected questions share a correct-answer text; at most 3 per category (a capacity constraint).
- **Search:** backtracking with **MRV** (assign the slot with the fewest remaining candidates first, e.g. the hard slots when hard questions are scarce) and **forward checking** (after each assignment, remove that question and any same-answer questions from other domains, and drop a category from every domain once it reaches 3; backtrack on an empty domain).
- **Value ordering:** seeded shuffle, deliberately not LCV. LCV would keep choosing the same least-constraining questions, so every quiz would look alike. Document this trade-off.
- **Limits and relaxation:** stop after 10,000 node expansions. If there is no solution, relax in this order: drop the recently-seen constraint → allow 4 per category → let a slot take difficulty ±1. Record which relaxations were used in the config.
- Runs once on the server at accept time; the result lives in `match_secrets.config`, so both players get the same quiz.
- *Tests:* property tests over random pools (every returned quiz satisfies every active constraint; same inputs → same quiz; over-constrained pools return a relaxed quiz instead of failing).
- *Write-up:* `docs/ai/trivia-csp.md`, including node counts for plain backtracking vs. MRV vs. MRV + forward checking.

**D. Bayes' rule for integrity flags** (Ch 13: base rates, naive Bayes)

- **Why it matters:** with a 1% prior of cheating, a rule that catches 95% of cheaters but fires on 5% of honest players gives P(cheat | flag) = 0.0095 / (0.0095 + 0.0495) ≈ 16%. Most flagged players are honest, which is the reason flags never auto-void.
- **Score:** `P(cheat | f₁…fₙ) = α · P(cheat) · Π P(fᵢ | cheat)`, normalized against the same product for honest players, using both fired and not-fired rules. It assumes the rules are conditionally independent given cheat/honest, so rules that measure the same thing (e.g. two timing rules) are merged into one feature first.
- **Likelihoods:** P(fᵢ | cheat) from `scripts/simulate-cheaters.ts`, which plays matches with the Darts Bot at superhuman settings, a trivia client that always answers correctly in 200–400 ms, and a Word Race client that submits from the word list at 2 words/s. P(fᵢ | honest) from team playtest matches. Add-one smoothing on all counts.
- **Implementation:** pure function in `game-core/src/integrity/suspicion.ts`; `scripts/integrity-report.ts` lists matches above the review threshold (0.5) next to `void-match.ts`.
- Known limitation: the honest-play sample is small; note it in the write-up.
- *Tests:* reproduces the 16% example; the score rises monotonically as more cheat-associated rules fire.
- *Write-up:* `docs/ai/integrity-suspicion.md`.

**E. Optimizer's curse in the Darts Bot** (Lec 08)

- **Problem:** taking the argmax of ~29,000 noisy Monte Carlo cell estimates selects the cell whose estimate got luckiest. The chosen point's value is biased upward, and with few samples a weak bot can end up aiming at noise.
- **Fix in `build-bot-heatmaps.ts`:**
  1. 200 samples per 2 mm cell → keep the top 20 cells.
  2. Re-estimate those 20 with 5,000 fresh samples each → pick the best.
  3. Estimate the final pick with 20,000 independent samples → this is the value shown on the "Bot's brain" overlay.
- **Measure the curse:** for each level, record stage-1 estimate minus stage-3 estimate for the chosen point in `docs/ai/darts-bot-calibration.md`. A positive gap is the bias, shown with real numbers.
- *Accept:* the displayed value is within ±0.5 points of a 200,000-sample estimate at every level.

### 10.5 Later, and what doesn't apply in V1

- **Expectimax pool bot (V2+; Lec 07–08).**
  - A max node over candidate shots (sampled angle × power).
  - Chance nodes over execution noise (Gaussian on angle and power), evaluated through the server's `simulateShot`.
  - Depth 2 (this shot and the next), cut off with a weighted linear evaluation function: balls pocketed, balls left, and cue-ball position quality (number of makeable next shots).
  - It uses the same action interface as the Darts Bot. It stays out of V1 because the deck limits V1 to one AI opponent.
- **Minimax, alpha-beta, expectiminimax: not in V1.** Every V1 round is same-seed parallel play, so each player faces a single-agent problem with no opponent moves to search over. These only become relevant with an alternating-turn game such as 8-ball. That game would need depth-limited expectiminimax, where alpha-beta-style pruning works only with bounded evaluation values.
- **Lookahead for darts: not needed.** The 9-dart score is a plain sum, so maximizing each dart's expected score is already optimal. A double-out format like 301 would turn it into a sequential decision problem (a later idea only).
- **Presentation only, not app features:**
  - The stake decision drawn as a decision network (decision: stake; chance: win, from Elo; utility: coins).
  - A "what would a risk-averse agent stake?" slide using a concave (log) utility of coins.

  Both stay out of the app because the second amounts to a stake recommendation (§3.16).
- **Value of perfect information: no fit.** No V1 feature lets a player buy information, so there is nothing to price.

---

## 11. Roadmap

### 11.1 Suggested calendar

Assumes the demo is around **Tue 15 Dec 2026**. Change the dates if the real demo date differs (§14), and apply the cut order in §2 if time runs short.

| Week | Dates | Phases |
|---|---|---|
| W1 | Nov 4 – Nov 10 | 0, start 1 |
| W2 | Nov 11 – Nov 17 | finish 1, 2, start 3 |
| W3 | Nov 18 – Nov 24 | finish 3, 4 |
| W4 | Nov 25 – Dec 1 | 5, 6 |
| W5 | Dec 2 – Dec 8 | 7, start 8 |
| W6 | Dec 9 – Dec 15 | finish 8 or cut, 9, demo |

### 11.2 Parallel workstreams (four people)

| Workstream | Focus | Owner |
|---|---|---|
| **A · Backend & economy** | Migrations, ledger, SQL functions, `api` routes, sweep, RLS, pgTAP + API tests | |
| **B · App shell & social** | Navigation, auth, onboarding, friends, invites/deep links, wallet UI, challenge flows, push, release | |
| **C · Games** | Darts, Word Race and Pool modules in `game-core` + Skia renderers; Word Race board annealer | |
| **D · AI & content** | Elo, guardrail, expected value, quick-match, Darts Bot + calibration (two-stage estimates), trivia pipeline + CSP selection + Trivia game, integrity rules + suspicion score, prompt-log stats | |

Everyone does Phase 0 together. After task 3.1 lands the `GameModule` contract, C and D can build games against `game-core` tests without waiting for the backend. D can start the trivia pipeline (5.1) in W1 because it has no dependencies.

---

### Phase 0 · Foundations (W1)

- [ ] **0.1 Monorepo scaffold.** pnpm workspaces with `apps/mobile` (Expo + Router + TypeScript strict + `expo-dev-client`), `packages/game-core` (Vitest), `supabase/` (`supabase init`). ESLint, Prettier, `.editorconfig`, `.npmrc` with `node-linker=hoisted`. Root scripts: `lint`, `typecheck`, `test`.
  *Accept:* `pnpm install && pnpm lint && pnpm typecheck && pnpm test` pass; the app boots on an iOS simulator and an Android emulator.
- [x] **0.2 Versions ADR.** Record pinned versions of Expo SDK, React Native, Skia, Reanimated, supabase-js, Supabase CLI, Deno and Hono in `docs/decisions/0002-versions.md`.
- [x] **0.3 Shared-code spike (critical).** Prove `packages/game-core` imports in both Metro (app) and the Supabase Edge Function bundler (Deno). Add `GET /health` to `api` returning `game-core`'s version, and show the same version on an app debug screen. If the Deno side can't import the workspace package, add a build step that bundles `game-core` into `supabase/functions/_shared/game-core.js` with esbuild. Record the outcome in `docs/decisions/0001-shared-code.md`.
  *Accept:* local `curl …/functions/v1/api/health` and the app show the same `game-core` version.
- [ ] **0.4 Dev environment.** `.devcontainer/` for Codespaces (Node LTS, pnpm, Deno, Supabase CLI, Docker-in-Docker). README quickstart. Create the hosted `dev` Supabase project; document how phones connect to it.
  *Accept:* a teammate who has never touched the repo runs `supabase start` and the tests in a Codespace in under 15 minutes.
- [x] **0.5 CI.** GitHub Actions on every PR: install, lint, typecheck, Vitest, `supabase start` + `supabase test db`, `deno test` for functions. Branch protection on `main`: PR + 1 review + green CI. (The required review was removed on 2026-11-10: now PR + green CI, see §0.11.)
- [ ] **0.6 Process files.** `PROMPT_LOG.md` (Appendix B), `.github/pull_request_template.md` (Appendix C), `docs/decisions/` ADR template, `CLAUDE.md` (Appendix E), deck saved to `docs/spec/`.
- [ ] **0.7 Builds and monitoring.** EAS project with `development` and `preview` profiles; Sentry wired (a test error shows up). Confirm who owns the paid Apple Developer account (needed for iOS device builds and TestFlight).
  *Accept:* a development build installed on at least one iPhone and one Android phone; the test error is visible in Sentry.

### Phase 1 · Accounts & social graph (W1–W2)

- [x] **1.1 Auth.** Supabase email OTP (6-digit code) sign-in; session stored with an `expo-secure-store` adapter; sign-out.
- [x] **1.2 Onboarding + profiles.** Migration 0001 (`games`, `profiles`, `friendships`, `invites`, `push_tokens`) with RLS. `POST /profile/claim` (username rules from §7). Onboarding screens: username → display name → rules (stub page until 2.6) → home. (The coin grant is added to this route in 2.2.)
  *Accept:* pgTAP: users can't update another user's profile; usernames are unique and match the regex.
- [x] **1.3 Friends.** `/friends/request|respond|remove`; Friends tab with username search, incoming/outgoing requests and the friend list.
  *Accept:* API tests for request → accept → remove, self-request rejected, duplicate request idempotent.
- [ ] **1.4 Invite links.** `POST /invites` and `/invites/accept`; share via the system share sheet (so it reaches any phone contact through Messages, WhatsApp, etc.). Universal/app links on the Namecheap domain (`https://<domain>/i/<code>`) plus a custom-scheme fallback (`versus://i/<code>`). `web/` hosts a one-page landing site with `apple-app-site-association` and `assetlinks.json`. A new user who opens the link signs up and lands on the friendship confirmation.
  *Accept:* on two physical phones, an invite sent over iMessage or WhatsApp results in a friendship.
- [ ] **1.5 Push.** `expo-notifications` permission + token registration into `push_tokens`; `_shared/push.ts` sends via the Expo push service; first notification: friend request received.
  *Accept:* a friend request triggers a push on the other phone.

### Phase 2 · Coin wallet & ledger (W2)

- [x] **2.1 Ledger schema + `post_txn`.** Migration 0002 with the append-only triggers, deferred sum-to-zero constraint trigger, a `mint` and a `house` account seeded, and `post_txn()`. Tests first (pgTAP): sum-to-zero enforced, negative user balance rejected, repeated idempotency key returns the same txn, UPDATE/DELETE on ledger tables fail.
- [x] **2.2 Grants.** `open_user_account()` called from `/profile/claim` (1,000 coins); `claim_refill()` + `POST /wallet/refill`.
  *Accept:* pgTAP for the refill threshold and the 24 h cooldown.
- [x] **2.3 RLS.** Users read only their own account and entries.
  *Accept:* pgTAP: user A cannot read user B's account or entries.
- [x] **2.4 Randomized invariant test.** A Deno test that runs 1,000 random grant/refill/lock/settle/refund sequences against local Supabase and asserts `ledger_invariant() = 0` and no negative user/escrow balance after each step. (Uses the Phase 3 functions; write the harness now and extend it in 3.4.)
- [x] **2.5 Wallet UI.** Balance header (updates via Realtime on own account row), history list (grant, refill, stake, win, refund) linking to matches, refill button with cooldown state.
- [x] **2.6 Rules screen.** `app/rules.tsx` with the content of §8 in plain language: coins have no cash value and can't be bought or cashed out; equal stakes; 10% fee with the worked example; ties, forfeits and timers; how ratings, suggestions and the guardrail work. Shows the rules version; onboarding records `rules_accepted_version`.

### Phase 3 · Match engine, built with `dev_tap` (W2–W3)

- [x] **3.1 `game-core` foundations.** `types.ts` (§9.0), `config.ts` (Appendix A), `rng.ts`, `economy.ts` (`settleAmounts`, `expectedValue`, `breakEvenWinProbability`), `elo.ts`, `guardrail.ts`, game registry. Tests first: rng determinism, the economy and expected-value tables in §8, Elo known values (e.g. 1200 vs 1200 win with K = 40 → 1220 / 1180), guardrail boundaries at gaps of 299/300/499/500.
- [x] **3.2 `dev_tap` module** + tests (tap window, min interval, finish at 5 s).
- [x] **3.3 Match schema.** Migration 0003 (matches, secrets, players, actions, ratings, integrity flags, and the FKs from the ledger to `matches`) with RLS; `get_match_view()`; seed the `games` rows (only `dev_tap` enabled at first).
  *Accept:* pgTAP: non-participants can't read a match; `match_secrets` unreadable by clients; opponent score redacted in async until the caller finishes.
- [x] **3.4 Money functions.** `lock_stake`, `settle_match`, `refund_match`. Tests first: payout and fee amounts, draw refund, double settle is a no-op, settle on a non-active match fails. Extend the 2.4 invariant test.
- [x] **3.5 Challenge + match routes.** `/challenges` (create, respond, cancel), `/matches/:id` (get, start, action, forfeit). Settle inline when the second player finishes. Push on challenge received, opponent finished, match settled.
- [x] **3.6 Sweep.** `/internal/sweep` (expire pending, auto-finish past `deadline_at`, forfeit past `play_by`, settle or void) scheduled by `pg_cron` + `pg_net` every minute with the sweep secret (ADR 0004).
- [x] **3.7 App flows.** Home (incoming challenges, your turn, waiting on opponent, recent results); New Challenge (friend → game → stake); Challenge detail (accept/decline); Match host screen that loads the game renderer from `src/games/registry.ts` and handles countdown, clock sync (`serverNow` offset) and errors; Results screen (winner, scores, coin change, rating change). Realtime subscription on `matches` for status changes.
- [x] **3.8 API integration tests** (Deno, local Supabase): happy path; decline; cancel; expire; one forfeit; both forfeit → void; draw; parallel settle calls → exactly one settlement; replayed `seq` rejected; action after deadline rejected; non-participant rejected; insufficient balance; stake not a multiple of 5.
  *Phase accept:* two phones play a 50-coin `dev_tap` match; the winner nets +40, the loser −50, the house +10; ratings update; `ledger_invariant()` = 0.

### Phase 4 · Darts + Darts Bot (W3)

*Status 2026-12-02 (`feat/darts-word-race`, ADR 0005):* 4.1 is done. 4.2 has a working board, reticle and per-throw result on the iOS simulator, but no flight animation or visit summary, and its accept line (an Android phone) is unanswered. 4.3: darts is enabled and wired; the integrity rules are not written. 4.4 and 4.5 are not started.

- [x] **4.1 Darts module.** Board geometry + `scoreAt(x, y)`, sway function, `validate`/`apply`, tiebreak. Tests first: bull/outer bull, T20 and D20 edges, sector boundaries, off-board = 0, quantization, max 540, sway identical for identical seeds.
- [ ] **4.2 Darts renderer.** Skia board, swaying reticle, drag-to-aim and release gesture, dart flight animation, per-throw result from the server, visit summaries.
  *Accept:* holds ~60 fps on a mid-range Android phone.
- [ ] **4.3 Server wiring.** Enable `darts`; darts integrity rules from §10.2-D.
- [ ] **4.4 Darts Bot.** `darts-bot.ts`, `build-bot-heatmaps.ts` with the two-stage estimate (§10.4-E), `calibrate-darts-bot.ts`. Tests: bot actions always pass `validate`; level 5 beats level 1 in > 95% of 1,000 sims; displayed values within ±0.5 of a 200,000-sample estimate. Calibration results and the measured optimizer's-curse bias per level committed to `docs/ai/darts-bot-calibration.md`.
- [ ] **4.5 Practice mode.** `practice/darts.tsx`: level picker (default nearest to your rating), local play against the bot, results, optional "Bot's brain" overlay.
  *Phase accept:* a real staked darts match between two phones settles correctly; practice works with the phone in airplane mode.

### Phase 5 · Trivia + AI content pipeline + Live mode (W4)

- [ ] **5.1 Content pipeline** (scripts can start in W1). Migration 0008 (`trivia_questions`; no client access. `word_race_boards` already exists from 0006, ADR 0005); `generate-trivia.ts` (records model + prompt version), `review-trivia.ts` (approve/edit/reject, records reviewer), seeding of approved questions. Document in `docs/ai/trivia-pipeline.md`.
  *Accept:* ≥ 300 approved questions across 6 categories, no duplicates.
- [ ] **5.2 Question-selection CSP.** `games/trivia/select-csp.ts` per §10.4-C: ramp domains, node consistency for recently-seen, MRV, forward checking, seeded value order, node limit and relaxation order. Tests first (property tests from §10.4-C). Write-up `docs/ai/trivia-csp.md` with node counts for the three search variants.
- [ ] **5.3 Trivia module.** `createConfig` calls the CSP, then shuffles choices by seed; reveal timing, timing rule, scoring, tiebreak (§9.3). Tests first, including timeout and the clamp rule.
- [ ] **5.4 Trivia UI.** Question card, countdown ring, answer feedback, recap of all 10 questions with correct answers at the end.
- [ ] **5.5 Live mode (shared infrastructure).** `play_mode = 'live'` option on challenges for games with `supports_live`; `/matches/:id/ready`; synchronized start via `live_start_at`; private Realtime Broadcast channel `live:<matchId>` carrying server-sent progress events; presence for "opponent connected"; fall back to async after 120 s.
  *Phase accept:* live trivia on two phones starts within ±250 ms; the opponent's score updates live; async trivia also works; a test confirms no response contains `answer_index` for an unanswered question.

### Phase 6 · Word Race (W4)

*Status 2026-12-02 (`feat/darts-word-race`, ADR 0005):* 6.2 is done. 6.1: the solver is written and 200 boards are seeded by seeded generate-and-test; the annealer, the comparison write-up and the 500-board target are open. 6.3: the swipe grid, found list, score and timer work on the iOS simulator; missed words after the round and live mode are open.

- [ ] **6.1 Board generation.** `games/word-race/solver.ts` (ENABLE list + blocklist → trie → DFS) and `build-word-boards.ts` running simulated annealing per §10.4-B ("Qu" tile, ≥ 4 vowels, target band 50–80 words) → seed `word_race_boards` (≥ 500 boards). Run the generate-and-test vs. hill climbing vs. annealing comparison and commit `docs/ai/word-board-search.md`.
  *Accept:* every seeded board is in band; the same seed reproduces the same board set.
- [x] **6.2 Word Race module.** Config from board, `word` action, scoring table, duplicates, tiebreak. Tests with a fixed board.
- [ ] **6.3 Word Race UI.** Swipe-to-trace grid (Gesture Handler + Skia path), current word, found list, score, timer, live opponent score when in live mode, post-game missed words.
  *Phase accept:* async word race works on two phones; the server rejects words not on the board; post-game shows missed words. Live mode for Word Race is a "should".

### Phase 7 · Ratings, guardrails, friends quick-match (W5)

- [ ] **7.1 Rating display.** Per-game rating on the profile and in the friend list; rating history sparkline from `match_players.rating_after`.
- [ ] **7.2 Fair-match UI.** Friend picker sorted by rating gap with Even/Tough/Long shot labels; guardrail warning screen with win probability; stake picker respects caps. Server enforcement already lives in `/challenges` (3.5) via `guardrail.ts`.
  *Accept:* API tests at each guardrail boundary.
- [ ] **7.3 Friends quick-match (should).** Migration 0009 (`quickmatch_queue`), `/quickmatch/join|poll|leave`, matcher with the widening window, auto-created `active` match (live if supported).
  *Accept:* two queued friends are matched within 10 s; queue entries expire after 60 s; a non-friend is never matched.
- [ ] **7.4 Expected-value display.** Win chance + expected coin result on the stake step and the accept screen, the "rating still settling" note, and the break-even and EV-guardrail explanation on the rules screen (§10.4-A). Write-up `docs/ai/expected-value.md`.
  *Accept:* the numbers on screen match `expectedValue()` for the two players' current ratings; no copy suggests a stake.

### Phase 8 · Pool (stretch, W5–W6)

- [ ] **8.1 Pool module.** Table geometry (2:1), rack from seed, Matter.js sim at a fixed timestep, `simulateShot(state, { angle, power }) → { state, events, keyframes }`, scoring and tiebreak. Tests: sim always terminates, pocket detection, scratch handling, same input → same result on the same runtime.
- [ ] **8.2 Server performance.** p95 shot simulation < 150 ms inside the Edge Function; keyframe payload < 100 KB.
- [ ] **8.3 Pool UI.** Skia table, aim line + ghost ball, pull-back power control, keyframe playback, shot counter.
  *Cut rule:* if 8.1's tests aren't green by the start of W6, mark Phase 8 ✂ and show pool as a V2 preview.

### Phase 9 · Hardening, AI assets, release, demo (W6)

- [ ] **9.1 Integrity flags + suspicion score.** Flags for all enabled games (§10.2-D) + `scripts/void-match.ts`. Then (should) the naive Bayes score per §10.4-D: `integrity/suspicion.ts`, `simulate-cheaters.ts`, likelihoods from simulated cheaters and team playtests, `integrity-report.ts`, write-up `docs/ai/integrity-suspicion.md`.
  *Accept:* the 16% base-rate example is a passing unit test; the report runs on `dev` data.
- [ ] **9.2 AI-generated assets.** App icon, game icons, sound effects, onboarding and empty-state copy; `ATTRIBUTION.md` complete.
- [ ] **9.3 Polish.** Empty, error and offline states; loading skeletons; haptics; accessibility pass (font scaling, screen-reader labels on primary buttons).
- [ ] **9.4 Tamper suite.** `scripts/tamper-test.ts` (§12) passes against `dev`.
- [ ] **9.5 Maestro E2E.** Flows: sign up → add friend by username → `dev_tap` challenge → settle; wallet refill; darts practice.
- [ ] **9.6 Release.** Create the `demo` Supabase project; EAS `preview`/production profile; TestFlight internal testers for the team (external testers need Apple's beta review, so allow time if the class needs access); Android via EAS internal distribution.
- [ ] **9.7 Demo prep.** Seeded demo accounts, `docs/demo-script.md` (Appendix D), prompt-log stats (entries per tag, "what the AI did vs. what we fixed" highlights), updated slides. Add a course-concepts section built from the `docs/ai/` write-ups, plus the presentation-only slides from §10.5 (decision network, risk-averse stake).
  *Phase accept:* every item in §13 is ticked.

---

## 12. Testing strategy

| Layer | Tool | Must cover |
|---|---|---|
| `game-core` | Vitest | Every module's `validate`/`apply`/`score`/`tiebreak`; rng determinism; economy and expected-value math; Elo; guardrail; bot actions always valid; trivia CSP constraints, determinism and relaxation; suspicion-score base-rate example |
| Content scripts | Vitest | Annealed boards in band and reproducible by seed; solver word lists match a brute-force check on fixed boards; heatmap displayed values vs. a large-sample estimate |
| SQL | pgTAP (`supabase test db`) | Ledger invariants, append-only, idempotency, settle/refund paths, RLS for every table |
| API | `deno test` against local Supabase | Full match lifecycle, auth, deadlines, seq replay, concurrent settle, redaction, push calls (mocked) |
| Invariants | Randomized Deno test | 1,000 random money sequences keep `ledger_invariant() = 0` and no negative balances |
| Tamper | `scripts/tamper-test.ts` | Forged score fields ignored; other users' match ids rejected; actions after deadline rejected; oversized payloads rejected; direct client writes to protected tables rejected |
| Mobile E2E | Maestro | Onboarding, friend, `dev_tap` challenge to settle, refill, darts practice |
| Manual | Device checklist | Darts ~60 fps on mid-range Android, live start sync, deep links on iOS and Android, push delivery |

CI runs everything except Maestro and the manual checklist on every PR.

---

## 13. V1 definition of done (demo checklist)

- [ ] Two people on two physical phones (ideally one iOS, one Android) sign up, become friends through an invite link sent from their contacts, and play staked matches in **at least three games**.
- [ ] Coins move exactly per §8; `ledger_invariant()` returns 0; no negative user or escrow balance exists.
- [ ] No score is ever accepted from a client; the tamper suite passes against `demo`.
- [ ] Ratings update after every rated match; the guardrail triggers on a mismatched stake; opponent suggestions are sorted by fairness.
- [ ] The Darts Bot is playable at 5 levels, and the calibration results are documented.
- [ ] The trivia bank holds ≥ 300 human-reviewed, AI-generated questions.
- [ ] Course-concept features shipped and written up in `docs/ai/`: expected-value display, annealed boards, trivia CSP, two-stage bot estimates (plus the suspicion score if shipped).
- [ ] A live trivia match works end to end.
- [ ] The rules screen is live and every match row stores `rules_version`.
- [ ] `PROMPT_LOG.md` has an entry for every AI-assisted PR, and the demo shows the AI vs. human split.
- [ ] Sentry shows crash reports from real phones during demo week.
- [ ] A repo search finds no Stripe, purchase or cash-out code.

---

## 14. Open decisions (defaults to assume until a human says otherwise)

| # | Decision | Default |
|---|---|---|
| 1 | Demo date | ≈ Tue 15 Dec 2026; adjust §11.1 when known |
| 2 | Sign-in method | Email OTP only; Sign in with Apple only if time allows |
| 3 | Default play mode | Async; live is opt-in per challenge |
| 4 | Scope of "Elo matchmaking" in V1 | Ratings + guardrail + opponent suggestions (must) + friends quick-match (should). Matching with strangers is V3 |
| 5 | Which game gets the AI opponent | Darts (expected-score bot). An expectimax pool bot is designed in §10.5 for V2+ |
| 6 | Apple Developer account owner | One teammate's paid account; fallback is Android devices plus the iOS simulator |
| 7 | Pool physics | Matter.js per the deck; a custom circle sim allowed via ADR |
| 8 | LLM for trivia generation | A teammate runs `generate-trivia.ts` locally with their own API key; every question is human-reviewed |
| 9 | Hosting the landing page | Any static host on the Namecheap domain (must serve the two well-known files with the right content type) |
| 10 | Stripe test mode | The deck's stack slide lists Stripe (test mode) for the course, but its V1 column puts Stripe deposits and payouts in V2. Default: no Stripe at all in V1; coins only |
| 11 | Course-concept scope | §10.4 A, B, C and E are must; D is should. Re-weight if the instructor's rubric favors particular lectures |

---

## Appendix A · Tunable constants (`packages/game-core/src/config.ts`)

```ts
export const ECONOMY = {
  STARTER_GRANT: 1000,
  REFILL_AMOUNT: 500,
  REFILL_THRESHOLD: 50,
  REFILL_COOLDOWN_H: 24,
  FEE_BPS: 1000,            // 10%
  STAKE_STEP: 5,
} as const;

export const TIMERS = {
  RESPOND_BY_H: 24,
  PLAY_BY_H: 24,
  DEADLINE_GRACE_MS: 5_000,
  LIVE_READY_WINDOW_S: 120,
  LIVE_COUNTDOWN_MS: 3_000,
} as const;

export const ELO = {
  INITIAL: 1200,
  K_NEW: 40,
  K_ESTABLISHED: 20,
  NEW_PLAYER_GAMES: 15,
} as const;

export const GUARDRAIL = {
  EVEN_GAP: 100,
  WARN_GAP: 300,
  BLOCK_GAP: 500,           // stake capped at the game's min_stake
  NEWCOMER_GAMES: 5,
  NEWCOMER_MAX_STAKE: 100,
} as const;

export const QUICKMATCH = {
  START_WINDOW: 150,
  WIDEN_BY: 50,
  WIDEN_EVERY_S: 10,
  MAX_WINDOW: 400,
  TTL_S: 60,
} as const;

export const LIMITS = {
  MAX_ACTION_BYTES: 4_096,
  MAX_ROUND_MS: 120_000,
} as const;

export const TRIVIA_CSP = {
  DIFFICULTY_RAMP: [1, 1, 1, 2, 2, 2, 2, 3, 3, 3],
  MAX_PER_CATEGORY: 3,
  RECENT_MATCHES: 20,
  MAX_NODES: 10_000,
} as const;

export const BOARD_SEARCH = {
  TARGET_MIN_WORDS: 50,
  TARGET_MAX_WORDS: 80,
  MIN_VOWELS: 4,
  STEPS: 3_000,
  T0: 5,
  COOLING: 0.995,
} as const;

export const BOT_ESTIMATE = {
  GRID_MM: 2,
  COARSE_SAMPLES: 200,
  TOP_K: 20,
  REFINE_SAMPLES: 5_000,
  REPORT_SAMPLES: 20_000,
} as const;

export const INTEGRITY = {
  PRIOR_CHEAT: 0.01,
  REVIEW_THRESHOLD: 0.5,
} as const;

export function settleAmounts(stake: number) {
  const pot = stake * 2;
  const fee = Math.floor((pot * ECONOMY.FEE_BPS) / 10_000);
  return { pot, fee, winnerReceives: pot - fee };
}

/** Expected coin result for a player with win probability p (§8). */
export function expectedValue(stake: number, p: number) {
  const { winnerReceives } = settleAmounts(stake);
  return p * (winnerReceives - stake) - (1 - p) * stake;
}

/** Win probability at which expectedValue(stake, p) = 0. */
export function breakEvenWinProbability(stake: number) {
  return stake / settleAmounts(stake).winnerReceives;
}
```

## Appendix B · `PROMPT_LOG.md` entry template

```md
## YYYY-MM-DD · PR #<n> · <short title>
- **Author:** <teammate>
- **Tool / model:** <Claude Code | Cursor | Copilot> (<model>)
- **Prompt:** <summary, or link to the full prompt in docs/prompts/>
- **What the AI produced:** <files / behavior>
- **What we changed and why:** <fixes, rewrites, rejected suggestions>
- **Tests added:** <names>
- **Share:** mostly AI | mixed | mostly human
```

## Appendix C · Pull request template

```md
## What
<one or two sentences>

## Checklist
- [ ] AI tools used? If yes, PROMPT_LOG.md entry added
- [ ] Touches ledger, settlement or RLS → pgTAP updated, teammate asked to look (optional since 2026-11-10)
- [ ] No score or outcome accepted from the client
- [ ] New table → RLS enabled and policies tested
- [ ] No real-money, Stripe, purchase or cash-out code
- [ ] ROADMAP.md checkbox ticked
- [ ] Screenshots / recording for UI changes
```

## Appendix D · Demo script outline (`docs/demo-script.md`)

1. **Problem and pitch** (30 s): GamePigeon with a pot; why skill-only and equal stakes matter.
2. **Live run** (3 min): two phones. Invite link from contacts → friendship → darts challenge at 50 coins → both play → settlement with fee shown → rating change. Then a live trivia match.
3. **AI inside the app** (2 min): Darts Bot practice with the "Bot's brain" heatmap at level 1 vs level 5; calibration chart; guardrail warning on a mismatched stake.
4. **Course concepts at work** (2 min), from the `docs/ai/` write-ups:
   - the EV screen and the 55.6% break-even (lotteries, Lec 08);
   - the annealing vs. hill-climbing chart for boards (local search, Lec 06);
   - CSP node counts with and without MRV + forward checking (Lec 05–06);
   - the 16% base-rate example behind "flags never auto-void" (Bayes, Ch 13);
   - the measured optimizer's-curse bias (Lec 08);
   - the decision-network and risk-averse-stake slides;
   - why minimax doesn't apply to same-seed rounds.
5. **AI that built the app** (1.5 min): prompt-log stats and two "AI wrote it, we fixed it" stories (one bug caught by a test).
6. **Integrity** (30 s): run the tamper suite live; every forged request is rejected.
7. **What's next** (30 s): V2–V4 from the deck, including the expectimax pool bot.

## Appendix E · `CLAUDE.md` (repo root)

```md
# Versus Minigames

Read ROADMAP.md before doing anything. It is the source of truth for V1 scope,
constraints, schema, rules and task order. Follow its §0 working agreement.

- Never add real-money, Stripe, purchase or cash-out code.
- The server computes every score; clients send inputs only.
- Tests first for game-core and any SQL that moves coins.
- After each task: lint, typecheck, test, tick the ROADMAP checkbox, add a PROMPT_LOG entry.
```
