# Backend and Database Conventions

Canonical rules and gotchas for `supabase/` (Postgres migrations, RLS, pgTAP tests, and the Hono `api` Edge Function).

## Edge Function Rules (`supabase/functions/api/`)

- **Shared `game-core` import (ADR 0001):** Server code must import `game-core` ONLY through `supabase/functions/_shared/game-core.ts`. The Supabase CLI import walker also scans comments, so never write an example `import` or `export ... from` line inside a comment in that file.
- **Route authentication (ADR 0003):** Every `api` route except `GET /health` must attach `requireUser(deps)`. The route-table test in `supabase/functions/api/app.test.ts` fails if a route omits it.
- **Game registry and match routes:** Match routes never read a score from a request. Adding a new game only requires registering it in `AppDeps.games`: the routes call `validate`, `apply`, `score`, and `isFinished` on the module.
- **Formatting:** Run `pnpm format` (Prettier), never `deno fmt`.
- **Realtime:** `pnpm dev:api:auth` runs Realtime as well as Auth/PostgREST/Mailpit (required by the Wallet tab live balance).
- **Local OTP emails:** Sign-in codes from the local stack land in Mailpit at `http://127.0.0.1:54324`.

## Database and SQL (`supabase/migrations/`)

- **Migration numbering (ADR 0004 & 0005):**
  - 0001: games, profiles, social
  - 0002: wallet, ledger
  - 0003: matches, ratings (also seeds the five `games` rows)
  - 0004: match functions (stake lock, settle, refund, rounds)
  - 0005: sweep (`pg_cron`, `pg_net`)
  - 0006: `darts_word_race`
  - 0007: `word_race_boards` (200 generated boards)
  - Planned: 0008 content (trivia), 0009 quick-match
- **Error distinction in plpgsql:** A plain `raise exception '...'` shares SQLSTATE `P0001` with API business errors. Always tell an API error code apart from an internal refusal by its message, never by SQLSTATE.
- **Forfeit settlement:** Through the API, a forfeit settles the match immediately. "Both forfeited -> void" only occurs during the sweep when neither player played in time.
- **Sweep security (`pg_cron` / `pg_net`):** Created in migration 0005. Because `net.http_request_queue` is readable by any database login, the sweep uses its own `SWEEP_SECRET` and never transmits the service-role key.

## Testing Gotchas (pgTAP & Deno Integration)

- **Reset DB before pgTAP after integration tests:** API integration tests leave users and profiles in local Postgres, and pgTAP file `011_profiles_rls.test.sql` expects an empty `profiles` table. Run `pnpm exec supabase db reset` before `pnpm exec supabase test db` if integration tests ran first.
- **Do not seed `games` in pgTAP:** Migration 0003 already seeds the five `games` rows. pgTAP tests must not insert games or assume `dev_tap` is the only row.
- **Match integration test seams:** Use `friendsPair` and `FAST_GAMES` from `supabase/functions/api/integration/match-helpers.ts` (`dev_tap` with 600 ms window, no countdown). `AppDeps.games` and `AppDeps.roundLeadMs` are the test seams.
- **Keep `FAST_GAMES` complete:** `FAST_GAMES` spreads the real `GAMES` registry. Because the sweep settles every due match in the shared DB, omitting any game from a test registry breaks other tests' sweeps.
- **Testing the sweep locally:** The cron sweep is off locally (no secrets). Advance time by calling `sweep_due` with a later `p_now` via the service client, then `POST /api/internal/sweep` (see `supabase/functions/api/integration/sweep.test.ts`). Assert only on your own match and users, never on global house balance.
- **1,000-row API cap:** Tests share one local database, and supabase-js caps responses at 1,000 rows. Never read "all rows" of a table; always filter by IDs created by your test.
- **Replaying ledger invariant failures:** Run `LEDGER_SEED=<n> deno task test:integration`. Adjust length with `LEDGER_STEPS=<n>`.

## Game Content and Word Race Boards

- **Per-match DB content:** Any game needing database content when a challenge is accepted returns it from `loadContent` in `supabase/functions/api/lib/game-content.ts`. Match routes stay untouched.
- **Rebuilding Word Race boards:** Run `node scripts/build-word-boards.ts` to regenerate migration `0007_word_race_boards.sql` from `content/wordlists/` (deterministic seed). Never hand-edit migration 0007, and once a hosted project has applied 0007, add a new migration instead of rewriting it.
