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

## 2026-11-04 · PR #2 · Add PR template, ADR template and cheat sheet
- **Author:** Arman
- **Tool / model:** Claude Code (Claude Opus 5.5)
- **Prompt:** Do the warm-up PR from what's left of task 0.6: PR template from Appendix C, an ADR template, and the spec PDFs in `docs/spec/`.
- **What the AI produced:**
  - `.github/pull_request_template.md`: copied verbatim from ROADMAP Appendix C.
  - `docs/decisions/0000-template.md`: ADR template (status, context, options, decision, consequences).
  - `docs/spec/cis370-exam2-cheatsheet.pdf`: the team's CIS 370 Ch. 5–8 cheat sheet.
  - Updated the `CLAUDE.md` blocker list: only the pitch deck is still missing.
- **What we changed and why:** The pitch deck PDF wasn't available locally, so it's left for a follow-up.
- **Tests added:** None (docs only).
- **Share:** mostly AI
