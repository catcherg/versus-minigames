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

## 2026-11-04 · PR #3 · Trivia generation and review scripts (task 5.1, part 1)
- **Author:** Arman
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
