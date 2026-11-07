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
- **What we changed and why:** Nothing yet. Pending teammate review.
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
- **What we changed and why:** Nothing yet. Pending teammate review.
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
- **Share:** mostly AI
