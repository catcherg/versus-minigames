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
