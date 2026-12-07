# Versus Minigames

[![CI](https://github.com/catcherg/versus-minigames/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/catcherg/versus-minigames/actions/workflows/ci.yml)

A friends-only iOS app where two players put up the same number of **virtual coins** on a short head-to-head skill game. Both play the same seeded round, the server works out every score, and the winner's wallet gets the pot minus a 10% fee.

The coins have no cash value. They cannot be bought, cashed out or sent to another player, and the repository contains no payment code.

It runs as a development build and is not on any app store.

<p>
  <img src="docs/evidence/ui-refresh/08-home-record.png" width="190" alt="Home screen with the coin balance, the player's record and recent matches" />
  <img src="docs/evidence/games/darts-02-aiming.png" width="190" alt="Darts: the aim reticle drifting over the board during a round" />
  <img src="docs/evidence/games/word-race-02-found.png" width="190" alt="Word Race: a 4 by 4 letter grid with three words found" />
  <img src="docs/evidence/ui-refresh/09-result-detail.png" width="190" alt="Result screen with both scores, the coin change, the fee and the rating change" />
</p>

## What it does

- **Accounts and friends.** Sign in with an emailed 6-digit code, pick a username, and add friends by username or with an invite link from the share sheet.
- **Wallet.** Every player starts with 1,000 coins. The wallet shows the balance, the full history and a refill for players who run low.
- **Challenges.** Pick a friend, a game and a stake from 10 to 500 coins. Both stakes are locked in escrow before either player can start, and each player has 24 hours to play their round.
- **Three games.** Darts (nine darts at a board while the aim drifts), Word Race (trace words on a 4×4 letter grid for 90 seconds) and Tap Race, a five-second test game used to build the match engine.
- **Settlement.** The higher score wins the pot minus the 10% fee. A draw refunds both stakes with no fee. A forfeit hands the match to the other player.
- **Ratings.** Each game has its own Elo rating, updated after every match. The server caps the stake when two players are badly mismatched or new to a game.
- **Push notifications** for friend requests, challenges and results, and a light and a dark appearance.

## What is not built

The plan in [`ROADMAP.md`](ROADMAP.md) is larger than what exists. Still open:

- Trivia. The scripts that generate and review questions are written ([`docs/ai/trivia-pipeline.md`](docs/ai/trivia-pipeline.md)); the game is not.
- The Darts practice bot, live (real-time) matches, the quick-match queue and Pool.
- The expected-value display on the stake screen, and the integrity flags.
- A test on two physical phones. Everything so far was checked on the iOS simulator, with the second player driven through the API. The screenshots are in [`docs/evidence/`](docs/evidence).

## How it works

```mermaid
flowchart LR
  subgraph Phone["Expo app (iOS)"]
    UI["Screens · Expo Router"]
    R["Game renderers · Skia"]
  end
  subgraph SB["Supabase"]
    API["Edge Function: api<br/>(Hono router)"]
    GC["game-core<br/>(the rules)"]
    DB[("Postgres + RLS<br/>ledger · matches · ratings")]
    RT["Realtime"]
    CRON["pg_cron"]
  end
  UI -->|"commands (inputs only)"| API
  API --> GC
  API -->|"one SQL function, one transaction"| DB
  UI -->|"reads under RLS"| DB
  DB -->|"row changes"| RT
  RT --> UI
  CRON -->|"every minute"| API
  R --- UI
```

- **The server computes every score.** The app sends inputs only: where a dart was aimed and when it was released, or which tiles a word was traced through. No API route accepts a score ([`contract.ts`](supabase/functions/api/contract.ts), [`routes/matches.ts`](supabase/functions/api/routes/matches.ts)).
- **The rules are one pure package.** [`packages/game-core`](packages/game-core) holds the games, the fee math, Elo and the stake cap as deterministic TypeScript with no I/O, no clock and no `Math.random`. The server runs it as the authority, and the app imports the same code.
- **Both players get the same round.** A seed created when the challenge is accepted fixes the dart sway or the letter grid. Seeds and word lists stay in tables the app cannot read.
- **Coins move through a double-entry ledger.** The ledger is append-only, each transaction's entries sum to zero, and no player or escrow balance can go negative ([`0002_wallet_ledger.sql`](supabase/migrations/0002_wallet_ledger.sql)). Locking a stake, settling and refunding are each one SQL function call in one transaction ([`0004_match_functions.sql`](supabase/migrations/0004_match_functions.sql)).
- **The database refuses client writes.** Row-level security is on for every table. The app can read its own rows, and it reads a match through a function that hides the opponent's score until the viewer has finished.
- **Time is handled by a sweep.** Every minute `pg_cron` calls the API to expire unanswered challenges, close rounds past their deadline, and settle or void what can now close.

The decisions behind these are written up in [`docs/decisions/`](docs/decisions) (five ADRs).

## Tests

Counts are from the CI run on `main` on 2 December 2026.

| Layer | Tool | Tests |
|---|---|---|
| Game rules, fee math, Elo, stake cap (`packages/game-core`) | Vitest | 135 |
| App logic that needs no device (`apps/mobile`) | Vitest | 139 |
| SQL functions, ledger rules and row-level security | pgTAP | 425 |
| API routes, unit | `deno test` | 84 |
| API routes against a local Supabase stack | `deno test` | 120 |

One of the API tests ([`ledger-invariant.test.ts`](supabase/functions/api/integration/ledger-invariant.test.ts)) plays 1,000 random grants, challenges, settlements, draws, forfeits and voids, and checks after every step that all balances still sum to zero and none is negative.

CI runs lint, typecheck and all of the above on every pull request. `main` is protected: a change gets in through a pull request with green checks.

## How it was built

The app was built with AI coding tools and a record of the process is kept in the repository:

- Most of the code was written by Claude Code, working from the rules in [`ROADMAP.md`](ROADMAP.md).
- Phases 0 to 3 were each built from a written plan in [`docs/plans/`](docs/plans). The working agreement puts tests first for game rules and for every SQL function that moves coins.
- [`PROMPT_LOG.md`](PROMPT_LOG.md) records the AI-assisted changes: the prompt, what the AI produced, and what was changed afterwards.
- Agent context follows the Interpretable Context Methodology (ICM): [`CLAUDE.md`](CLAUDE.md) and [`CONTEXT.md`](CONTEXT.md) route agents to subsystem `CONTEXT.md` files, repeatable pipelines in [`workflows/`](workflows), and canonical references in [`docs/references/`](docs/references).

## Stack

TypeScript (strict) in a pnpm workspace · Expo SDK 58 with Expo Router · React Native Skia, Reanimated and Gesture Handler · TanStack Query and Zustand · Supabase: Postgres with row-level security, email-code Auth, Realtime, one Edge Function on Deno with Hono, `pg_cron` and `pg_net` · Vitest, pgTAP and `deno test` · GitHub Actions · Sentry

## Repo layout

| Path | What |
|---|---|
| `apps/mobile` | The Expo app. Routes live in `src/app/`, game renderers in `src/games/` |
| `packages/game-core` | Pure, deterministic game rules shared by the app and the server |
| `supabase/` | Migrations, pgTAP tests and the `api` Edge Function |
| `scripts/` | Word Race board builder and the trivia question pipeline |
| `web/` | Landing page for invite links |
| `docs/` | Layer 3 references (`references/`), plans, decisions (ADRs), evidence screenshots and AI write-ups |
| `workflows/` | Repeatable multi-stage ICM pipelines (`new-game/`, `feature-phase/`) |

## License

All rights reserved. The code is published to be read, not reused: see [`LICENSE`](LICENSE).

---

The rest of this file is for people working on the code.

## Quickstart

There are two ways to work on the repo:

- **A Mac** does everything, including iOS and Android builds.
- **GitHub Codespaces** covers the backend, `game-core` and all the tests, but has no simulators.

Pinned versions live in [`docs/decisions/0002-versions.md`](docs/decisions/0002-versions.md). Environments, phones and secrets are covered in [`docs/dev-environments.md`](docs/dev-environments.md).

### Local macOS

**Prerequisites**

| Tool | Version | Notes |
|---|---|---|
| Node.js | 26 LTS (`.nvmrc`) | e.g. `nvm install` or Homebrew |
| pnpm | 12.16.1 (`packageManager`) | `npm install -g pnpm@12.16.1`. Corepack no longer ships with Node 25+. |
| Docker runtime | OrbStack or Docker Desktop, **running** | The local Supabase stack runs in containers |
| Deno | 2.9.8 | `brew install deno`, then `deno upgrade --version 2.9.8` |
| Xcode + iOS simulator | Xcode 26.6, iOS 26.5 simulator | Install from the App Store, then add a simulator runtime |
| CocoaPods | 1.17.0 | `brew install cocoapods` |
| Android Studio + emulator | current stable, with one AVD | Android only. Set `ANDROID_HOME` (usually `~/Library/Android/sdk`). |
| JDK | 17 | Android only. See the React Native environment-setup docs (e.g. Azul Zulu 17). |

The Supabase CLI does **not** need a global install. It is a pinned devDependency (3.0.0), so run it as `pnpm exec supabase …`.

**Install**

```bash
pnpm install
```

pnpm refuses packages published less than 24 hours ago (`minimumReleaseAge`). If an install fails on that, use the previous patch or wait. Don't turn the policy off.

**Run the tests**

```bash
pnpm lint && pnpm typecheck && pnpm test   # ESLint, tsc, Vitest (game-core)
pnpm format:check                           # Prettier, the same check CI runs
pnpm exec supabase start                    # local Supabase in Docker (the first run pulls images)
pnpm exec supabase test db                  # pgTAP tests in supabase/tests
(cd supabase/functions/api && deno task test)   # api Edge Function tests (Deno)
pnpm exec supabase stop                     # when you're done
```

`pnpm exec supabase status` prints the local URLs and keys. For pgTAP alone, `pnpm exec supabase db start` is faster than the full `start`.

**Run the app**

1. Start the local API (Docker/OrbStack running): `pnpm dev:api`. This starts a lean Supabase stack (Postgres, Kong, Edge Runtime) and serves the `api` function. Leave it running, and stop it later with `pnpm dev:api:stop`. Check it with `curl http://127.0.0.1:54321/functions/v1/api/health`. From Phase 1 on, use `pnpm dev:api:auth` instead: it adds sign-in (GoTrue), PostgREST and Mailpit (emailed codes at `http://127.0.0.1:54324`).
2. Create the app's env file: `cp apps/mobile/.env.example apps/mobile/.env.local`. It is git-ignored. Fill it in for the target you're running:

   | Variable | iOS simulator | Android emulator |
   |---|---|---|
   | `EXPO_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` | `http://10.0.2.2:54321` |
   | `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key (`sb_publishable_…`) from `pnpm exec supabase status` | same |
   | `EXPO_PUBLIC_API_URL` | `http://127.0.0.1:54321/functions/v1/api` | `http://10.0.2.2:54321/functions/v1/api` |
   | `EXPO_PUBLIC_SENTRY_DSN` | leave empty until task 0.7 | same |

   `10.0.2.2` is how the Android emulator reaches your Mac's `localhost`. Expo inlines `EXPO_PUBLIC_*` values when Metro bundles the app, so restart Metro after you change them. Never put the service-role key in this file (see [`docs/dev-environments.md`](docs/dev-environments.md)).

3. Build and run a development build:

   ```bash
   LANG=en_US.UTF-8 pnpm --filter @versus/mobile ios   # CocoaPods needs a UTF-8 locale; the first build is slow
   pnpm --filter @versus/mobile android                # needs Android Studio, an AVD and JDK 17
   pnpm --filter @versus/mobile start                  # Metro only, for a dev build that's already installed
   ```

To test on a **physical phone**, point the app at the hosted `dev` project instead. See [`docs/dev-environments.md`](docs/dev-environments.md).

### GitHub Codespaces

The repo ships a devcontainer (`.devcontainer/`). It has Node 26, pnpm 12.16.1, Deno 2.9.8 and Docker-in-Docker, and runs `pnpm install` for you.

1. On GitHub, open **Code → Codespaces → New with options**. Pick the branch and the **4-core** machine type.
2. Wait for the terminal to print `Ready.` from `.devcontainer/post-create.sh`.
3. Run the same commands as on a Mac: `pnpm lint && pnpm typecheck && pnpm test`, `pnpm exec supabase start`, `pnpm exec supabase test db`, and `deno task test` in `supabase/functions/api` (once it exists).

| Works in a Codespace | Doesn't work in a Codespace |
|---|---|
| `pnpm lint`, `typecheck`, `test` (`game-core`, Vitest) | iOS builds and the iOS simulator (they need macOS and Xcode) |
| `supabase start`, `supabase test db` (pgTAP), `functions serve` | Android builds (the container has no Android SDK) and the emulator (no KVM) |
| `deno test` for the `api` function | Running the app. Do app work on a Mac. |
| Supabase Studio on forwarded port 54323 | |

Codespaces use the creator's own monthly allowance, and a 4-core machine uses it four times as fast as a 1-core one. Stop the Codespace when you're done.

### Scheduled sweep

Every minute `pg_cron` runs `public.invoke_sweep()`, which posts to `POST /api/internal/sweep`. That route does what time decides on its own (ROADMAP §8 timers): it expires challenges nobody answered in 24 h (the stake goes back), closes rounds whose deadline passed (the score stands), forfeits players who never started within their 24 h, and then settles or voids the matches that can now close.

**It is off wherever its secrets are missing**, which is the default for local, test and CI databases. Matches still settle inline when players act; only the time-based steps wait. It needs three values, set by a person, and the same secret in two places:

| Where | Name | Value |
|---|---|---|
| Function secret | `SWEEP_SECRET` | A long random string you generate (`openssl rand -hex 24`). Never commit it. |
| Vault (database) | `sweep_secret` | The same string. |
| Vault (database) | `api_url` | The function's URL as the database reaches it, without a trailing slash. |

Local (`pnpm dev:api:auth` running):

```bash
printf 'SWEEP_SECRET=%s\n' "$(openssl rand -hex 24)" > supabase/functions/.env   # git-ignored; restart dev:api:auth after
```

Then in SQL as `postgres` (Studio's SQL editor, or `docker exec -it supabase_db_versus-minigames psql -U postgres`):

```sql
select vault.create_secret('http://kong:8000/functions/v1/api', 'api_url');
select vault.create_secret('<the same value as SWEEP_SECRET>', 'sweep_secret');
```

`pnpm exec supabase db reset` removes both Vault secrets again.

Hosted (`dev`, `demo`): `pnpm exec supabase secrets set SWEEP_SECRET=<value>`, then run the two `vault.create_secret` calls in the project's SQL editor with `api_url` = `https://<project-ref>.supabase.co/functions/v1/api`. To change a value later, use `vault.update_secret`.

To see whether it ran:

```sql
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
select status_code, created from net._http_response order by created desc limit 5;   -- 200 = the route ran, 401 = the two secrets differ
```

### More

- [`docs/dev-environments.md`](docs/dev-environments.md): local vs. hosted `dev` vs. `demo`, how phones connect, the secrets rules, and the Codespace onboarding test.
- [`docs/references/commands-and-tooling.md`](docs/references/commands-and-tooling.md): the day-to-day command list, pnpm 12 rules, Docker/OrbStack, and EAS notes.
