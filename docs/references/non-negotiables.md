# Non-Negotiables and Working Agreement

Canonical rules for every task in Versus Minigames. If this file ever disagrees with `ROADMAP.md`, `ROADMAP.md` wins; update this file to match.

## Non-Negotiables (§3)

Stop and ask the user before making any exception to these 13 rules:

1. **No real money.** No Stripe, no purchases, no cash-out, no coin transfers between users, in any form.
2. **Server-authoritative.** Clients send inputs only (aim, release time, answer choice, word). No API accepts a score.
3. **Skill only.** Every seeded element (sway, question set and order, grid, rack) is identical for both players.
4. **Equal stakes**, locked in escrow before either player can start.
5. **Fee** = `floor(pot x 10%)`, paid to the house. Winner gets `pot - fee`. A draw refunds both stakes in full with no fee.
6. **Money writes are server-only.** Clients get no writes on `accounts`, `ledger_*`, `matches`, `match_players`, `match_actions`, `match_secrets`, or `ratings`. RLS is on for every table.
7. **The ledger is append-only and double-entry.** Each transaction's entries sum to 0. User and escrow balances are never negative. `ledger_invariant()` = 0.
8. **`game-core` is pure and deterministic.** No React, no Supabase, no `Math.random`, no `Date.now`, no `any`.
9. **Rounds are 2 minutes or less.** Hidden info (seeds, answers, word lists) stays server-side. Opponent scores stay hidden in async mode until the viewer finishes.
10. **Distribution:** dev builds, TestFlight internal testing, and EAS internal distribution only.
11. **Every AI-assisted change gets a `PROMPT_LOG.md` entry** (`ROADMAP.md` Appendix B).
12. **TypeScript `strict: true` everywhere.** Every match stores `rules_version`.
13. **EV numbers are informational only.** Never recommend a stake or nudge toward a bigger one.

## Working Agreement (§0)

- **Scope:** Build only what `ROADMAP.md` §2 marks in scope. Out-of-scope items (stranger matchmaking, tournaments, leaderboards, chat, ML anti-cheat, bots other than Darts, stake recommendations, a web app, public store release) require explicit approval first.
- **iOS only (2026-11-10):** The rest of the roadmap targets iOS. Do not spend time on Android builds, the emulator, or Android evidence. Keep Android config untouched. Rewriting roadmap Android acceptance items (0.7, 1.1, §13) requires an ADR.
- **`demo/mvp` is reference only:** Never merge it. Phases 2 and 3 rewrote that slice tests-first.
- **Plan, then build:** Each phase starts with `docs/plans/phase-<n>-<slug>.md` (exact files, interfaces, tests, steps). Get human approval before executing.
- **Tests first:** Write tests first for everything in `packages/game-core` and every SQL function that moves coins.
- **Locked decisions:** Stack (§4), schema shape (§7), and economy/match rules (§8) change only through a human-approved ADR in `docs/decisions/`.
- **After every task:**
  1. Run `pnpm lint && pnpm typecheck && pnpm test`, plus `pnpm exec supabase test db` if SQL changed.
  2. Tick completed checkboxes in `ROADMAP.md` §11 (never duplicate checkboxes elsewhere).
  3. Append a `PROMPT_LOG.md` entry.
  4. Make a Conventional Commit (`feat:`, `fix:`, `test:`, `chore:`).
  5. Update `docs/references/status.md` ("Current Snapshot").
- **Evidence before "done":** Include test output, or screenshots in `docs/evidence/` for UI work.
- **Library APIs:** Verify against official docs for versions pinned in `docs/decisions/0002-versions.md`, never memory. Expo, Supabase, Skia, and Reanimated change often.
- **Reviews:** `main` requires a PR and green CI (`js`, `functions`, `db`).
- **AI write-ups:** When a §10.4 feature lands, add `docs/ai/<topic>.md` covering algorithm/concept, application, and measured results.
- **Secrets:** Use `.env.local` for the app and `supabase secrets` for functions. Never ship the service-role key in the app.

## Locked Stack (§4)

- **Language & Monorepo:** TypeScript (strict), pnpm 12 workspaces (`node-linker: hoisted`), Node 26 LTS.
- **Mobile:** Expo + Expo Router + `expo-dev-client`, TanStack Query, Zustand, React Native Skia + Reanimated + Gesture Handler.
- **Physics (stretch):** Matter.js (pool, server-side).
- **Backend:** Supabase (Postgres + RLS, email-OTP Auth, Realtime, one `api` Edge Function on Hono, `pg_cron` + `pg_net`).
- **Testing & Ops:** Vitest, pgTAP, `deno test`, Maestro, GitHub Actions, EAS, Sentry, Codespaces devcontainer.

## Naming Conventions

- Game IDs: `snake_case` (`word_race`).
- Folders and markdown files: `kebab-case` (`word-race/`).
- SQL identifiers: `snake_case`.
- TypeScript values/functions: `camelCase`.
- React components: `PascalCase`.
- Keep files small with clear homes. Game-specific code lives in that game's folder on client and server; shared rules live in `packages/game-core`.
