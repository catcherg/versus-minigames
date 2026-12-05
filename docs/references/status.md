# Project Status

Live working state for Versus Minigames. Update "Current Snapshot" at the end of every task. Tick task checkboxes in `ROADMAP.md` §11, not here.

## Current Snapshot

| Field | Value |
|-------|-------|
| **Current phase** | Darts and Word Race merged on `main` (#41, 2026-12-02); Phases 4 and 6 are partial. Phase 3 has all 7 PRs (#28-#34) and tasks 3.1-3.8 ticked, staying partial until two-phone accept (H5). Phase 2 is complete (#23-#26). Phase 1 code is on `main` (#11-#21); two-phone tests for 1.4 and 1.5 remain open. |
| **Repo contents** | `apps/mobile` (Expo SDK 58, Skia Darts + Word Race + `dev_tap`), `packages/game-core` (135 Vitest tests), `supabase/` (migrations 0001-0007, 425 pgTAP tests, `api` Edge Function with 84 unit + 120 integration Deno tests), ADRs 0001-0005. |
| **Next step** | Deploy migrations 0006-0007 and `api` to hosted `dev` (app `.env.local` points there). Then: reconcile Phase 4 plan (`docs/plans/phase-4-darts-and-bot.md`) with ADR 0005 migration numbers, complete remaining Phase 4 items (integrity flags 4.3, Darts Bot 4.4, practice 4.5), Phase 3 H5 two-phone accept, and open human steps for Phase 0 and Phase 1 (1.4/1.5). |

## Open Blockers

- [ ] **Sign-out after DB reset:** Sign-out fails for a session whose user no longer exists (seen on simulator after `db reset`). Trace which step throws in `apps/mobile/src/lib/sign-out.ts` and ensure sign-out always clears local session.
- [ ] **Paid Apple Developer account:** Needed for task 0.7 (iOS device builds, TestFlight, APNs key, team ID; `ROADMAP.md` §14 #6).
- [ ] **Hosted `dev` deploy:** Migrations 0006-0007 and updated `api` function are not yet deployed to hosted `dev` (`docs/dev-environments.md`).
- [ ] **Hosted sweep secrets (H3):** Sweep is off on hosted projects until `SWEEP_SECRET` (function secret) and Vault secrets `sweep_secret` and `api_url` are configured (`README.md`, "Scheduled sweep").

## Spec Gaps Found in Review

Resolve these in the Phase 5 (Trivia) plan and record the fix in an ADR:

- **Trivia round length exceeds 120 s cap:** Worst case under §9.3 is `3 s + 10 x 11.5 s + 9 x 1.5 s = ~131.5 s` > `LIMITS.MAX_ROUND_MS` (120 s, §3.9). Fast play is already ~116.5 s plus network latency.
- **Trivia has no explicit timeout/skip action:** Questions only advance when an answer arrives and `choice` must be 0-3. Add `{ type: 'timeout', q }` (or `choice: null`) so idle players advance.
- **Early answers can score above max:** Because questions are sent before `revealAt`, an early answer makes `serverMs` negative (`t < 0`), scoring >150. Fix: reject `serverMs < 0` and clamp `t` to `[0, 10_000]` (also prevents scores <100 for slow correct answers).

## Known Rough Edges

- **Darts touch-in-flight:** A touch starting while the previous dart's server answer is in flight is ignored (one dart in the air at a time).
- **Rules page:** Does not yet document Darts or Word Race tiebreaks. Re-read `apps/mobile/src/lib/rules-content.ts` and bump `RULES_VERSION` when rules change meaning.
- **Phase 3 Q1 (open):** `dev_tap` is currently rated (ADR 0004). To revert to unrated, flip `rated` in `packages/game-core/src/games/registry.ts` and update §10.2-A.

## Phase History

- **Phase 0 (Foundations):** ADRs 0001-0002, shared-code spike, CI (`js`/`functions`/`db`), branch protection, devcontainer, EAS/Sentry prep merged (#5-#9). Remaining human steps: 0.4 Codespace timing test, 0.7 EAS/Sentry device builds.
- **Phase 1 (Accounts & Social, `docs/plans/phase-1-accounts-social.md`):** All 8 PRs (#11-#21) on `main`. Migration 0001, `getClaims` API auth (ADR 0003), email-code sign-in, onboarding, Friends tab, invite links + `web/`, Expo push notifications. Remaining human steps: two-phone tests for 1.4 and 1.5.
- **Phase 2 (Wallet & Ledger, `docs/plans/phase-2-coin-wallet-ledger.md`):** Complete on `main` (#23-#26). Migration 0002, double-entry ledger, 1,000-step randomized invariant test, Wallet tab with Realtime balance, full Rules page (v1).
- **Phase 3 (Match Engine, `docs/plans/phase-3-match-engine.md`):** All 7 PRs (#28-#34) + cold-start Realtime fix (#35) on `main`. `game-core` foundations (ADR 0004), migrations 0003-0005, match routes, `pg_cron` sweep, Home/Challenge/Match/Results screens with `dev_tap`. Remaining: H5 two-phone accept.
- **Visual Refresh (#39, #40, 2026-11-29):** Theme tokens (`apps/mobile/src/theme`), shared UI components (`apps/mobile/src/ui`), dark mode, native tab bar, Kanit display font, motion, record strip, head-to-head lines. Evidence in `docs/evidence/ui-refresh/`.
- **Darts & Word Race (#41, 2026-12-02):** Built directly on Phase 3 (ADR 0005). Added `games/darts/`, `games/word-race/`, migrations 0006-0007 (200 boards), `loadContent`, Skia Darts and swipe Word Race renderers. Ticked 4.1 and 6.2. Not built yet: darts integrity flags (4.3), bot/practice (4.4, 4.5), annealer write-up (6.1), missed words/live mode (6.3), dart flight animation. Note: Phase 4 plan (`docs/plans/phase-4-darts-and-bot.md`) still references `0006_darts.sql` and must be updated before execution (content is now 0008, quick-match 0009).
- **Public Prep (#43, 2026-12-05):** Added `LICENSE` (all rights reserved), rewrote top half of `README.md` for outside readers, scrubbed public docs.
