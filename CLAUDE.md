# Versus Minigames: Project Brain

This file is the working memory for the project. It loads automatically into every Claude Code session.

- **`ROADMAP.md` is the source of truth** for V1 scope, constraints, schema, rules and task order. It is imported in full at the bottom of this file.
- This file is the quick-reference layer on top of it, plus the live project status.
- If the two ever disagree, `ROADMAP.md` wins. Fix this file to match.
- Tick task checkboxes and phase status in `ROADMAP.md` (§11 and the Status table), not here.

## What we're building

A friends-only mobile app where two players stake the same amount of **virtual coins** (no cash value) on a head-to-head skill game that lasts two minutes or less. The **server verifies every score**, and the winner's wallet gets the pot minus a 10% fee. V1 ships three games (Darts, Trivia, Word Race), with Pool as a stretch goal. It also ships Elo ratings with a stake guardrail, one AI opponent (the Darts Bot), and AI features that map to CIS 370 course concepts.

- **Team:** Zach · Catcher · Jackson · Arman (Fall 2026 Artificial Intelligence class)
- **Repo:** https://github.com/catcherg/versus-minigames (private, default branch `main`)
- **Demo target:** about Tue 15 Dec 2026 (§11.1, §14 #1)

## Current status (update at the end of every task)

| | |
|---|---|
| **Week** | W1 (Nov 4 to Nov 10): Phase 0, then start Phase 1 |
| **Current phase** | Darts and Word Race are on `main` (#41, merged 2026-12-02, see below); Phases 4 and 6 are ◐. Phase 3 in progress: All seven PRs are on `main` (#28–#34) and every Phase 3 task (3.1–3.8) is ticked. The phase stays ◐ until the two-phone accept (H5). Phase 2 is complete on `main` (#23–#26). Phase 1 code is on `main`; its two-phone tests for 1.4 and 1.5 are still open |
| **Repo contents** | pnpm monorepo: `apps/mobile` (Expo SDK 58, routes in `src/app/`, dev-only debug screen, Sentry), `packages/game-core` (Vitest; from Phase 3 PR 1: the `GameModule` contract, rng, economy, elo, guardrail, settlement, `dev_tap`, registry), `supabase/` (config, pgTAP smoke test, `api` Edge Function with `/health`), CI, devcontainer, EAS profiles. ADRs 0001 (shared code), 0002 (versions), 0003 (API auth), 0004 (match engine rules), 0005 (Darts and Word Race rules). |
| **Next step** | Deploy migrations 0006–0007 and the `api` function to the hosted `dev` project (the app's `.env.local` points there, so the two games do not work on it until then). After that: a teammate's approval of the Phase 4 plan (`docs/plans/phase-4-darts-and-bot.md`), or Catcher's go-ahead, then its PR 1 (the darts module in `game-core`); the two-phone Phase 3 accept (H5); the human steps below for Phase 0 and the 1.4 / 1.5 phone tests. |
| **Workstream owners** | Not yet assigned (§11.2: A Backend & economy · B App shell & social · C Games · D AI & content) |

**Phase 0 progress** (everything is merged into `chore/scaffold`, which is PR #5 into `main`)

- Done and verified: 0.2 versions ADR; 0.3 shared-code spike (plan A, no build step; `curl …/api/health` and the iOS debug screen both show `game-core` 0.1.0); 0.5 CI (`js` / `functions` / `db` green); `main` protected (PR + those checks, conversations resolved, no force-push or deletion, admins not enforced; the required review was removed on 2026-11-10).
- Merged stacked PRs: #6 CI, #8 shared-code spike, #9 EAS + Sentry prep, #7 devcontainer + docs. Each was merged after green CI.
- **To merge #5 into `main`:** one teammate approval, plus:
  - 0.1: **Android emulator boot** (Android Studio + JDK 17 + an AVD, then `pnpm --filter @versus/mobile android`; also check the debug screen with `pnpm dev:api` running). Tick 0.1 after that.
  - 0.4: a teammate's **Codespace timing test** (< 15 min) and the **hosted `dev` Supabase project**.
  - 0.7: `eas login` + `eas init` (paste the projectId into `EAS_PROJECT_ID_COMMITTED` in `app.config.ts`), a Sentry project + DSN in `.env.local`, `eas env:set` for `SENTRY_AUTH_TOKEN`, an Android device build, an iOS simulator build, and the test error visible in Sentry. The Apple device build waits on the Apple account.
- Teammate PRs #2 and #4 must merge `main` (with `ci.yml`) once #5 lands, so the required checks report on them.

**Phase 1 (accounts & social graph):** the plan is `docs/plans/phase-1-accounts-social.md` (8 PRs, open questions Q1–Q15, human steps H0–H13). Started before a teammate approved the plan, at Catcher's request, using the plan's defaults for Q1–Q15.

- **PR 1 = #11** (`feat/db-social-schema`): migration 0001 + RLS + six server-only SQL functions; pgTAP 114/114. Needs two reviewers.
- **PR 2 = #13** (`feat/api-auth-profile`, stacked on #11): API foundation (token check in code with `getClaims`, error contract, new API keys with legacy fallback), `POST /api/profile/claim`, code-only OTP email templates, ADR 0003, integration tests in CI. Deno: 20 unit + 15 integration tests green.

- **PR 3 = #14** (`feat/app-auth`): the app's email-code sign-in. Session kept in SecureStore in chunks, `Stack.Protected` gating, sign-in and verify screens, sign-out. Verified on the iOS simulator (screenshots in `docs/evidence/phase-1/`). Task 1.1 is ticked once this and PR 2 (#13, the code-only email) are both merged.
- **PR 5 = #15** (`feat/api-friends`, stacked on #13): the friends API (request, respond, remove).
- **PR 4 = #16** (`feat/app-onboarding`, contains #13 and #14): typed API client, onboarding (username → display name → rules), tabs shell (Home, Profile), editable display name, rules stub. Verified on the iOS simulator with the real emailed code. Tasks 1.1 and 1.2 are ticked on this branch.
- **PR 6 = #17** (`feat/app-friends`, contains #15 and #16): Friends tab with username search, Requests (accept / decline), Sent (cancel) and Friends (remove). Verified on the iOS simulator against a second user driven through the API. Task 1.3 is ticked on this branch.
- **PR 7 = #18** (`feat/invites`, stacked on #17): `POST /api/invites` and `/api/invites/accept`, the Invite button and share sheet, the invite screen at `/i/<code>`, resume after sign-up, and the `web/` landing site. Verified on the iOS simulator with `versus://` links. Task 1.4 stays unticked until the two-phone test (needs the domain, the Apple team id and the hosted `dev` project: see `web/README.md`).
- **PR 8 = #19** (`feat/push`, stacked on #18): the server sends an Expo push when a new friend request arrives; the app registers its push token after onboarding, removes it at sign-out, and opens Friends when a push is tapped. Adds `expo-notifications`, so **everyone must rebuild their dev build**. Task 1.5 stays unticked until the two-phone test.
- **All eight Phase 1 PRs are written.** All eight are on `main` (the last four through #21 on 2026-11-10). What is left is human: the phone tests for 1.4 and 1.5, which need `eas init`, the Apple Developer account (APNs key, team id), the hosted `dev` project and the invite domain.

**Phase 2 (coin wallet & ledger):** the plan is `docs/plans/phase-2-coin-wallet-ledger.md` (merged as #20; 4 PRs, decisions D1–D12, open questions Q1–Q8, human steps H0–H4). No teammate has approved the plan yet (§0.2); it was started anyway at Catcher's request on 2026-11-10.

- **PR 1** (`feat/db-wallet-ledger`): migration 0002 (accounts, ledger, `post_txn`, `open_user_account`, `claim_refill`, `ledger_invariant`, `claim_profile` now opens the wallet), RLS, pgTAP 177/177. Merged as #23.
- **PR 2** (`feat/api-wallet`): `POST /profile/claim` now needs `rulesVersion` and grants 1,000 coins in the same transaction; `POST /wallet/refill`; `ECONOMY` and `RULES_VERSION` in `game-core/src/config.ts`; the 1,000-step randomized ledger test. Deno: 37 unit + 72 integration. Merged as #24.
- **PR 3** (`feat/app-wallet`): Wallet tab (balance, history, refill with cooldown), the balance on Home, live balance over Realtime. Verified on the iOS simulator (screenshots in `docs/evidence/phase-2/`). Merged as #25.
- **PR 4** (`feat/app-rules`): the full rules page from `src/lib/rules-content.ts` with "Rules version 1", and the acceptance line in onboarding. Verified on the iOS simulator. Task 2.6 is ticked on this branch, which completes Phase 2 (all of 2.1–2.6).
- **Next:** the Phase 3 plan (`docs/plans/phase-3-match-engine.md`). The rules text describes matches, ratings and the guardrail before those features exist: re-read it when Phases 3 and 7 land, and bump `RULES_VERSION` if a rule changes meaning.

**Phase 3 (match engine with `dev_tap`):** the plan is `docs/plans/phase-3-match-engine.md` (8 PRs, decisions D1–D18, open questions Q1–Q9, human steps H0–H5; merged as #27). No teammate has approved it; started at Catcher's request on 2026-11-11.

- PR 1 `game-core` (contract, rng, economy, elo, guardrail, settlement, `dev_tap`, ADR 0004) · PR 2 migration 0003 (match tables, RLS, `get_match_view`) · PR 3 migration 0004 (stake lock, settle, refund, round functions; invariant test extended) · PR 4 challenge and match routes · PR 5 migration 0005 + the sweep · PR 6 Home, New Challenge, Challenge detail · PR 7 match screen, `dev_tap`, Results · PR 8 invites with a challenge (optional).
- **PR 1** (`feat/game-core-foundations`, tasks 3.1 and 3.2): Appendix A constants, `types.ts`, `rng.ts`, `economy.ts`, `elo.ts`, `guardrail.ts`, `settlement.ts`, `dev_tap`, the registry, ADR 0004. Vitest 95/95 in `game-core`. Merged as #28.
- **Plan Q1 is still open:** ROADMAP §10.2-A said `dev_tap` is unrated, the Phase 3 accept line says ratings update after a `dev_tap` match. PR 1 uses the plan's default (rated) and ADR 0004 records it. If the team says unrated, flip `rated` in `games/registry.ts` and revert the §10.2-A line.
- ADR 0004 adds to §8 (a 3 s countdown before every round; a forfeit ends the match at once), makes `dev_tap` rated, gives the sweep its own secret and renumbers the later migrations (content is 0006, quick-match 0007). Tell the team.

- **PR 2** (`feat/db-matches`, task 3.3): migration 0003 (`matches`, `match_secrets`, `match_players`, `match_actions`, `ratings`, `integrity_flags`, RLS, the five `games` rows, `match_view_for`, `get_match_view`, `get_my_match_views`). pgTAP 240/240. Merged as #29.
- **PR 3** (`feat/db-match-functions`, task 3.4): migration 0004 (`lock_stake`, `settle_match`, `refund_match`, the challenge functions, the round functions, `settle_context`). pgTAP 378/378; the randomized ledger test now runs challenges, accepts, settlements, draws, forfeits and voids. Merged as #30.
- **PR 4** (`feat/api-matches`, task 3.5 and most of 3.8): `POST /challenges`, `/challenges/:id/respond`, `/challenges/:id/cancel`, `GET /matches/:id`, `POST /matches/:id/start`, `/action`, `/forfeit`; inline settlement (`lib/match-engine.ts`), the guardrail, four pushes, `apiGet` in the app. Deno: 74 unit + 103 integration. Smoke-tested through the served function. Merged as #31.
- **PR 5** (`feat/api-sweep`, tasks 3.6 and the rest of 3.8): migration 0005 (`sweep_due`, `invoke_sweep`, the `pg_cron` job `versus-sweep`), `POST /internal/sweep` behind `SWEEP_SECRET`, the README runbook. pgTAP 412/412; Deno 82 unit + 110 integration. The real schedule was tried locally: cron fired, the route answered 200, an overdue challenge expired and an unplayed match was voided. Merged as #32.
- **Human step for hosted projects (H3):** the sweep is off until `SWEEP_SECRET` (function secret) and the Vault secrets `sweep_secret` and `api_url` are set. See README, "Scheduled sweep".
- Through the API a forfeit settles the match at once, so "both forfeited → void" only happens in the sweep (neither played in time).
- A tapped challenge or match push opens Home until the match screens exist (PRs 6 and 7): see `use-push-registration.ts`.
- **PR 6** (`feat/app-challenges`, first half of task 3.7): Home with the four match lists, New Challenge (friend → game → stake with pot / fee / payout and the guardrail cap), Challenge detail (accept, decline, cancel), a Challenge button on each friend, live updates over Realtime. App tests 94. Verified on the iOS simulator against a second user driven through the API (`docs/evidence/phase-3/3.7-ios-01..06`). Merged as #33.
- **PR 7** (`feat/app-match`, second half of task 3.7): the match screen (brief, Start, 3-2-1 countdown on the server clock, the round, "Checking your score…", Connection lost / Try again), the `dev_tap` renderer, Results, and wallet history rows that open their match. `matchRoute()` in `lib/match-view.ts` decides which screen a match opens. App tests 118. Verified on the iOS simulator: a 50-coin match won (+40, house +10, `ledger_invariant()` 0) (`docs/evidence/phase-3/3.7-ios-07..13`). Merged as #34.
- **Phase accept on one simulator is done; on two phones it is still open (H5).** Forfeit, Rematch, a relaunch after killing the app mid-round, and "Connection lost" / Try again were tried on the simulator afterwards (`3.7-ios-14`, `-15`).
- **Fix after PR 7** (`fix/match-sync-cold-start`, merged as #35): the Realtime sync for matches and the wallet moved from the tabs layout to the root layout. Before, a result opened by a deep link on a cold start never updated when the other player finished.

**Phase 4 (Darts + Darts Bot):** the plan is `docs/plans/phase-4-darts-and-bot.md` (5 PRs, decisions D1–D18, open questions Q1–Q9, human steps H0–H6), on the branch `docs/phase-4-plan`. Not yet approved by a teammate, and no code is written.

- PR 1 `feat/game-core-darts` (4.1: board, sway, module, integrity rules, ADR 0005) · PR 2 `feat/api-darts` (4.3: migration `0006_darts.sql`, registry entry, `record_integrity_flags`) · PR 3 `feat/app-darts` (4.2: the Skia renderer) · PR 4 `feat/darts-bot` (4.4: bot, heatmaps, calibration, `docs/ai/darts-bot-calibration.md`) · PR 5 `feat/app-darts-practice` (4.5). The server wiring is built before the renderer.
- **Needs a team answer before it can be ticked:** task 4.2's accept line names a mid-range Android phone, and the project is iOS only (plan Q1). The plan contains no Android work.
- **Tell Arman:** Phase 4 adds two files under `scripts/` (`build-bot-heatmaps.ts`, `calibrate-darts-bot.ts`) next to his open PR #4, without touching its package files (plan D15, Q6).
- The plan proposed `0006_darts.sql`. ADR 0005 (written for `feat/darts-word-race`) took the numbers instead: 0006 `darts_word_race`, 0007 `word_race_boards`, content is 0008, quick-match 0009. Update the plan's PR 2 before using it.

- **Visual refresh** (`feat/app-visual-refresh`, 2026-11-29, not a roadmap task): a theme and shared components, and every screen restyled with them; a second pass added dark mode, the system tab bar, the Kanit display face and motion. Styling only. PR #39. Screenshots in `docs/evidence/ui-refresh/`. Merged, with #37, #2 and #4, on 2026-11-29. A third pass (`feat/app-ui-detail`) fills the empty space: a record strip, head-to-head lines (`lib/match-stats.ts`), and "what happens next" steps.

- **Darts + Word Race** (`feat/darts-word-race`, 2026-12-02; merged as #41, together with the redesigned sign-in code email): built at Catcher's request with no teammate-approved plan (the Phase 4 plan was not approved; Phase 6 has none). ADR 0005 records the rules it had to decide.
  - `game-core`: `games/darts/` (board, sway, module) and `games/word-race/` (grid, solver, module), both rated. Vitest 135.
  - Server: migration 0006 (enables both games, `word_race_boards` with no client access), 0007 (200 generated boards), `lib/game-content.ts` (`loadContent` picks the board on accept). pgTAP 425; Deno 84 unit + 120 integration.
  - App: `src/games/darts/` (Skia board, touch-hold-lift throw) and `src/games/word-race/` (swipe grid). App tests 139. Both played on the iOS simulator against a scripted second user, light and dark: coins, fee and ratings settled, `ledger_invariant()` 0 (`docs/evidence/games/`).
  - Ticked: 4.1 and 6.2. **Not built:** darts integrity flags (4.3), the bot and practice (4.4, 4.5), the annealer and write-up (6.1), missed words and live mode (6.3), a dart flight animation.
  - Known rough edge: a touch that starts while the previous dart's answer is still on its way is ignored (one dart in the air at a time).
  - The rules page does not mention either game's tiebreak yet.

- **Going public** (`chore/public-prep`, 2026-12-05, not a roadmap task): Catcher wants the repo public as a portfolio piece. The prep removed the CIS 370 cheat sheet from the tree, added `LICENSE` (all rights reserved, no open-source license) and rewrote the top half of `README.md` for outside readers; the developer quickstart below it is unchanged. A search of every commit on all 44 branches and of the 42 PR descriptions found no keys, tokens or real addresses. **The repo is still private**: see the open decision below.

- **`demo/mvp` is reference only** (the 2026-11-11 presentation slice: wallet, `dev_tap` match, demo bot). Never merge it; Phases 2 and 3 redo that work with tests first and review.

**iOS only (Catcher, 2026-11-10):** the rest of the roadmap targets iOS. Do not spend time on Android builds, the emulator or Android evidence. The Android config stays in the repo untouched. The roadmap's Android acceptance items (0.7, 1.1, §13) need a team decision or an ADR before they are rewritten.

**Open blockers / decisions**

- [ ] The review rule was changed by Catcher alone on 2026-11-10. Tell Zach, Jackson and Arman, and confirm the team agrees (ROADMAP §0.11).
- [ ] Sign-out fails for a session whose user no longer exists (seen on the simulator after a database reset). Find out which step throws in `src/lib/sign-out.ts` and make sign-out always clear the local session.
- [ ] Who owns the paid Apple Developer account? Task 0.7 needs it for iOS device builds and TestFlight (§14 #6).
- [ ] The pitch deck is not in the repo yet. Save it as `docs/spec/versus-minigames-deck.pdf`. (The CIS 370 cheat sheet was removed from the repo on 2026-12-05; it is still in the git history.)
- [ ] Confirm the real demo date and adjust §11.1 to match.
- [ ] Before the repo is made public: Zach, Jackson and Arman agree; the course allows it; and someone decides whether two things may stay in the git history (the cheat sheet PDF, and the author email on the merge commits made on github.com). If either must go, publish a fresh repo with filtered history: GitHub keeps the old commits on the pull request refs even after a rewrite. After the flip, turn on secret scanning, push protection and Dependabot alerts.

**Spec gaps found in review (resolve them in the Phase 5 plan and record the fix in an ADR)**

- **Trivia round length exceeds the 120 s cap.** The worst case under §9.3 is a 3 s first reveal + 10 × 11.5 s timeouts + 9 × 1.5 s gaps = about 131.5 s. That is more than `LIMITS.MAX_ROUND_MS` (120 s, §3.9). Even fast play takes about 116.5 s plus network round trips.
- **Trivia has no explicit timeout or skip action.** A question only "times out" when an answer arrives, and `choice` must be 0–3. Add `{ type: 'timeout', q }` (or `choice: null`) so an idle player can advance.
- **Early answers can score above the per-question max.** Questions are sent before `revealAt`, so an answer that arrives early makes `serverMs` negative. Then `t < 0` and the points go above 150 (an answer 2 s early scores 160). Fix: reject answers with `serverMs < 0`, and clamp `t` to `[0, 10_000]`. That clamp also stops the score from going below 100 for slow correct answers.

## Non-negotiables (§3): stop and ask before any exception

1. **No real money.** No Stripe, no purchases, no cash-out, no coin transfers between users, in any form.
2. **Server-authoritative.** Clients send inputs only (aim, release time, answer choice, word). No API accepts a score.
3. **Skill only.** Every seeded element (sway, question set and order, grid, rack) is identical for both players.
4. **Equal stakes**, locked in escrow before either player can start.
5. **Fee** = `floor(pot × 10%)`, paid to the house. Winner gets `pot − fee`. A draw refunds both stakes in full with no fee.
6. **Money writes are server-only.** Clients get no writes on `accounts`, `ledger_*`, `matches`, `match_players`, `match_actions`, `match_secrets` or `ratings`. RLS is on for **every** table.
7. **The ledger is append-only and double-entry.** Each transaction's entries sum to 0. User and escrow balances are never negative. `ledger_invariant()` = 0.
8. **`game-core` is pure and deterministic.** No React, no Supabase, no `Math.random`, no `Date.now`, no `any`.
9. **Rounds are 2 minutes or less.** Hidden info (seeds, answers, word lists) stays server-side. Opponent scores stay hidden in async mode until the viewer finishes.
10. **Distribution:** dev builds, TestFlight internal testing and EAS internal distribution only.
11. **Every AI-assisted change gets a `PROMPT_LOG.md` entry** (Appendix B).
12. **TypeScript `strict: true` everywhere.** Every match stores `rules_version`.
13. **EV numbers are informational only.** Never recommend a stake or nudge toward a bigger one.

## Working agreement (§0)

- **Scope:** build only what §2 marks in scope. Anything on the out-of-scope list means you say so and ask first. That list includes stranger matchmaking, tournaments, leaderboards, chat, ML anti-cheat, bots for games other than darts, stake recommendations, a web app and public store release.
- **Plan, then build:** each phase starts with `docs/plans/phase-<n>-<slug>.md` (exact files, interfaces, tests, steps). Wait for a teammate's approval before executing it.
- **Tests first** for everything in `packages/game-core` and for every SQL function that moves coins.
- **Locked decisions** change only through a human-approved ADR in `docs/decisions/`. These are the stack (§4), the schema shape (§7), and the economy and match rules (§8).
- **After every task:**
  1. Run `pnpm lint && pnpm typecheck && pnpm test`, plus `supabase test db` if SQL changed.
  2. Tick the box in `ROADMAP.md` §11.
  3. Append a `PROMPT_LOG.md` entry.
  4. Make a Conventional Commit (`feat:` / `fix:` / `test:` / `chore:`).
  5. Update **Current status** above.
- **Evidence before "done":** include the test output, or a screenshot for UI work.
- **Library APIs:** check the official docs for the versions pinned in ADR 0002, not memory. Expo, Supabase, Skia and Reanimated change often.
- **Reviews:** `main` requires a PR and green CI (`js`, `functions`, `db`). A teammate's approval is not required to merge (changed by Catcher on 2026-11-10; before that it was one review, and two for the ledger, settlement or RLS). For a PR that touches the ledger, settlement or RLS, ask a teammate to look at it; the request does not block the merge. #20 and #21 were merged with an admin override before the rule changed.
- **Course write-ups:** when a §10.4 feature lands, add `docs/ai/<topic>.md` covering the concept, the lecture, how we applied it, and measured results.
- **Secrets:** use `.env.local` for the app and `supabase secrets` for functions. The service-role key never ships in the app.

## Stack (locked, §4)

TypeScript (strict) · pnpm workspaces (`node-linker=hoisted`) · Expo + Expo Router + `expo-dev-client` · TanStack Query · Zustand · React Native Skia + Reanimated + Gesture Handler · Matter.js (pool, server-side) · Supabase (Postgres + RLS, email-OTP Auth, Realtime, one `api` Edge Function on Hono, `pg_cron` + `pg_net`) · Vitest / pgTAP / `deno test` / Maestro · GitHub Actions + EAS · Sentry · Codespaces devcontainer.

## Architecture in brief (§5)

- **Write path:** every mutation goes through the `api` Edge Function. It verifies the JWT, loads state with the service-role client, runs `game-core`, then calls **one SQL function that writes everything in one transaction**.
- **Read path:** the app reads its own rows with `supabase-js` under RLS. Match detail goes through `get_match_view()`, which redacts the opponent's score and state.
- **Live path:** the app gets Postgres Changes on `matches`, plus a private Broadcast channel `live:<matchId>` that only `api` writes to.
- **Shared rules:** `packages/game-core` runs authoritatively on the server and for previews and the practice bot on the phone. Task 0.3 is the critical spike that proves it imports in both Metro and Deno.

## Where things live (§6)

| Path | What |
|---|---|
| `apps/mobile/` | Expo app: `app/` routes, `src/games/<game>/` renderers + registry, `src/api/` typed client |
| `packages/game-core/` | Pure rules: `types.ts` (GameModule contract, §9.0), `config.ts` (Appendix A), `rng.ts`, `economy.ts`, `elo.ts`, `guardrail.ts`, `games/`, `ai/darts-bot.ts`, `integrity/` |
| `supabase/` | `migrations/0001…0009`, `seed.sql`, `tests/` (pgTAP), `functions/api/` (Hono) + `functions/_shared/` |
| `scripts/` | Trivia generate/review, board annealer, bot heatmaps and calibration, tamper suite, void-match |
| `content/` | `trivia/{pending,approved}`, `wordlists/` |
| `docs/` | `spec/`, `decisions/` (ADRs), `plans/` (one per phase), `ai/` (course-concept write-ups), `demo-script.md` |
| `web/` | Landing page + `apple-app-site-association` + `assetlinks.json` for invite links |

## Key numbers (from Appendix A / §8; `config.ts` is the code source of truth)

- **Economy:**
  - Starter grant: 1,000 coins. Refill: +500 when the balance is below 50, at most once per 24 h.
  - Stakes run from 10 to 500 in steps of 5. Pot = 2 × stake. Fee = 10%.
  - Expected value: `EV = stake × (1.8p − 1)`. Break-even is p ≈ 55.6%, about +39 Elo.
- **Elo:** start at 1200. K = 40 for the first 15 rated games, then 20. Rated: challenges and quick-match (`dev_tap` included, ADR 0004). Unrated: practice.
- **Guardrail:**
  - Gap labels: Even < 100, Tough 100–299, Long shot ≥ 300.
  - A gap of 300 or more shows a warning that must be confirmed. A gap of 500 or more caps the stake at `min_stake`.
  - If either player has fewer than 5 rated games, the stake is capped at 100.
- **Timers:** 24 h to respond, 24 h to play, every round starts 3 s after `/start` (ADR 0004), round deadline = start + limit + 5 s grace. Live mode: both players ready within 120 s, then a 3 s countdown. The sweep runs every minute.
- **Games:**
  - `dev_tap`: 5 s of tapping, dev builds only.
  - Darts: 9 darts, max 540, 90 s.
  - Trivia: 10 questions, ≤ 10 s each, max 1,500.
  - Word Race: 4×4 grid, 90 s, boards with 50–80 words.
  - Pool: 10 shots or 120 s, stretch goal.
- **Darts Bot:** 5 levels at Elo 800 / 1000 / 1200 / 1400 / 1600. Calibrated so the stronger of two adjacent levels wins about 76% of the time.

## Conventions

- Game ids are snake_case (`word_race`). Folders are kebab-case (`word-race/`).
- SQL is snake_case. TypeScript is camelCase. React components are PascalCase.
- Keep files small with clear homes. Game-specific code goes in that game's folder on both client and server. Shared rules go in `game-core`.

## Commands (fill in as Phase 0 lands)

```bash
pnpm install                                # Node 26 LTS + pnpm 12 (packageManager pins it)
pnpm lint && pnpm typecheck && pnpm test   # after every task
pnpm format                                 # Prettier write (CI runs pnpm format:check)
pnpm exec supabase start                    # local stack (needs Docker / OrbStack running)
pnpm exec supabase test db                  # pgTAP, whenever SQL changes
cd supabase/functions/api && deno task lint && deno task check && deno task test   # api Edge Function
pnpm dev:api                                # local API: lean Supabase (db + kong + edge runtime) + serve `api`; keep it running
pnpm dev:api:auth                           # Phase 1+: same plus GoTrue, PostgREST, Mailpit (sign-in works); keep it running
pnpm test:api:up                            # stack for API integration tests (no edge runtime); writes api/.env.test.local
cd supabase/functions/api && deno task test:integration   # needs pnpm test:api:up first
pnpm dev:api:stop                           # stop the local Supabase stack
curl http://127.0.0.1:54321/functions/v1/api/health   # expect {"status":"ok",…,"gameCore":"0.1.0"}
pnpm --filter @versus/mobile ios            # build + run dev build on the iOS simulator
pnpm --filter @versus/mobile android        # build + run dev build on the Android emulator
pnpm --filter @versus/mobile start          # Metro for an installed dev build
pnpm dlx expo-doctor                        # (in apps/mobile) Expo dependency health check
pnpm dlx eas-cli@27.4.1 <cmd>               # (in apps/mobile) EAS CLI. Not a dependency, per EAS docs
```

- The Supabase CLI is a pinned repo devDependency. Use `pnpm exec supabase …`, not a global install.
- pnpm settings (`nodeLinker: hoisted`, overrides) live in `pnpm-workspace.yaml`. pnpm 12 ignores them in `.npmrc`.
- pnpm 12 refuses packages published less than 24 h ago (`minimumReleaseAge`). Keep that policy on. If an install fails on it, resolve to the previous patch or wait.
- pnpm 12 blocks dependency install scripts. Allow or deny each one in `pnpm-workspace.yaml` `allowBuilds` with a comment (`@sentry/cli` is denied: its optional platform package already ships the binary).
- After bumping native (Expo) packages, regenerate the git-ignored native folders: `CI=1 pnpm exec expo prebuild --clean --platform ios` (in `apps/mobile`). A stale `Podfile.lock` makes `pod install` fail.
- Server code imports `game-core` ONLY through `supabase/functions/_shared/game-core.ts` (ADR 0001). The CLI's import walker also scans comments, so never write an example `import`/`export … from` line in a comment there.
- API integration tests leave users and profiles in the local database, and pgTAP file 011 expects an empty `profiles` table. Run `pnpm exec supabase db reset` before `pnpm exec supabase test db` if you ran them first.
- Sign-in codes sent by the local stack land in Mailpit: `http://127.0.0.1:54324`.
- Every `api` route except `GET /health` attaches `requireUser(deps)` (ADR 0003). The route-table test in `app.test.ts` fails for one that forgets.
- The app needs `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `apps/mobile/.env.local` and throws at startup without them. Local values come from `pnpm exec supabase status`.
- Start Metro for a simulator check with plain `pnpm --filter @versus/mobile start`. With `CI=1`, Metro does not watch files and keeps serving the old bundle.
- Expo Router guards: give `Stack.Protected` an explicit `redirectTo`. The default target is the anchor route (`index`), and when that is guarded too the app shows "Unmatched Route".
- App unit tests (Vitest) cover only pure modules in `apps/mobile/src/**/*.test.ts`: a test must not import React Native or Expo code.
- iOS screens inside a stack with a header: give a `ScrollView` `contentInsetAdjustmentBehavior="automatic"`, or its top content hides under the translucent header.
- The Versus dev build is installed on the **iPhone 17** simulator (not the 17 Pro). A Metro from an earlier session may already hold port 8081 and serve this checkout; a second `start` then lands on 8082 and the app ignores it.
- A `dev_tap` round is over 8 s after Start (3 s countdown + 5 s), which is less than the time between two tool turns. To tap during a round on the simulator, put Start, a wait (`perl -e 'select(undef,undef,undef,3.6)'`) and the taps in **one** turn; calls in one turn run in order.
- Simulator typing through the tool drops characters when sent as one string: send one character per call. Taps sent in parallel also collide: send them one at a time.
- Realtime sync hooks (`useMatchesSync`, `useWalletSync`) live in the root layout, not the tabs layout: a deep link or a push on a cold start can open a screen with the tabs never mounted. Put anything that must run on every signed-in screen there.
- To test a lost connection on the simulator, `docker pause supabase_kong_versus-minigames` (requests then time out after 10 s) and `docker unpause` it again. To open a screen directly: `xcrun simctl openurl booted "versus://match/<id>"`.
- Colours, fonts, spacing and corner sizes come from `apps/mobile/src/theme` and the shared pieces (`Button`, `Card`, `FactRow`, `Avatar`, `BoutCard`, `SkeletonRows`) from `apps/mobile/src/ui`. A screen never carries its own hex value or button style.
- The app follows the phone's light or dark appearance. Colour tokens are `DynamicColorIOS` pairs, so they work in a static StyleSheet. The native stack header does not follow a dynamic colour: give it `useStackHeader()` (plain values from the colour scheme). Check a screen in both appearances: `xcrun simctl ui booted appearance dark`.
- The tab bar is the system one (`expo-router/native-tabs`) with SF Symbols. It brings no header, so each tab draws its own title, and it insets scroll views itself: use `contentInsetAdjustmentBehavior="automatic"`, never manual safe-area padding, in a tab.
- The display face is Kanit ExtraBold Italic, loaded in the root layout (`fonts.display`). It is for titles, scores and coin amounts only; labels, buttons and data stay on the system font.
- Motion uses Reanimated (CSS transitions for press feedback, `entering` for the two authored moments). Do not add an entrance to ordinary screens or lists.
- A shell `EXPO_PUBLIC_*` override does not beat `apps/mobile/.env.local`. To point a simulator run at the local stack without editing that file, write the three values to a git-ignored `apps/mobile/.env.development.local`, restart Metro with `--clear`, and delete the file afterwards.
- The app's API types come from `supabase/functions/api/contract.ts` through `apps/mobile/src/api/types.ts` (type-only re-export). Add a route's path to `ApiPath` in `src/api/client.ts`.
- To check a two-person flow on one simulator, create the second user with `createTestUser` from `supabase/functions/api/integration/stack.ts` and drive it with `curl` against the served `api` function.
- Navigation right after a root guard flips gets overridden by the guard's redirect. Navigate from a screen or layout that only mounts in the new state (the invite resume lives in `(tabs)/_layout.tsx` for this reason).
- Test a deep link on the simulator with `xcrun simctl openurl booted "versus://i/<code>"`.
- `INVITE_HOST` (app build) and `INVITE_BASE_URL` (API secret) turn on https invite links. Unset, links use `versus://`.
- `pod install` fails with "Unicode Normalization not appropriate for ASCII-8BIT" when the shell has no UTF-8 locale. Run it with `LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8`.
- The EAS project is `@catcher-dev/versus-minigames`; its id is committed in `app.config.ts` (`EAS_PROJECT_ID_COMMITTED`), so push registration is on. A dev build made before that change still has no project id: rebuild it.
- `EXPO_ACCESS_TOKEN` (optional API secret) is only needed if the team turns on Expo's enhanced push security.
- Format function code with Prettier (`pnpm format`), never `deno fmt`: it rewrites every file to double quotes.
- A plain `raise exception '…'` in plpgsql also has SQLSTATE `P0001`. An API error code is told apart from an internal refusal by its message, never by the SQLSTATE.
- Match integration tests use `friendsPair` and `FAST_GAMES` from `integration/match-helpers.ts`: the real `dev_tap` with a 600 ms window and no countdown. `AppDeps.games` and `AppDeps.roundLeadMs` are the seams.
- The match routes never read a score from a request. A new game only needs a registry entry (`AppDeps.games`): the routes call `validate`, `apply`, `score` and `isFinished` on it.
- The sweep is off locally (no secrets). To move time in a test, call `sweep_due` with a later `p_now` through the service client, then `POST /api/internal/sweep` (`integration/sweep.test.ts`). It works through every due match in the shared database, so assert only on your own match and users, never on the house balance.
- `pg_cron` and `pg_net` are created by migration 0005. `net.http_request_queue` is readable by any database login, which is why the sweep has its own secret and never sends the service key.
- Replay a failed ledger invariant run with `LEDGER_SEED=<n> deno task test:integration`; `LEDGER_STEPS=<n>` changes its length.
- Tests share one local database: never read "all rows" of a table through supabase-js, the API caps a response at 1,000 rows. Filter by the ids the test created.
- `pnpm dev:api:auth` now also runs Realtime: the Wallet tab's live balance needs it.
- A simulator session left over from before a `db reset` cannot sign out ("Couldn't sign out"). Clear it with `xcrun simctl keychain booted reset` and relaunch the app.
- The app's debug screen says "server unreachable" when the local API isn't running. Start it with `pnpm dev:api` (Docker on), then tap Check again.
- `pnpm test:api:up` does nothing useful while only `supabase db start` is running (the CLI sees a running stack and the env file comes out without `API_URL`). Run `pnpm dev:api:stop` first.
- The `games` rows are seeded by migration 0003. A pgTAP test must not insert a game or expect `dev_tap` to be the only one.
- A game that needs database content when a challenge is accepted returns it from `loadContent` in `api/lib/game-content.ts`; the match routes stay untouched.
- Rebuild the Word Race boards with `node scripts/build-word-boards.ts` (it rewrites migration 0007 from `content/wordlists/`). Same seed, same boards. Never edit 0007 by hand, and never rewrite it once a hosted project has applied it: add a new migration.
- `FAST_GAMES` in the integration tests spreads the real `GAMES`. The sweep settles every due match in the shared database, so a test registry that lacks a game makes other tests' sweeps fail.
- A renderer in `src/games/<game>/` gets a new `publicState` object after every server answer; both new games use that as the "answer arrived" signal.
- `BoutCard` scores shrink to stay on one line (Word Race scores have four or five digits).
- The app's `.env.local` points at the hosted `dev` project. A new game or migration is invisible there until someone runs the deploy steps in `docs/dev-environments.md`.
- Docker comes from OrbStack (`~/.orbstack/bin/docker`). If `docker info` fails, run `orb start`. For pgTAP only, `pnpm exec supabase db start` is lighter than a full `supabase start`.

## ROADMAP.md section index

§0 working agreement · §1 product and journeys · §2 scope, cut order and never-cut list · §3 global constraints · §4 stack · §5 architecture + API routes · §6 repo layout · §7 data model, SQL functions, RLS · §8 match lifecycle, settlement, timers, economy, EV · §9 game specs and the GameModule contract · §10 AI (Elo, guardrail, Darts Bot, integrity, course concepts §10.3–§10.5) · §11 calendar, workstreams, Phases 0–9 · §12 testing strategy · §13 V1 definition of done · §14 open decisions · Appendix A constants · B prompt-log template · C PR template · D demo script · E original CLAUDE.md stub

---

## Full roadmap (imported)

@ROADMAP.md
