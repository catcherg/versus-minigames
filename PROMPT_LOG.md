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
