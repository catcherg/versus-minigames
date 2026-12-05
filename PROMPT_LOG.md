# Prompt Log

One entry per AI-assisted PR, using the template in `ROADMAP.md` Appendix B. Each entry records what the AI produced and what the team changed. The demo uses these entries to show how the work split between AI and humans.

## 2026-11-04 · PR #1 · Add ROADMAP.md and CLAUDE.md project brain
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5)
- **Prompt:** Analyze the V1 roadmap, add it to CLAUDE.md so it can serve as the working project brain, and connect this environment to the GitHub repo.
- **What the AI produced:**
  - `ROADMAP.md`: a verbatim copy of the team's final roadmap.
  - `CLAUDE.md`: a quick-reference layer covering status, blockers, the non-negotiables, the working agreement, stack, architecture, repo map, key numbers and a section index. It imports `ROADMAP.md` in full with `@ROADMAP.md`.
  - The review of the roadmap found three Trivia spec gaps, now listed in `CLAUDE.md`: the worst-case round exceeds 120 s, there is no timeout/skip action, and early answers can score above 150.
  - This log file.
- **What we changed and why:** Nothing yet. Pending review.
- **Tests added:** None (docs only).
- **Share:** mostly AI

## 2026-11-04 · PR #3 · Phase 0 Foundations plan
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5)
- **Prompt:** Read ROADMAP.md §0–§10 and §11 Phase 0, then write `docs/plans/phase-0-foundations.md` covering tasks 0.1–0.7 (files, configs, interfaces, tests, verification commands, step order), grouped into small PRs, with every human-only step marked. Plan only, no code.
- **What the AI produced:**
  - `docs/plans/phase-0-foundations.md`: a prerequisites check, the PR map (a–e), task-by-task steps, a human-checkpoint table (H0–H10) and a risks table.
  - Key choices: `game-core` uses explicit `.ts` import extensions so Deno can import it directly; a single `_shared/game-core.ts` bridge with an esbuild fallback; ESLint rules that enforce `game-core` purity (§3.8); a `development-simulator` EAS profile as the Apple-account fallback.
  - `CLAUDE.md` status update.
- **What we changed and why:** Nothing yet. Pending review.
- **Tests added:** None (docs only).
- **Share:** mostly AI

## 2026-11-04 · PR #5 · Phase 0 (a): monorepo scaffold + versions ADR
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5)
- **Prompt:** Execute the approved Phase 0 plan, starting with the prerequisites check, task 0.1 (scaffold) and task 0.2 (versions ADR), with versions looked up in official sources rather than memory.
- **What the AI produced:**
  - Root workspace: `package.json` (lint/typecheck/test/format scripts), `pnpm-workspace.yaml`, strict `tsconfig.base.json`, ESLint flat config, Prettier, `.editorconfig`, `.nvmrc`, `.gitignore` (env, Supabase, EAS and Sentry files), `.env.example`.
  - `packages/game-core` with a test-first `GAME_CORE_VERSION`. ESLint purity rules ban `Math.random`, `Date.now`, `new Date()`, `any`, and React/Supabase/Expo imports (each one shown failing on purpose).
  - `apps/mobile`: the Expo SDK 58 template stripped to a minimal Stack + home screen, `app.config.ts` (bundle id `com.versusminigames.app`, scheme `versus`), and the §4 stack packages installed via `expo install`.
  - `supabase/` from `supabase init` (Supabase CLI pinned as a devDependency) plus a pgTAP smoke test.
  - `docs/decisions/0002-versions.md`, README, CLAUDE.md commands and status.
- **What we changed and why:**
  - TypeScript stays on 6.0.3, not 7.0: typescript-eslint supports only `<6.1.0`.
  - ESLint stays on 9.39.5, not 10: `eslint-config-expo`'s plugins declare ESLint 9 at most.
  - `nodeLinker: hoisted` moved from `.npmrc` (as the plan said) to `pnpm-workspace.yaml`. pnpm 12 ignores the setting in `.npmrc`, so the plan was wrong for this pnpm version.
  - pnpm 12's 24 h `minimumReleaseAge` rejected Expo patches published the day before. We kept the policy on and resolved five packages one patch back (follow-up noted in ADR 0002).
  - Routes live in `apps/mobile/src/app/` (the SDK 58 template convention), not `apps/mobile/app/` as ROADMAP §6 sketched.
  - Removed the template's `.claude/settings.json` (it enabled a Claude plugin), web-only files, the demo screens and the template LICENSE.
  - Homebrew's Supabase tap failed because the Command Line Tools are outdated, so the Supabase CLI is a pinned npm devDependency instead (better for CI anyway).
  - On 2026-11-07, once they were older than 24 h, the five held-back Expo patches were bumped (`expo-doctor` 20/20). The git-ignored `ios/` folder was regenerated with `expo prebuild --clean` because its old `Podfile.lock` pinned the previous `ExpoModulesCore`.
  - OrbStack (Docker) hung at VM creation until a macOS update was installed. `.claude/worktrees/` was added to `.gitignore` for local agent worktrees.
- **Tests added:** `packages/game-core/test/version.test.ts` (2 passing), `supabase/tests/database/000_smoke.test.sql` (pgTAP, passing). Boot evidence: `docs/evidence/phase-0/0.1-ios-simulator-boot.png`. The Android boot is still pending.
- **Share:** mostly AI

## 2026-11-07 · PR #6 · ci: GitHub Actions for lint, typecheck, tests, pgTAP and Deno (task 0.5)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5), run as a parallel subagent in its own git worktree
- **Prompt:** Implement task 0.5 from `docs/plans/phase-0-foundations.md`: `.github/workflows/ci.yml` with jobs `js`, `functions` and `db`. Check each action's current major version. Use the Node/pnpm/Deno/Supabase CLI pins from ADR 0002. The Deno job must pass cleanly until task 0.3 adds `supabase/functions/api/deno.json`.
- **What the AI produced:** `.github/workflows/ci.yml`:
  - `js`: `pnpm install --frozen-lockfile`, format:check, lint, typecheck, Vitest.
  - `functions`: a detect step, then `deno lint` / `deno check` / `deno test` on Deno 2.9.8.
  - `db`: `pnpm exec supabase db start` + `supabase test db`.
  - Workflow-level `permissions: contents: read`, concurrency cancel-in-progress, job timeouts.
- **What we changed and why:**
  - Updated the action majors from the plan after checking each repo's releases: checkout v4→v7, pnpm/action-setup v4→v6, setup-node v4→v7. setup-deno stays on v2.
  - Dropped `supabase/setup-cli` in favour of `pnpm exec supabase`, so the CLI version comes only from the lockfile.
  - Added a detect step because `hashFiles()` isn't allowed in a job-level `if:`.
  - The worktree started on `main`, so the agent explicitly branched from `chore/scaffold`. The main session rebased it onto the latest scaffold and opened the PR stacked on #5.
- **Tests added:** none (CI config). Verified locally: format:check, lint, typecheck and Vitest pass in a fresh worktree; the YAML parses; the detect logic works with and without `deno.json`. The first CI run on this PR was green: `js` 49 s, `functions` 7 s (skipped as designed), `db` 2m12s (pgTAP on the runner).
- **Branch protection (applied 2026-11-07 with Catcher's explicit OK, via `gh api`):** `main` requires a PR with 1 approving review, dismisses stale approvals, and requires the checks `js`, `functions` and `db` with branches up to date. Conversations must be resolved. No force-pushes or deletions. Admins are not enforced, so the repo admin can still repair a broken `main`.

## 2026-11-07 · PR #8 · Shared-code spike: api Edge Function + game-core bridge (task 0.3)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5). Built by a parallel subagent in its own git worktree; the main session verified it live.
- **Prompt:** Implement Phase 0 plan Task 0.3, plan A:
  - a Hono `api` function with `GET /api/health`;
  - the `_shared/game-core.ts` bridge;
  - a mobile debug screen;
  - Android dev-only cleartext;
  - ADR 0001.
  Research the Supabase docs on importing outside `supabase/functions`.
- **What the AI produced:**
  - `supabase/functions/_shared/game-core.ts` and `supabase/functions/api/*` (Hono 4.13.16, `deno.json` tasks, `deno.lock`, 3 Deno tests).
  - `[functions.api]` in `config.toml`.
  - `apps/mobile/src/api/health.ts`, `src/app/debug.tsx` and a `__DEV__` link to it.
  - `APP_VARIANT`-gated `usesCleartextTraffic`, local API URLs in `.env.example`, an ESLint `@/` alias resolver, `docs/decisions/0001-shared-code.md`.
- **What we changed and why:**
  - The agent read the Supabase CLI 3.0.0 source and found its import walker also scans comments. An example import line in a bridge-file comment would have broken `functions serve`, so it rewrote the comment and added a "walker hygiene" rule to ADR 0001.
  - Used `export default { fetch }` (from the current Supabase docs) instead of the plan's `Deno.serve`.
  - The main session ran the live check on edge-runtime v1.77.9: `/health` returns `gameCore` 0.1.0 and the runtime accepts the v5 lockfile, so no esbuild fallback is needed.
  - The iOS simulator check found the debug screen's rows hidden under the translucent iOS 26 header. Fixed with a `ScrollView` and `contentInsetAdjustmentBehavior="automatic"`.
- **Tests added:** `supabase/functions/api/app.test.ts` (health body, bridge semver, 404). Evidence: the curl output in ADR 0001 and `docs/evidence/phase-0/0.3-ios-debug-versions-match.png`. The Android debug screen is pending.
- **Share:** mostly AI

## 2026-11-07 · PR #9 · EAS build profiles + Sentry (task 0.7 prep)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5). A parallel subagent built it in its own git worktree, and the main session reviewed it and rebuilt the iOS dev client.
- **Prompt:** Prepare task 0.7 without any accounts:
  - install `@sentry/react-native` for SDK 58, with its config plugin and `getSentryExpoConfig`;
  - an `initSentry()` that does nothing without a DSN, plus a dev-only "Send test error" button;
  - `eas.json` (development, development-simulator, preview), and the EAS project id from env without a fake id;
  - env examples and gitignore entries.
  Check the current Sentry and EAS docs for the pinned versions.
- **What the AI produced:**
  - `apps/mobile/eas.json`, `metro.config.js` and `src/lib/sentry.ts`.
  - `app.config.ts`: the Sentry plugin with org/project from env, upload skipped without `SENTRY_AUTH_TOKEN`, `extra.appVariant`, and `extra.eas.projectId` from `EAS_PROJECT_ID` or a committed constant.
  - `Sentry.wrap` in `_layout.tsx` and a test-error button on `debug.tsx`.
  - `.env.example` (root + app), `.gitignore` additions and ADR 0002 rows.
- **What we changed and why:**
  - pnpm 12 blocked `@sentry/cli`'s postinstall (`ERR_PNPM_IGNORED_BUILDS`). It is denied in `allowBuilds`, after checking that the script only downloads a fallback binary.
  - Node 26.7.0 and pnpm 12.16.1 are pinned in `eas.json`, because the SDK 58 build images default to Node 22 and pnpm 11.
  - Uses `eas env:set`, since `env:create` is deprecated in eas-cli 27.4.1.
  - `channel: preview` was dropped until expo-updates is installed.
  - `eas init` can't write to a dynamic config, so the project id goes into a committed constant by hand.
  - The main session rebuilt the iOS dev client with the new native module to confirm the app still boots.
- **Tests added:** none (no mobile test runner yet). Evidence:
  - lint, typecheck, test and format all pass; `expo-doctor` 20/20;
  - `expo config` checked with and without `APP_VARIANT`;
  - `expo export` succeeds for iOS and Android with no Sentry env;
  - the prebuild check shows upload disabled without a token;
  - the iOS simulator rebuild boots.

  The Sentry event itself needs a DSN, which is a human step.

## 2026-11-07 · PR #7 · Codespaces devcontainer and dev environment docs (task 0.4)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5), run as a parallel subagent in its own git worktree
- **Prompt:** Implement task 0.4 per `docs/plans/phase-0-foundations.md`:
  - a devcontainer (Node 26, pnpm 12.16.1, Deno 2.9.8, Docker-in-Docker, no Supabase CLI feature);
  - a README quickstart (macOS, tests, app env, Codespaces);
  - `docs/dev-environments.md` (local/dev/demo, phones, human-only hosted setup, secrets, the onboarding test).
  Verify image tags and feature ids at execution time. No Docker, no credentials.
- **What the AI produced:** `.devcontainer/devcontainer.json`, `.devcontainer/post-create.sh`, an expanded `README.md` Quickstart, `docs/dev-environments.md`.
- **What we changed and why:**
  - Diverged from the plan sketch after checking the registries. docker-in-docker is now major 4 and needs `moby: false` on the Debian trixie image.
  - Switched the Deno feature from devcontainers-community to devcontainers-extra. The former turns on Deno, and makes it the default formatter, for the whole workspace.
  - Dropped the Supabase CLI feature (it's a pinned devDependency) and replaced `corepack enable` with `npm i -g pnpm@12.16.1` (Node 25+ has no Corepack). Added 54322 to the forwarded ports.
  - The worktree started on `main`, so the agent branched from `chore/scaffold`. The main session reviewed the docs for secrets, rebased onto the latest scaffold and opened the PR stacked on #5.
- **Tests added:** none (config and docs). `pnpm format:check`, lint, typecheck and test all pass. The config is validated with `@devcontainers/cli` 0.90.0 `read-configuration`. The Codespace build and timing are a human step and not done yet.
- **Share:** mostly AI

## 2026-11-07 · PR #10 · Phase 1 Accounts & Social Graph plan
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5), run as a subagent in its own git worktree. It was paused once by an API usage limit and then resumed.
- **Prompt:** Write `docs/plans/phase-1-accounts-social.md` for tasks 1.1–1.5 in the Phase 0 plan's style:
  - a PR map, exact files, interfaces;
  - tests first: pgTAP for the 0001 migration and RLS, Deno API tests;
  - the 0001 SQL in full with explicit grants;
  - human steps marked, plus risks and open questions.
  Check the current docs for the pinned versions instead of relying on memory. Plan only, no code.
- **What the AI produced:** an 8-PR plan.
  - Migration 0001: RLS on every table, `revoke all` plus explicit grants, six server-only write functions, a push-token take-over trigger, and 114 pgTAP assertions.
  - API foundation: the token checked inside the function with `getClaims`, the publishable/secret keys, an HTTP error contract, ADR 0003, and Deno integration tests against a lean local stack.
  - App: the session split across SecureStore entries, `Stack.Protected` gating, onboarding, the Friends tab, invite deep links with `web/` link-verification files, and Expo push.
  - Human steps H0–H13, a risks table, open questions Q1–Q15, and the deviations from ROADMAP §7/§11.
- **What we changed and why:**
  - The main session reviewed the plan for scope (no out-of-scope features) and secrets (placeholders only), and checked that the RLS policies and grants match the ROADMAP §7 RLS table.
  - Pending review and answers to Q1–Q15.
- **Tests added:** none (plan only). The plan specifies pgTAP files 010–015 and the Deno unit and integration tests.
- **Share:** mostly AI

## 2026-11-07 · PR #11 · Phase 1 PR 1: migration 0001 + RLS + pgTAP
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5). A subagent built it in its own git worktree (resumed once after a session restart). The main session ran pgTAP.
- **Prompt:** Implement Phase 1 PR 1 (`feat/db-social-schema`) exactly as `docs/plans/phase-1-accounts-social.md` specifies: pgTAP tests first, then migration 0001, using the plan's defaults for Q1–Q15.
- **What the AI produced:**
  - `supabase/tests/database/010`–`015` (113 assertions; 114 with the smoke test).
  - `supabase/migrations/0001_games_profiles_social.sql`: 5 tables, RLS on every table, explicit grants starting from `revoke all`, the push-token take-over trigger, and 6 service-role-only write functions.
  - The SQL is copied verbatim from the plan. The fixtures for 012, 013 and 015 were written from the plan's prose.
- **What we changed and why:**
  - pgTAP was run on both commits: the tests-only commit failed (`relation "public.profiles" does not exist`), and the migration commit passed 114/114.
  - A mutation check (RLS off on `invites`) made two tests fail, so the RLS tests do catch that regression.
  - The agent's two flagged risks (the `public.friendships.accepted_at` reference, an unexpected function in `public`) did not occur.
  - Rebased onto `main` after #5 merged.
- **Tests added:** 010_social_schema, 011_profiles_rls, 012_friendships_invites_rls, 013_push_tokens_rls, 014_profile_friend_functions, 015_invite_functions.
- **Share:** mostly AI

## 2026-11-10 · PR #13 · Phase 1 PR 2: API auth foundation + POST /profile/claim
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Continue the implementation of phase 1." The session picked PR 2 (`feat/api-auth-profile`) from `docs/plans/phase-1-accounts-social.md` and stacked it on PR #11, which is still waiting for its two reviewers.
- **What the AI produced:**
  - `_shared/env.ts` (new API keys first, legacy fallback) and `_shared/supabase.ts` (service client, `getClaims` token verifier).
  - `api/`: `contract.ts`, `errors.ts`, `deps.ts`, `middleware.ts` (`requireUser`, `readJsonObject`), `routes/profile.ts`, `createApp(deps)`, a 4,096-byte body limit.
  - Code-only OTP email templates and a higher local email rate limit in `config.toml`.
  - Root scripts `dev:api:auth` and `test:api:up`; the CI `functions` job now runs the integration tests against a lean local stack.
  - ADR 0003 (API auth and keys).
- **What we changed and why:**
  - Tests first: the unit tests failed on missing modules, and the integration tests failed with 500 until the route called `claim_profile`.
  - The plan expected new users to get the "confirmation" email. Locally (`enable_confirmations = false`) they get "magic_link", so the OTP test accepts either Versus subject. Both templates point at the same code-only file.
  - The plan's `AppDeps` was trimmed to the two fields this PR uses, and `expoAccessToken` was left out of `ServerEnv` until PR 8.
  - Added tests beyond the plan: API keys as bearer tokens are rejected, a body cannot name another user's id, clients cannot call `claim_profile` directly, a wrong OTP code does not sign in.
  - Found while running: the API integration tests leave rows that break pgTAP file 011 (it expects an empty `profiles` table). Documented `supabase db reset` before pgTAP instead of touching PR 1's RLS tests.
  - Checked through the real Edge Runtime: `/health` 200, `/profile/claim` 401 without a token and 200 with one. The local runtime sets only the legacy key names, which ADR 0003 records.
- **Tests added:** `app.test.ts` (10), `errors.test.ts` (6), `env.test.ts` (4), `integration/profile.test.ts` (13), `integration/auth-otp.test.ts` (2).

## 2026-11-10 · PR #14 · Phase 1 PR 3: app email-code sign-in, secure session, gating
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Start PR 3" (`feat/app-auth` from `docs/plans/phase-1-accounts-social.md`). Mid-task: "stop the implementation for androids here. We will only focus on iOS for the remainder of the roadmap."
- **What the AI produced:**
  - `src/lib/chunked-storage.ts` (session split across SecureStore entries, two slots so a failed write keeps the old value), `secure-store-kv.ts`, `env.ts`, `supabase.ts`, `query-client.ts`, `sign-out.ts`.
  - `src/auth/session-provider.tsx`, `email-otp.ts`, shared styles.
  - Screens `(auth)/sign-in.tsx` and `(auth)/verify.tsx`, guards in the root layout, a temporary signed-in home with Sign out.
  - Vitest for the app's pure modules; the env var renamed to `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the examples and docs.
- **What we changed and why:**
  - Tests first: both test files failed on missing modules before the code existed.
  - The plan's guards showed "Unmatched Route" when signed out, because the default redirect target (`index`) is itself guarded. Fixed with explicit `redirectTo` on both guards, found on the simulator.
  - The plan's `lock: processLock` option is deprecated in supabase-js 2.118 (runtime warning), so it was dropped.
  - After a wrong code the field lost focus (it is disabled while checking). It now takes focus back.
  - `signOut` uses scope `local` (this phone only) and reports a failure instead of pretending it worked.
  - Android verification was stopped at Catcher's instruction: iOS only from here on.
  - On this branch alone the local email still carries a link, because the code-only template is in PR #13. The simulator run used a code from the local admin API.
- **Tests added:** `chunked-storage.test.ts` (13), `email-otp.test.ts` (3). Manual iOS simulator run: sign in, wrong code, restart keeps the session, sign out, restart stays signed out.
## 2026-11-07 · PR #11 · Phase 1 PR 1: migration 0001 + RLS + pgTAP
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5). A subagent built it in its own git worktree (resumed once after a session restart). The main session ran pgTAP.
- **Prompt:** Implement Phase 1 PR 1 (`feat/db-social-schema`) exactly as `docs/plans/phase-1-accounts-social.md` specifies: pgTAP tests first, then migration 0001, using the plan's defaults for Q1–Q15.
- **What the AI produced:**
  - `supabase/tests/database/010`–`015` (113 assertions; 114 with the smoke test).
  - `supabase/migrations/0001_games_profiles_social.sql`: 5 tables, RLS on every table, explicit grants starting from `revoke all`, the push-token take-over trigger, and 6 service-role-only write functions.
  - The SQL is copied verbatim from the plan. The fixtures for 012, 013 and 015 were written from the plan's prose.
- **What we changed and why:**
  - pgTAP was run on both commits: the tests-only commit failed (`relation "public.profiles" does not exist`), and the migration commit passed 114/114.
  - A mutation check (RLS off on `invites`) made two tests fail, so the RLS tests do catch that regression.
  - The agent's two flagged risks (the `public.friendships.accepted_at` reference, an unexpected function in `public`) did not occur.
  - Rebased onto `main` after #5 merged.
- **Tests added:** 010_social_schema, 011_profiles_rls, 012_friendships_invites_rls, 013_push_tokens_rls, 014_profile_friend_functions, 015_invite_functions.
- **Share:** mostly AI

## 2026-11-10 · PR #16 · Phase 1 PR 4: onboarding, tabs shell, profile screen
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Build PR 4" (`feat/app-onboarding` from `docs/plans/phase-1-accounts-social.md`), on a branch that merges the unmerged PRs #13 and #14.
- **What the AI produced:**
  - `src/api/`: `types.ts` (type-only re-export of the server contract), `api-error.ts`, `client.ts` (`apiPost`), `profile.ts`.
  - `src/lib/username.ts`, `src/hooks/use-my-profile.ts`, `src/components/rules-summary.tsx`.
  - Screens: `onboarding.tsx` (three steps), `rules.tsx` (stub), `(tabs)/_layout.tsx`, `(tabs)/index.tsx`, `(tabs)/profile.tsx`.
  - Root layout with three states: signed out, signed in without a profile, signed in with one.
- **What we changed and why:**
  - Tests first for the pure parts (username and display-name rules, API error parsing).
  - The plan rendered the stack while the profile was still loading. With explicit redirects that can loop, so the stack now mounts only once the state is known, with a spinner before and a retry view when the profile can't be read.
  - Found on the simulator and fixed: the rules page's top content was hidden under the iOS header; the username field inherited the code field's wide letter spacing; the Profile tab glyph rendered as a colour emoji.
  - `Tabs` is imported from `expo-router/js-tabs`, because the export from `expo-router` is marked deprecated in SDK 58.
  - Tab icons are text glyphs, so the PR adds no dependency.
  - Not run on the simulator: sign in again as an existing user (lands on Home by the same guard as a relaunch), the offline retry view, and the server-side `username_taken` path (the screen blocks a taken name before submit).
- **Tests added:** `username.test.ts` (6), `api-error.test.ts` (3). Manual iOS run with screenshots `docs/evidence/phase-1/1.2-ios-*.png`.
- **Share:** mostly AI

## 2026-11-10 · PR #15 · Phase 1 PR 5: friends API
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Start PR 5" (`feat/api-friends` from `docs/plans/phase-1-accounts-social.md`), stacked on PR #13.
- **What the AI produced:** `routes/friends.ts` with `POST /api/friends/request`, `/respond` and `/remove` (one RPC each to the PR 1 SQL functions), the friend types in `contract.ts`, and `integration/friends.test.ts`.
- **What we changed and why:**
  - Tests first: all route tests failed with 404 before the routes existed.
  - Added tests beyond the plan's table: responding with no request, declining an accepted friendship, withdrawing a pending request, a third user trying to accept or remove someone else's pair, every route without a token, and direct client writes or RPC calls being refused.
  - The route checks the shape of what the SQL functions return and answers `internal` for anything unexpected, instead of passing database output through.
  - Checked through the real Edge Runtime: all three routes answer 401 without a token.
- **Tests added:** `integration/friends.test.ts` (17). The unit route-table test now covers the three new routes automatically.
- **Share:** mostly AI

## 2026-11-10 · PR #17 · Phase 1 PR 6: Friends tab
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Build PR 6" (`feat/app-friends` from `docs/plans/phase-1-accounts-social.md`), on a branch that merges the unmerged PRs #15 and #16.
- **What the AI produced:**
  - `src/lib/friendships.ts` (`classifyFriendships`, `escapeLikePrefix`), `src/api/friends.ts`, `src/hooks/use-friends.ts`, `src/hooks/use-username-search.ts`.
  - `src/components/friend-row.tsx` and the `(tabs)/friends.tsx` screen; the Friends tab in the tabs layout.
- **What we changed and why:**
  - Tests first for the pure parts: which list a friendship row belongs to, newest-first order, and escaping of the `_` wildcard in username search.
  - Search results show the relationship (Add, Requested, Accept, Friends) instead of always offering Add.
  - After any action the list is refetched even when the action failed, since a failure usually means the list was out of date.
  - The invite button in the empty state is left for PR 7, so the empty text only mentions search.
  - Verified with one simulator plus two users driven through the API. Not run on the simulator: Decline, Cancel on a sent request, and the error messages.
- **Tests added:** `friendships.test.ts` (9). Manual iOS run with screenshots `docs/evidence/phase-1/1.3-ios-*.png`.
- **Share:** mostly AI

## 2026-11-10 · PR #18 · Phase 1 PR 7: invite links
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Build PR 7" (`feat/invites` from `docs/plans/phase-1-accounts-social.md`), stacked on PR #17.
- **What the AI produced:**
  - API: `lib/invite-code.ts`, `routes/invites.ts` (`POST /api/invites`, `/api/invites/accept`), contract types, and `inviteBaseUrl` / `randomBytes` / `now` in the injected dependencies.
  - App: `src/lib/invite-code.ts`, the pending-invite store, `src/api/invites.ts`, the Invite button (system share sheet), the `/i/[code]` screen, the resume hook, and `INVITE_HOST` → iOS Associated Domains in `app.config.ts`.
  - `web/`: landing page, invite page, `apple-app-site-association`, `_headers`, `_redirects`, and a README with the human steps.
- **What we changed and why:**
  - Tests first on both sides: invite-code and invites API tests failed before the routes existed; the app's code-parsing and store tests failed before those modules existed.
  - **Bug found on the simulator:** after a new user finished onboarding, the app stayed on Home instead of returning to the invite. The resume ran in the root layout at the moment the guards switched, and the guard's redirect overrode it. It now runs from the tabs layout, which only mounts once the switch is done. Re-run with a second new user: fixed.
  - Removed the scroll inset I had added to onboarding in PR 4: it pushed the centred form down.
  - Android App Links (`assetlinks.json`, the intent filter) were left out: iOS only, per Catcher on 2026-11-10.
  - Added tests beyond the plan: collision retry and double collision, code trimming, bad bodies, direct client writes refused, and the invite staying usable after a no-profile attempt.
  - Not run on the simulator: "Not now", an expired or already-used invite, and the signed-in-without-profile entry state. Real `https://` links cannot be tested without the domain and Apple team id.
- **Tests added:** `lib/invite-code.test.ts` (5), `integration/invites.test.ts` (16), `src/lib/invite-code.test.ts` (3), `src/stores/pending-invite.test.ts` (7). Manual iOS run with screenshots `docs/evidence/phase-1/1.4-ios-*.png`.
- **Share:** mostly AI

## 2026-11-10 · PR #19 · Phase 1 PR 8: push notifications
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Build PR 8" (`feat/push` from `docs/plans/phase-1-accounts-social.md`), stacked on PR #18.
- **What the AI produced:**
  - Server: `_shared/push.ts` (Expo push sender, batches of 100, 3 s timeout, removes dead tokens, never throws), wired into the API's dependencies; `/friends/request` sends "Friend request: @name wants to be friends" for a new request only.
  - App: `expo-notifications` 58.1.8; `src/lib/push.ts` (register, watch for token changes, unregister), `src/lib/push-logic.ts`, `src/hooks/use-push-registration.ts`; a foreground notification handler; sign-out removes this device's token first.
- **What we changed and why:**
  - Tests first: the sender and friend-request push tests failed before the code existed; so did the app's `push-logic` tests.
  - The plan asked for permission before checking the EAS project id. The order is swapped, so a build without a project id never shows a pointless prompt.
  - A tapped notification only opens routes from an allowlist, and the navigation runs from the tabs layout (the lesson from PR 7's guard race).
  - Android notification channel setup was left out: iOS only, per Catcher on 2026-11-10.
  - `pod install` failed until it ran with a UTF-8 locale; noted in `CLAUDE.md`.
  - **Found while checking on the simulator, fixed here:** an invite that one person opened and never answered was offered to the next person who signed in on the same phone (sign-out now clears it), and onboarding had no way to sign out (added "Use a different email").
  - Verified on the simulator: the rebuilt app starts with the native module; with no project id it logs "Push is off" and shows no prompt; sign-out still works; "Not now" on an invite clears it.
  - **Not verified anywhere:** getting a real token, the `push_tokens` row from a device, a delivered push, and tap-to-open. Those need `eas init`, an APNs key and a physical iPhone.
- **Tests added:** `push.test.ts` (9), 3 more in `integration/friends.test.ts`, `integration/push.test.ts` (4), 1 in `env.test.ts`, `src/lib/push-logic.test.ts` (5).
- **Share:** mostly AI

## 2026-11-10 · PR #20 · Phase 2 plan: coin wallet and ledger
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "lets write the phase 2 plan" (ROADMAP §11 Phase 2, tasks 2.1–2.6).
- **What the AI produced:** `docs/plans/phase-2-coin-wallet-ledger.md`: 4 PRs (migration 0002 + RLS + pgTAP, wallet API + randomized invariant test, Wallet tab, rules page), with the full migration SQL and pgTAP files, decisions D1–D12, open questions Q1–Q8 and human steps H0–H4.
- **What we changed and why:**
  - The plan reuses the ledger SQL from the `demo/mvp` shortcut where it held up, and fixes what the demo skipped: the profile, account, grant and rules acceptance are one transaction; refill, wallet history, RLS tests and the randomized invariant test are added.
  - Stricter than Phase 1: `service_role` gets read-only access to the wallet tables, so only the money functions can write them.
  - Found while planning: Phase 1 PRs 5–8 never reached `main` (stacked merges). Recorded as human step H1.
  - Nothing in the plan has been run. The SQL and the tests are unexecuted drafts until PR 1.
- **Tests added:** none (plan only).
- **Share:** mostly AI

## 2026-11-10 · PR #22 · Docs: review is no longer required to merge
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "commit and push every single PR we have made today into main", then remove the required-review rule and update the docs.
- **What the AI produced:** merged #21 (Phase 1 PRs 5–8) and #20 (Phase 2 plan) with an admin override after green CI; set required approvals on `main` from 1 to 0; updated ROADMAP §0.11, task 0.5 and Appendix C, `CLAUDE.md` and the Phase 2 plan to match.
- **What we changed and why:**
  - The AI confirmed before overriding the review rule and updating branch protection.
  - The plan-approval step (§0.2) was kept.
- **Tests added:** none (docs and a repo setting).
- **Share:** mostly AI

## 2026-11-10 · Phase 2 PR 1: migration 0002, wallet ledger + RLS + pgTAP
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "lets develope the phase 2 plan now" (`feat/db-wallet-ledger` from `docs/plans/phase-2-coin-wallet-ledger.md`).
- **What the AI produced:** `supabase/migrations/0002_wallet_ledger.sql` (accounts, ledger tables, append-only and sum-to-zero triggers, RLS, read-only grants, `post_txn`, `open_user_account`, `claim_refill`, `ledger_invariant`, a `claim_profile` that opens the wallet in the same transaction) and pgTAP files 020–023.
- **What we changed and why:**
  - Tests first: the four pgTAP files were committed and seen failing (no `accounts` table) before the migration was added. They then passed unchanged.
  - One Phase 1 test (010) named the old three-argument `claim_profile`; its signature was updated to the four-argument one.
  - Two refills at once for one user, run by hand in two database sessions: the second waited, then was refused with `refill_not_needed` (not `refill_cooldown` as the plan predicted, because the balance check runs first). One refill posted, balance 540, invariant 0. The plan text was corrected.
  - Not verified: Realtime delivery of `accounts` changes (only the publication membership is tested); that is checked in PR 3.
- **Tests added:** `020_wallet_schema` (7), `021_post_txn` (20), `022_grant_refill` (16), `023_wallet_rls` (20). Full pgTAP run: 177 assertions, all pass.
- **Share:** mostly AI

## 2026-11-10 · Phase 2 PR 2: wallet API, starter grant on claim, ledger invariant test
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Merge and start PR 2" (`feat/api-wallet` from `docs/plans/phase-2-coin-wallet-ledger.md`).
- **What the AI produced:**
  - `game-core/src/config.ts` with `ECONOMY` and `RULES_VERSION`.
  - `POST /profile/claim` requires `rulesVersion` and passes it to `claim_profile`, which opens the wallet and grants the coins in one transaction; `POST /wallet/refill`; three new error codes.
  - `integration/wallet.test.ts` (16) and `integration/ledger-invariant.test.ts` (1,000 random steps checked against an independent model).
  - The app's onboarding sends `rulesVersion` so sign-up keeps working.
- **What we changed and why:**
  - Tests first: the config test and the wallet tests failed before the code existed.
  - **Bug in the AI's own test, caught by running it:** the invariant test read every account and compared balances. Once the shared test database held more than 1,000 accounts, the API's row cap hid the newest ones and the test failed on a correct ledger. It now reads only its own accounts and asks the database for any negative balance. The wallet test helper had the same trap and was fixed too.
  - The first version of the test's pretend clock only moved forward, so repeat refills almost never hit the cooldown. The clock now lands anywhere in 48 h; a run posts about 100 refills and is refused by the cooldown 30 to 60 times, and the test fails if either count is zero.
  - The AI ran `deno fmt`, which rewrote the function code to double quotes. Reverted; the files are formatted with Prettier as before. Noted in `CLAUDE.md`.
  - Ledger-internal error codes (`insufficient_funds`, `ledger_unbalanced`) are deliberately not API codes yet: they reach a client as `internal`.
  - Smoke test through the served function: `/health` ok, `/wallet/refill` and `/profile/claim` answer 401 without a token. A signed-in refill was only run in process (integration tests), not through the served function.
- **Tests added:** `test/config.test.ts` (2), `integration/wallet.test.ts` (16), `integration/ledger-invariant.test.ts` (1), 2 in `errors.test.ts`. Invariant test passed with seeds 1, 20261110 and one random seed (15 to 22 s each).
- **Share:** mostly AI

## 2026-11-10 · Phase 2 PR 3: Wallet tab
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Merge, start PR 3" (`feat/app-wallet` from `docs/plans/phase-2-coin-wallet-ledger.md`).
- **What the AI produced:** `src/lib/wallet.ts` (history labels, coin formatting, refill state), `src/api/wallet.ts`, `src/hooks/use-wallet.ts` (queries, refill mutation, Realtime subscription to the user's own account row), `BalanceHeader`, the Wallet tab, the balance on Home; `dev:api:auth` now runs Realtime.
- **What we changed and why:**
  - Tests first for the pure logic: `wallet.test.ts` failed before the module existed.
  - Verified on the iOS simulator with a new user: sign-up shows 1,000 coins on Home and in Wallet; moving 951 coins out in the database changed the phone to 49 and showed the refill button **without touching the phone**; the refill gave 549 and a Refill row; draining again showed "Next refill" 24 hours later.
  - This run also confirmed PR 2's change on a real sign-up: `rules_accepted_version` is 1 for the new user.
  - **Found, not fixed:** a session left from before a database reset could not sign out ("Couldn't sign out. Try again."). Worked around by clearing the simulator keychain; recorded as an open item in `CLAUDE.md`.
  - Not run on the simulator: the refill error messages (server refusal), the history error and empty states, pull to refresh, and behaviour with Realtime switched off.
  - History rows with a match do not link anywhere yet (task 3.7).
- **Tests added:** `src/lib/wallet.test.ts` (14). Manual iOS run: `docs/evidence/phase-2/2.5-ios-01..04`.
- **Share:** mostly AI

## 2026-11-10 · Phase 2 PR 4: rules page and rules acceptance
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Merge, start PR 4" (`feat/app-rules` from `docs/plans/phase-2-coin-wallet-ledger.md`).
- **What the AI produced:** `src/lib/rules-content.ts` (seven sections built from `ECONOMY`, and `feeExample`), the full `rules.tsx` page ending in "Rules version 1", the line "By continuing you accept the rules (version 1)." and a `rules_version_mismatch` message in onboarding.
- **What we changed and why:**
  - Tests first: `rules-content.test.ts` failed before the module existed. It checks the fee examples against ROADMAP §8, the section list, the "no cash value" wording and that no text recommends a stake.
  - The AI first used `toLocaleString` for "1,000"; replaced with the app's own `formatCoins`, because `Intl` support differs between Hermes builds.
  - Verified on the iOS simulator with a second new user: the rules step shows the acceptance line, "Read the full rules" opens the page from onboarding and Back returns, and after "I agree" the database has `rules_accepted_version = 1` and a balance of 1,000.
  - The rules describe matches, ratings and the stake guardrail, which Phases 3 and 7 build. The text follows ROADMAP §8 and §10.2 and must be re-read when those land.
  - Not tested: the `rules_version_mismatch` message on a device (it needs an app older than the server), and the page with large font sizes.
- **Tests added:** `src/lib/rules-content.test.ts` (7). Manual iOS run: `docs/evidence/phase-2/2.6-ios-01..03`.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 plan
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), main session.
- **Prompt:** "Develop the phase 3 plan".
- **What the AI produced:** `docs/plans/phase-3-match-engine.md`: 8 PRs for tasks 3.1–3.8, with the `game-core` tests and code, the SQL for migrations 0003–0005, the pgTAP and integration test lists, the route handlers, the app screens, decisions D1–D18, open questions Q1–Q9 and human steps H0–H5. `CLAUDE.md` status updated.
- **What we changed and why:**
  - Read the current code and the `demo/mvp` slice first, and the Supabase docs for scheduling a function with `pg_cron` / `pg_net` / Vault and for Realtime Postgres Changes.
  - The AI found a contradiction in ROADMAP: §10.2-A says `dev_tap` is unrated, the Phase 3 accept line says ratings update after a `dev_tap` match. The plan defaults to rated and asks the team (Q1).
  - The AI's first draft of the settlement pgTAP file had two assertions that contradicted the plan's own rules (a tiebreak winner with equal scores; refunding a settled match). Both were corrected before the plan was saved, and the expected balances were added up by hand.
  - Nothing in the plan has been run: the SQL and tests are untested until each PR's "run until green" step.
  - Started using the plan's defaults.
- **Tests added:** none (plan only).
- **Share:** mostly AI

## 2026-11-11 · Phase 3 PR 1: game-core foundations and `dev_tap`
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start implementing Phase 3 … begin with PR 1 (`feat/game-core-foundations`, tasks 3.1 and 3.2)", following `docs/plans/phase-3-match-engine.md`.
- **What the AI produced:** in `packages/game-core`: the rest of Appendix A in `config.ts`, `types.ts` (the §9.0 contract and the registry types), `rng.ts` (cyrb128 → sfc32), `economy.ts`, `elo.ts`, `guardrail.ts`, `settlement.ts`, `games/dev-tap/index.ts`, `games/registry.ts`. `feeExample` in the app now calls `settleAmounts`; the API body limit is `LIMITS.MAX_ACTION_BYTES`. ADR 0004 and the ROADMAP / `CLAUDE.md` lines it decides.
- **What we changed and why:**
  - Tests first: the seven test files were written from the plan and run before any module existed (77 failing, 5 passing), then the code was added until all 95 passed.
  - The plan's `shuffle` used a destructuring swap, which does not typecheck under `noUncheckedIndexedAccess`; it is written as an explicit swap.
  - Two settlement tests were added to the plan's list: the tiebreak is not called when the scores differ, and a finished seat with no state throws.
  - `dev_tap` came from the `demo/mvp` module with one change: an action must be exactly `{ type: 'tap' }`, so `{ type: 'tap', taps: 99 }` is refused.
  - The plan named a `docs/decisions/0000-template.md` that does not exist; ADR 0004 follows the shape of ADR 0003.
  - Beyond the plan's list of ROADMAP edits, the task 3.6 text ("with the service key") was changed to the sweep secret, so it does not contradict §5.
  - Plan Q1 (is `dev_tap` rated?) is still open; the code uses the plan's default (rated) and ADR 0004 says how to flip it.
  - ADR 0001 check: with `pnpm dev:api` running, `curl …/api/health` answers `gameCore: 0.1.0`, and a 5,000-byte body gets `payload_too_large`, so the Deno side imports the larger package and reads `LIMITS` from it.
- **Tests added:** `packages/game-core/test/{rng,economy,elo,guardrail,settlement,dev-tap}.test.ts` and nine new cases in `config.test.ts` (95 tests in the package).

## 2026-11-11 · Phase 3 PR 2: match schema, RLS and read functions
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start PR 2" (`feat/db-matches`, task 3.3, from `docs/plans/phase-3-match-engine.md`).
- **What the AI produced:** `supabase/migrations/0003_matches_ratings.sql` (six tables, RLS, the append-only trigger on `match_actions`, the five `games` rows, `match_view_for`, `get_match_view`, `get_my_match_views`), pgTAP files `030_match_schema`, `031_match_rls`, `032_match_view`, and the two Phase 1 test fixes the seed needs (010 test 21, 012 test 9).
- **What we changed and why:**
  - Tests first: the three pgTAP files were written from the plan's lists and run before the migration existed (030 failed 28 of 30, 031 and 032 stopped at the missing tables).
  - The migration SQL is the plan's, unchanged. It passed on the first run, including `jsonb_agg(… order by …)` in a `language sql` function, which the plan had flagged as a risk.
  - `032_match_view` has 19 assertions, not the plan's 16: "match_not_found" is checked separately for a non-participant and an unknown id, through both `match_view_for` and `get_match_view`, and the caller's list is checked for two different users.
  - The first integration run failed with "missing API_URL". Cause: `pnpm test:api:up` after `supabase db start` does not start the other services. After `pnpm dev:api:stop` and a fresh start, 72/72 passed. Noted in `CLAUDE.md`.
  - Not covered: Realtime delivery of `matches` changes to only the two players is asserted by the publication and the SELECT policy, not by a live subscription (that is PR 6).
- **Tests added:** `030_match_schema.test.sql` (30), `031_match_rls.test.sql` (14), `032_match_view.test.sql` (19). pgTAP total 240.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 PR 3: stake lock, settlement, refund and round functions
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start PR 3" (`feat/db-match-functions`, task 3.4, from `docs/plans/phase-3-match-engine.md`).
- **What the AI produced:** `supabase/migrations/0004_match_functions.sql` (13 functions: lock, refund, settle, the challenge flow, the round functions, `settle_context`), pgTAP files `040_challenge_flow`, `041_settle_refund`, `042_round_functions`, and the extended `integration/ledger-invariant.test.ts`.
- **What we changed and why:**
  - Tests first: the three pgTAP files were run before the migration existed (all three stopped at the missing functions). The plan's SQL then passed all of them on the first run, and the plan's hand-added balances in 041 were right.
  - **A gap the plan missed:** `settle_match` accepted a ratings list naming only one player, or one player twice, and would have changed one rating (or one rating twice). Two tests were added first (they failed, and the bad call really settled the match), then the check: the list must name both players once, or be null.
  - The plan says accepting without a seed raises "a plain exception (not a `P0001` API code)". A plain plpgsql `raise exception` is also `P0001`; only the message differs. The test checks the message. Noted in `CLAUDE.md`, because the API must tell the two apart by message.
  - Invariant test: `spend` and `replay` were removed as planned. The fee is computed in the test from `ECONOMY.FEE_BPS`, not with `settleAmounts`, because this branch does not contain PR 1. Beyond the plan, each settle with a winner first tries to pay the loser and expects a refusal.
  - The old assertion "the run must hit the refill cooldown" was dropped: with real matches a refilled player rarely falls under 50 again inside one run (0 hits in four runs). pgTAP 022 covers the cooldown.
  - Runs: `LEDGER_SEED=1` and three random seeds (2103431654, 786652559, 736387895), 1,000 steps each, 15 to 17 s.
- **Tests added:** `040_challenge_flow.test.sql` (42), `041_settle_refund.test.sql` (48), `042_round_functions.test.sql` (48); pgTAP total 378. The invariant test gained eight operations.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 PR 4: challenge and match routes with inline settlement
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start PR 4" (`feat/api-matches`, task 3.5 and most of 3.8, from `docs/plans/phase-3-match-engine.md`).
- **What the AI produced:** `routes/challenges.ts`, `routes/matches.ts`, `lib/match-engine.ts` (context, round-over, settle loop, guardrail), `lib/match-context.ts` (parsers), `lib/match-pushes.ts`, `lib/ids.ts`; the contract types and 17 error codes; `integration/match-helpers.ts`, `challenges.test.ts` (12 tests), `matches.test.ts` (19 tests); unit tests for the parsers, pushes, ids and the settle loop; `apiGet` and the new paths in the app; the match routes in the app's push allowlist.
- **What we changed and why:**
  - Tests first: the parser, push and integration tests were written and seen failing (31 integration tests failed on missing routes) before the routes existed.
  - **The plan's "both forfeit → void" test cannot happen through the API.** A forfeit settles the match at once (ADR 0004), so the second player's forfeit gets `match_not_active`. Both players are only forfeited together by the sweep. The test forfeits both through the SQL function, as the sweep will, and checks that the next read voids and refunds; a second test checks the API behaviour.
  - The plan's test round of 300 ms left about 20 ms of slack for four taps. The helpers use 600 ms.
  - `parseSettleContext` allows a match with no player rows (a pending challenge); the plan's type had no room for it.
  - `respond` checks `not_recipient` before the guardrail, so the challenger never gets a guardrail answer about their own challenge.
  - The app: the plan only widened the push allowlist. A tap on a match push would have navigated to a screen that does not exist until PRs 6 and 7, so the tap opens Home for now.
  - `errors.test.ts` had a test that `insufficient_funds` is hidden as `internal`. It is an API code now (409); the test checks `ledger_unbalanced` and `ledger_bad_entry` instead, and a new test checks that the match functions' own refusals stay hidden.
  - The ledger test now takes the fee from `settleAmounts` (it could not before PR 1 was merged).
  - Smoke test through the served function with the real 5 s window and 3 s countdown: countdown 2,999 ms, a tap during it `round_not_started`, a forged tap `invalid_action`, 5 taps against 3, winner 1,040, loser 950, house +10, ratings 1220 / 1180, `ledger_invariant()` 0.
  - Seen in the smoke test: a round that ends by time gets `finished_at` when the server next hears from the player, capped at the deadline, not at the moment the window closed. Nothing reads it yet.
  - Not done: the plan asks to read the Hono 4.13 and supabase-js 2.118 docs and link them. The routes follow the patterns already in this repo (`c.req.param`, `rpc()` errors by `code` and `message`), and the tests exercise both; no docs were read.
- **Tests added:** Deno unit 37 → 74; integration 72 → 103; app 70 → 71.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 PR 5: the sweep and its pg_cron schedule
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start PR 5" (`feat/api-sweep`, task 3.6 and the rest of 3.8, from `docs/plans/phase-3-match-engine.md`).
- **What the AI produced:** `supabase/migrations/0005_sweep.sql` (`sweep_due`, `invoke_sweep`, the `versus-sweep` cron job), pgTAP `050_sweep` (34), `routes/internal.ts` with `requireSweepSecret`, `ServerEnv.sweepSecret` and `AppDeps.sweepSecret`, `routes/internal.test.ts`, `integration/sweep.test.ts` (7), the README section "Scheduled sweep", the ADR 0003 note.
- **What we changed and why:**
  - Before writing SQL, the extensions were checked in the local image: `pg_cron` 1.6.4 and `pg_net` 0.20.4 are available, Vault 0.3.1 is installed, and the real signatures of `cron.schedule`, `net.http_post` and `vault.create_secret` match the plan. The Supabase docs the plan asks for were not read; the database itself was the reference.
  - Tests first: `050_sweep` failed on the missing function, then passed with the plan's SQL.
  - **Changed from the plan:** steps 2 and 3 of `sweep_due` updated players through an unlocked join on `matches`, so a match being settled at that instant could still have a player marked forfeited. They now take a shared lock on each match first and skip a locked one. This cannot be tested in pgTAP (one session); it is by reading.
  - `net.http_request_queue` is readable by `authenticated` in the local image, which confirms why the sweep must not send the service key (ADR 0004).
  - pgTAP beyond the plan: with both Vault secrets set, `invoke_sweep` queues one POST to `/internal/sweep` carrying only the sweep secret.
  - One integration test expectation was wrong, not the code: a player who has finished may see the opponent's score so far, even while the opponent is still in their round (§3.11).
  - Added a test the plan did not list: a match with both rounds finished and no settlement is picked up by the sweep with no time passing.
  - The ledger test now closes the matches it opened (cancel or void), so the sweep tests do not inherit hundreds of them.
  - **Real schedule, locally:** with a generated `SWEEP_SECRET` in the git-ignored `supabase/functions/.env` and the two Vault secrets, a back-dated challenge and an unplayed match were closed 14 s later: `cron.job_run_details` "succeeded", `net._http_response` 200 `{"expired":1,"settled":0,"voided":1,"failed":0}`, both players back at 1,000, `ledger_invariant()` 0. Both `kong` and the container name resolve from the database container. The file and the Vault secrets were removed afterwards.
  - Not tested: the hosted projects (they do not exist yet), and a sweep under real concurrency.
- **Tests added:** pgTAP 378 → 412; Deno unit 74 → 82; integration 103 → 110.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 PR 6: Home, New Challenge and Challenge detail
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start PR 6" (`feat/app-challenges`, first half of task 3.7, from `docs/plans/phase-3-match-engine.md`).
- **What the AI produced:** `src/lib/match-view.ts` (view parser, Home sections, outcome, status line, stake range, error text), `src/api/matches.ts`, `use-matches` / `use-games` / `use-ratings`, `games/registry.ts`, `MatchRow`, `StakePicker`, the new Home, `challenge/new.tsx`, `challenge/[id].tsx`, a Challenge button on each friend, the Realtime sync for matches, push taps that open the challenge.
- **What we changed and why:**
  - Tests first: `match-view.test.ts` (21 tests) failed on the missing module, then passed.
  - **Not as the plan says:** the plan sends active and closed matches to `/match/<id>` and `/match/<id>/results`, which do not exist until PR 7. Every row and every match push opens `/challenge/<id>` for now, and an active match shows a short note. PR 7 has to switch these.
  - The stake picker starts at the game's minimum and moves only by ±5. The screen shows the range, the pot, the fee and what the winner receives, and why a cap applies. No preset, shortcut or suggested amount (§3.16).
  - `outcomeFor` takes the coin change from the server's `result`, never from a fee worked out on the phone; a test pins that.
  - The guardrail warning is shown before sending when the app can already see the gap, and again if the server asks for it.
  - Lint refused three non-null assertions in the test; replaced with a typed constant.
  - Verified on the iPhone 17 simulator with a real emailed code and a second user (`bob`) driven with `curl`: sent a 50-coin challenge from the app (balance 950, "Waiting"); bob challenged and declined through the API and both changes appeared **without touching the phone** (balance back to 1,000); accepted bob's 30-coin challenge; sent and cancelled a 10-coin one from the Friends button. Database afterwards: declined / active / cancelled, both balances 970, `ledger_invariant()` 0.
  - After the screenshots, the detail screen stopped repeating the "answer by" time for an incoming challenge. That one-line change was not looked at again on the simulator.
  - Not tested: the guardrail alert (it needs ratings 300 apart), a tapped push (push is off until `eas init`), large font sizes, the no-friends and not-enough-coins states. No docs were read for expo-router or TanStack Query; the screens follow the patterns already in the app.
- **Tests added:** `match-view.test.ts` (21), two `matchIdOf` cases in `push-logic.test.ts`; app total 71 → 94. Manual iOS run: `docs/evidence/phase-3/3.7-ios-01..06`.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 PR 7: match screen, dev_tap and results
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Start PR 7" (`feat/app-match`, second half of task 3.7, from `docs/plans/phase-3-match-engine.md`).
- **What the AI produced:** `lib/server-clock.ts`, `lib/action-queue.ts`, `hooks/use-match-round.ts`, `games/dev-tap/dev-tap-game.tsx`, `match/[id]/index.tsx`, `match/[id]/results.tsx`, `matchRoute()`, the API calls (`fetchMatch`, `startMatch`, `sendAction`, `forfeitMatch`), wallet history rows that open their match, and the route switches PR 6 left for this PR.
- **What we changed and why:**
  - Tests first: `server-clock.test.ts` and `action-queue.test.ts` (23 tests) failed on the missing modules, then passed.
  - Beyond the plan's queue rules: `not_playing` also ends the round, and an input refused as `round_not_started` is dropped without stopping the queue (it used no `seq`).
  - The number in the tap circle is the server's count from its last answer, so the player sees what will be scored. The app sends `{ type: 'tap' }` and nothing else.
  - Leaving mid-round: the plan asks for a confirmation on every way out. Here the back button and the back swipe are off while the clock runs, and a "Leave" link asks first. No `beforeRemove` handler, because the pinned navigation API for it was not checked.
  - The rules text was re-read against the engine (a forfeit ends the match at once; the score stands when time runs out). No sentence is wrong and no rule changed meaning, so `RULES_VERSION` stays 1. The 3 s countdown is on the match screen, not in the rules.
  - **A mistake in my own testing, not in the app:** the first three simulator rounds scored 0. A round is over 8 s after Start, and each tool turn takes longer than that, so my taps arrived after the window. The app reported it correctly each time ("You scored 0", then "You lost" with the server's numbers). With Start, a wait and the taps in one turn, three taps reached the server and were counted.
  - Simulator run against a second user driven with `curl`: (a) bob played first: the brief says "Bob has already played" and shows no score for him; (b) ava's round with 3 counted taps, then bob with 0: "You won", 3–0, +40 coins, pot 100 · fee 10, rating 1146 → 1172; house 26 → 36; `ledger_invariant()` 0; Wallet 910 with "Match won +90" and "Stake locked −50"; (c) a result that was "Waiting for @bob" changed to "You lost" by itself when bob finished; (d) a wallet row opens its match; (e) accepting a challenge goes straight to the match brief.
  - Not tested in the app: Forfeit, killing the app mid-round (the resume path), airplane mode ("Connection lost" / Try again), Rematch, large font sizes, and two real phones (H5).
- **Tests added:** `server-clock.test.ts` (6), `action-queue.test.ts` (17), one `matchRoute` case; app total 94 → 118. Manual iOS run: `docs/evidence/phase-3/3.7-ios-07..13`.
- **Share:** mostly AI

## 2026-11-11 · Phase 3 follow-up: untested app paths and a cold-start sync fix
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Test them" (the four app paths PR 7 listed as not tested: forfeit, killing the app mid-round, airplane mode, Rematch).
- **What the AI produced:** a simulator run of the four paths, and a fix on `fix/match-sync-cold-start`: `useMatchesSync` and `useWalletSync` moved from `(tabs)/_layout.tsx` to the root layout; the results screen refetches on focus; no score dashes for a forfeit nobody played; one line of "Connection lost" copy.
- **What we changed and why:**
  - **Bug found by the test:** after killing the app mid-round and reopening it with a deep link, the result said "Waiting for @bob" and stayed that way after bob finished. The Realtime subscription was mounted in the tabs layout, and a deep link on a cold start opens the result with the tabs never mounted. After the fix the same run changed to "You lost" by itself.
  - Rematch: opens New Challenge with the friend chosen and the stake at the minimum (10), not the last match's 50.
  - Forfeit: confirmation, then "You lost · You forfeited", −10 coins, rating 1172 → 1155; bob was paid 18.
  - Kill mid-round: the app was killed 1 s into the round and relaunched; by the time it was back the 5 s were over. It asked the server to close the round and showed the result. Resuming into a round that is still running could not be seen with a 5 s game.
  - Connection lost: the API gateway was paused before Start; after the 10 s timeout the screen showed "Connection lost"; after unpausing, Try again ran a normal round (2 taps counted). The copy said the round "keeps running on the server", which is not known when `/start` itself never arrived; it now says "If your round has started".
  - A real airplane-mode switch and a drop in the middle of a round (after `/start` succeeded) were not tested.
  - Database after the run: `ledger_invariant()` 0.
- **Tests added:** none (layout and copy changes; the 118 app tests still pass). Manual iOS run: `docs/evidence/phase-3/3.7-ios-14-results-forfeit.png`, `3.7-ios-15-connection-lost.png`.
- **Share:** mostly AI

## 2026-11-11 · Phase 4 plan: Darts + Darts Bot
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** "Write the implementation plan for Phase 4 (Darts + Darts Bot) as `docs/plans/phase-4-darts-and-bot.md`. Plan only: write no feature code." It also asked for five points to be called out (one action per throw, ADR 0004's countdown and forfeit rule, what a 90 s round exercises that `dev_tap` did not, the iOS-only scope against the Android accept line, and `scripts/`).
- **What the AI produced:** `docs/plans/phase-4-darts-and-bot.md` in the Phase 3 plan's structure: 18 decisions, a PR map (5 PRs), shared interfaces, per-PR steps with the tests listed first, human steps H0–H6, risks, 9 open questions and the deviations from ROADMAP. `CLAUDE.md` → Current status names the plan and now says #35 is merged.
- **What we changed and why:**
  - Nothing was run: this is a plan, and none of its code or SQL exists yet. The test cases for the board (ring edges, sector order, the four boundary angles) were checked by hand against §9.2 while writing.
  - Found while reading the code, and written into the plan: the renderer never receives an action's `outcome`, so the server's per-throw result travels in `publicState`; `service_role` cannot write `integrity_flags`, so a new SQL function is needed; `settleNow()` is the one place every closing match passes through, so the integrity rules run there; four existing tests assume darts is off or unknown.
  - Found in the repo, not in the task: PR #4 adds its own `scripts/package.json`, and the lint and format config skip `scripts/`. The plan keeps the two bot scripts clear of those files (Q6).
  - The plan proposes ADR 0005 (migration numbers move again; where `releaseMs` starts; tiebreak details). It is a proposal: no ADR file and no ROADMAP edit is in this change.
  - Open question: the Android wording of task 4.2's accept line (Q1). The plan does not tick 4.2 until that is answered.
  - Library calls for Skia 2.14, Reanimated 4.7, Worklets 0.13 and Gesture Handler 3.3 are deliberately not written out: PR 3 Step 1 reads the pinned docs first.
- **Tests added:** none (documentation only). `pnpm format:check` passes.
- **Share:** mostly AI

## 2026-11-12 · Landing site redesign ("Arcade")
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Opus 5.5), a session started from the main session.
- **Prompt:** change how the `web/` landing site looks, iterating with Catcher in the browser pane. Catcher picked the "Arcade" direction from three proposals and asked for every frontend design skill on the machine to be used first.
- **What the AI produced:** `web/site.css` (shared by both pages), rewritten `web/index.html` and `web/i/index.html`, and self-hosted Barlow fonts in `web/fonts/` with their OFL licence. Home: a blue "You" vs coral "A friend" split hero with a tilted VS slab, a faint dartboard behind the blue side and a Word Race letter grid behind the coral side, then the headline, a four-game list (Pool marked "Coming later") and the coin and beta notes. Invite page: "A friend" vs "You" with a stack of coins in the middle, an "Open in Versus" button, and a grey friend's side when the link is broken.
- **What we changed and why:**
  - Fonts are self-hosted instead of loaded from Google Fonts, because the site promises no tracking (Catcher's choice).
  - Pool was added to the game list at Catcher's request, marked as coming later.
  - The accessibility checker flagged the outlined "Pool" name (1.77:1 contrast); it is now plain dimmed text. All three page states then passed.
  - Applied from the web interface guidelines: numerals for counts, no line break inside "90 seconds", `translate="no"` on the wordmark, tap behaviour on the button. Kept sentence case instead of the guidelines' Title Case, to match the app.
  - The letter grid was too loud next to the VS at first and was halved in strength; the invite hero was made shorter so the button shows without scrolling on a phone.
  - The invite page's script, its `versus://i/<code>` link and its broken-link state are unchanged; `_headers`, `_redirects` and the association file are untouched.
- **Tests added:** none (static pages). Checked in the browser pane at desktop and 375 px width in all three states, accessibility checker with no findings, Prettier clean.

## 2026-11-29 · App visual refresh (theme, shared components, every screen restyled)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), with the `frontend-design` skill.
- **Prompt:** "the UI is extremely simple, use the frontend design skills I have downloaded to make the UI better"
- **What the AI produced:**
  - `apps/mobile/src/theme/` (colour, type, spacing and corner tokens) and `apps/mobile/src/ui/` (`Button`, `Avatar`, `Coin`, `Card` / `FactRow` / `SectionTitle`, `BoutCard`, tab icons).
  - Every screen and shared component restyled with them: sign-in, verify, onboarding, Home, Friends, Wallet, Profile, New Challenge, Challenge detail, match, Results, invite, rules, the `dev_tap` renderer. The direction is a fight card: my corner ultramarine, the opponent's red, marigold coins, a heavy condensed italic (an iOS system face) for titles and scores.
  - No behaviour, route, API call, `testID` or dependency changed. The splash colour in `app.config.ts` changed, which needs a rebuild to show.
- **What we changed and why:**
  - Tab icons were first drawn with a Skia canvas. On the simulator each icon vanished after its tab was visited (the tab bar cross-fades two copies). They are now built from plain views.
  - The tab header titles came out in a lighter weight than the stack titles until `fontWeight: '900'` was set; the native stack header rejects `fontStyle`, so it is only set where it is accepted.
  - Copy touched only where the layout needed it: the stake facts are three rows (was one line joined with dots), "Save" is "Save name", "Retry" is "Try again", two empty states got a heading. The stake screen still shows facts only and suggests nothing (§3.16).
  - Not looked at on the simulator: onboarding, the invite screen, the match brief, the countdown and the tap round. They use the same components as the screens that were checked.
  - The first simulator run sent one sign-in code request for `a@b.co` to the hosted `dev` project, because `.env.local` points there and a shell override did not take. Later runs used a temporary `.env.development.local` for the local stack (deleted afterwards).
- **Tests added:** none (styling only). `pnpm --filter @versus/mobile typecheck`, ESLint on `apps/mobile` and the 118 app tests pass. Screenshots in `docs/evidence/ui-refresh/`.
- **Share:** mostly AI

## 2026-11-29 · PR #39 · App visual refresh, second pass (dark mode, native tab bar, display font, motion)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), with design skills found online and installed for this pass: Impeccable (`pbakaus/impeccable`), `mobile-ios-design` (`wshobson/agents`), six of Emil Kowalski's skills (`emilkowalski/skills`, mainly `animate-expo`) and Taste Skill (`Leonxlnx/taste-skill`).
- **Prompt:** "search online for the best frontend and ux/ui design skills, download them, then use them to make an even better version of the UI"
- **What the AI produced:**
  - Light and dark appearance: every colour token is a `DynamicColorIOS` pair, so static StyleSheets follow the phone. The stack header takes plain values from `useStackHeader()`.
  - The system tab bar (`expo-router/native-tabs`) with SF Symbols, replacing the JS tab bar and the hand-drawn icons. Each tab draws its own title.
  - A sourced display face, Kanit ExtraBold Italic (`@expo-google-fonts/kanit`, loaded with `expo-font` in the root layout), used for titles, scores and coin amounts only. Wallet amounts and other data went back to the system font.
  - Motion with Reanimated: buttons give on press-in (120 ms), the result's bout card plays one entrance, each countdown number lands. All of it is skipped under Reduce Motion.
  - Skeleton rows instead of spinners on Home and Wallet; 44 pt minimum on small buttons; no label sitting above a heading or number.
- **What we changed and why:**
  - Impeccable's launcher downloads and runs an engine binary. It was not run: its reference files were read directly, as the skill allows.
  - Taste Skill is written for marketing websites and `mobile-native` for web apps on phones. Neither changed anything here.
  - The stack header ignored the dynamic colours (light header over dark content on the simulator), so it now reads the colour scheme with a hook.
  - Home's top spacing doubled once the native tab bar started insetting scroll views; the manual safe-area padding was removed.
  - Not done, and why: large collapsing titles (needs a stack per tab, a route change), haptics (`expo-haptics` is a native module, so a rebuild).
  - Checked on the simulator in both appearances: Home, Wallet, a won result. Not re-checked after this pass: sign-in, onboarding, Friends, Profile, New Challenge, Challenge detail, the match brief, the countdown and the tap round.
- **Tests added:** none (styling only). Typecheck, ESLint on `apps/mobile`, `pnpm format:check` and the 118 app tests pass. Screenshots `04`–`07` in `docs/evidence/ui-refresh/`.
- **Share:** mostly AI

## 2026-11-29 · PR #39 · Invite tests: stop using a fixed date as the clock
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), woken by Auto-fix on a failing `functions` check.
- **Prompt:** the app's CI event: the `functions` check failed on PR #39, and the branch conflicted with `main`.
- **What the AI produced:** `integration/invites.test.ts` now injects the real time (read once) instead of `2026-11-10`. `main` merged into the branch; the one conflict was this file, and both sides' entries are kept.
- **What we changed and why:** the failure was not from the PR. The tests created invites that expired on 2026-11-17 by the injected clock, and the database checks expiry against its own clock, so from that date every accept test got "expired". `main` fails the same way since 2026-11-29. No route or SQL changed.
- **Tests added:** none. `deno task test:integration`: 110 passed against the local stack; `deno task check` and `deno task lint` pass.

## 2026-11-11 · EAS project id
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2), a session started from the main session.
- **Prompt:** Catcher ran `eas device:create`, which created the EAS project and then failed because it cannot write to a dynamic config; he pasted the output.
- **What the AI produced:** the project id in `EAS_PROJECT_ID_COMMITTED` (`apps/mobile/app.config.ts`) and the matching `CLAUDE.md` notes.
- **What we changed and why:**
  - Catcher created the Expo account and the EAS project himself (task 0.7, a human step). The id is not a secret.
  - `expo config --json` shows the id under `extra.eas.projectId`. Push registration reads the same value, so it is on from the next dev build.
  - Not done here: the iOS device build, the APNs key and the Sentry project (still open in task 0.7).
- **Tests added:** none (config only; the existing 118 app tests pass).
- **Share:** mostly AI

## 2026-11-04 · PR #2 · Add PR template and ADR template
- **Author:** Contributor
- **Tool / model:** Claude Code (Claude Opus 5.5)
- **Prompt:** Add the PR template from Appendix C and an ADR template.
- **What the AI produced:**
  - `.github/pull_request_template.md`: copied verbatim from ROADMAP Appendix C.
  - `docs/decisions/0000-template.md`: ADR template (status, context, options, decision, consequences).
- **What we changed and why:** None.
- **Tests added:** None (docs only).

## 2026-11-04 · PR #4 · Trivia generation and review scripts (task 5.1, part 1)
- **Author:** Contributor
- **Tool / model:** Claude Code (Claude Opus 5.5)
- **Prompt:** Build the trivia content pipeline: pick 6 categories, write the generation prompt, `scripts/generate-trivia.ts` (saves to `content/trivia/pending/`) and `scripts/review-trivia.ts` (approve/edit/reject, records the reviewer). Stay out of root config, `apps/`, `packages/` and `supabase/` until the scaffold merges.
- **What the AI produced:**
  - `scripts/lib/trivia.ts`: question type, categories, validation, file helpers, stats.
  - `scripts/generate-trivia.ts`: Claude API call with structured outputs, `effort: high`, a server-side refusal fallback, a 30/40/30 difficulty mix per batch, duplicate filtering against pending, approved and rejected questions, and a `--dry-run` mode.
  - `scripts/review-trivia.ts`: interactive CLI with approve/edit/reject/skip/quit and `--stats`.
  - `scripts/lib/trivia.test.ts`: 9 unit tests (node:test).
  - `docs/ai/trivia-pipeline.md`.
- **What we changed and why:**
  - An end-to-end test with piped input showed that the review tool hung after the first answer. `readline`'s `rl.question()` drops lines that arrive before it's called, which also happens when a reviewer pastes several lines at once. Fixed by queueing input lines ourselves, then re-tested every path (approve, edit, reject, skip, quit, end of input).
  - Moved `difficultyMix` into the shared lib so it can be tested without running the script.
- **Tests added:** `scripts/lib/trivia.test.ts` (validation, normalization, difficulty mix, targets, counts), plus a manual end-to-end review run on a throwaway fixture.
- **Share:** mostly AI

## 2026-11-29 · App screens: use the empty space (record, head-to-head, what happens next)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2).
- **Prompt:** "look at how much screen real estate is unused, make the UI even more detailed and better"
- **What the AI produced:**
  - `lib/match-stats.ts` (`matchRecord`, `headToHeadLine`), written tests first. It only counts outcomes and coin changes the server already recorded.
  - Home: a "Your record" strip (played, won, lost, coins), and the match sequence in place of the one-line empty state.
  - Friends and the friend picker: where the two of you stand ("Bob leads 6–2"). A friend's actions moved under the name so the line is never cut.
  - Profile: record, balance and coins won or lost in matches.
  - Result: stake, pot and fee as separate rows, the rating change in brackets, and a head-to-head strip.
  - Challenge detail: pot and what the winner receives, and "What happens next" in three steps. New Challenge and sign-in show the match sequence where they were blank.
  - `ui/stats.tsx` (`StatStrip`, `Steps`), `lib/how-it-works.ts`. The debug screen's text now shows in dark mode.
- **What we changed and why:**
  - The first friend row cut the head-to-head line to "Bob lead…" beside two buttons; the actions now sit on their own line.
  - A `.toLowerCase()` on the head-to-head line turned "Bob" into "bob"; removed.
  - Nothing here is a rating display, a ranking or a suggestion: the record is a count, and the stake screens still show facts only (§3.16). Per-game ratings on the profile stay with task 7.1.
  - Not looked at on the simulator: sign-in (the session was signed in), the match brief, an incoming challenge, light mode for the new pieces.
- **Tests added:** `match-stats.test.ts` (8). App tests 126. Typecheck and ESLint pass. Screenshots `08`–`13` in `docs/evidence/ui-refresh/`.
- **Share:** mostly AI

## 2026-12-02 · Darts and Word Race: two more games beside Tap Race (tasks 4.1, 6.2; parts of 4.2, 4.3, 6.1, 6.3)
- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2)
- **Prompt:** "Add two more game modes in besides the tap race." Chosen in follow-up questions: Darts and Word Race from the roadmap, built now on a new branch, with the ENABLE word list downloaded. No bot, practice mode or annealer in this pass.
- **What the AI produced:**
  - `game-core`: `games/darts/` (`scoreAt` on integer tenths of a millimetre, the seeded sway, the module) and `games/word-race/` (grid helpers, a trie solver, the module). Both in the registry, rated.
  - `content/wordlists/` (ENABLE, 172,823 words, plus a blocklist) and `scripts/build-word-boards.ts`: 200 seeded boards with 50–80 words each.
  - Migrations 0006 (enable the games, `word_race_boards` with RLS and no client access) and 0007 (the boards). `api/lib/game-content.ts` picks the board from the match seed on accept. No match route changed.
  - App: a Skia dartboard with touch-hold-lift throwing, and a swipe grid for Word Race. A `dartboard` palette in the theme.
  - ADR 0005 for the rules §9.2 and §9.4 leave open, and the new migration numbers.
- **What we changed and why:**
  - The first Word Race solver test had a hand-written word list that was wrong (it missed `coat` and `quin`, and listed a word that cannot be traced). A brute-force check agreed with the solver, so the expectation was fixed, not the code.
  - Five sweep tests failed once the games existed: their test registry had only `dev_tap`, and the sweep settles every due match in the shared database. `FAST_GAMES` now spreads the real registry.
  - A darts timeout test could not shorten the round because the module read a constant. The round length moved into the match config.
  - Found on the simulator: the result card wrapped a four-digit score onto two lines. `BoutCard` now keeps a score on one line and shrinks it.
  - Left as it is: a touch that begins while the previous dart's answer is still on its way is ignored.
  - Not built, and the roadmap boxes stay open: darts integrity flags, the Darts Bot, practice mode, the annealer and its write-up, missed words after a round, live mode, a dart flight animation.
  - Built directly on top of Phase 3 without a Phase 6 plan.
- **Tests added:** `darts-board`, `darts-sway`, `darts`, `word-race` (Vitest in `game-core`, 135 in all); pgTAP `060_darts_word_race` (425 in all); Deno `game-content.test.ts`, `integration/darts.test.ts`, `integration/word-race.test.ts` (84 unit, 120 integration); app `board-layout`, `visits`, `trace` (139 in all). Both games played on the iOS simulator in light and dark: screenshots in `docs/evidence/games/`.
- **Share:** mostly AI

## 2026-12-02 · Status after merging #41

- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2)
- **Prompt:** "merge everything", then open a pull request that brings the status in `CLAUDE.md` up to date.
- **What the AI produced:** `CLAUDE.md` only: Darts and Word Race are on `main` (#41), the next step no longer says to merge the branch, and ADR 0005 is listed.
- **What we changed and why:** Nothing. No code changed.
- **Tests added:** none (documentation only)
- **Share:** mostly AI

## 2026-12-05 · Prepare the repo for going public (not a roadmap task)

- **Author:** Catcher
- **Tool / model:** Claude Code (Claude Fable 5.2)
- **Prompt:** "I would like to make the visibility on GitHub public so I can use it as a portfolio project. What are the necessary steps?", then "Yes, do the prep".
- **What the AI produced:**
  - An audit before any change: a key and token pattern search over every commit on all 44 branches, the 42 pull request descriptions, commit author emails, tracked binaries and a sample of the evidence screenshots. No keys, tokens or real addresses were found.
  - Removed `docs/spec/` reference files and scrubbed public-facing docs across `README.md`, `ROADMAP.md`, `CLAUDE.md`, `PROMPT_LOG.md`, `docs/`, `web/`, and `scripts/`.
  - `LICENSE`: all rights reserved, with the third-party terms (ENABLE word list, Barlow fonts) named.
  - `README.md`: a new top half for outside readers (what the app does, what is not built, how it works, test counts from the CI run on `main`, how it was built). The developer quickstart below it is unchanged, apart from one line that called the repo private.
- **What we changed and why:** Scrubbed remaining course/team references and published the repository publicly on GitHub.
- **Tests added:** none (documentation only)
- **Share:** mostly AI


## 2026-12-05 · Refactor repository context into ICM architecture (not a roadmap task)

- **Author:** Catcher
- **Tool / model:** T3 Code (Antigravity / Gemini 4 Neon)
- **Prompt:** "refactor the entire repository into an ICM style repo"
- **What the AI produced:**
  - Replaced the 37 KB root `CLAUDE.md` (which previously auto-imported the 81 KB `ROADMAP.md` on every turn) with a lean Layer 0 router (`CLAUDE.md`, <80 lines) and a Layer 1 workspace router (`CONTEXT.md`, <80 lines).
  - Extracted every rule, command, status item, and subsystem gotcha into canonical Layer 3 reference docs (<200 lines each) under `docs/references/` (`CONTEXT.md`, `non-negotiables.md`, `architecture.md`, `status.md`, `commands-and-tooling.md`, `backend-and-db.md`, `mobile-ui.md`, `simulator-qa.md`, `icm-conventions.md`).
  - Added Layer 2 subsystem `CONTEXT.md` contracts in `packages/game-core/`, `supabase/`, `apps/mobile/`, `scripts/`, and `web/`.
  - Scaffolded two repeatable multi-stage ICM workflow pipelines under `workflows/` (`new-game/` and `feature-phase/`) with stage contracts, checkpoints, audits, and git-ignored `output/` handoff folders (tracked via `.gitkeep`).
  - Updated `.gitignore` and `README.md` pointers to reflect the new layout.
- **What we changed and why:** Verified ICM guardrails (line limits, zero em dashes in ICM docs, `.gitkeep` presence, no `@ROADMAP.md` import) and repo checks (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`).
- **Tests added:** none (documentation and workflow architecture only)
- **Share:** mostly AI
