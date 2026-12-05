# Stage 04: Closeout (`04-closeout`)

Complete all mandatory post-task bookkeeping and prepare the Conventional Commit and PR summary.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Stage 02 & 03 handoffs | `../02-implement/output/`, `../03-verify/output/` | Full files | Exact changes, test counts, and evidence paths |
| Working agreement | `../../../../docs/references/non-negotiables.md` | Working Agreement ("After every task") | Mandatory closeout steps |
| Live status | `../../../../docs/references/status.md` | Current Snapshot, Open Blockers | Status update target |
| Prompt log template | `../../../../ROADMAP.md` | Appendix B | Required `PROMPT_LOG.md` entry shape |

## Process

1. Tick completed task checkboxes in `ROADMAP.md` §11 (only for tasks verified in Stage 03).
2. Update `docs/references/status.md` ("Current Snapshot", and "Open Blockers" / "Phase History" if changed).
3. Append a new entry to `PROMPT_LOG.md` matching Appendix B.
4. If any new tribal knowledge or gotcha surfaced, add it to its ONE canonical home in `docs/references/` (never duplicate into `CLAUDE.md`).
5. Confirm all ICM guardrails (`audit-context`) and create a Conventional Commit (`feat:`, `fix:`, `test:`, `chore:`).
6. Save the PR-ready summary to `output/[phase-slug]-closeout.md`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Bookkeeping synced | `ROADMAP.md`, `docs/references/status.md`, and `PROMPT_LOG.md` updated |
| Canonical docs clean | Root `CLAUDE.md` still <80 lines; no duplicated rules |
| Clean output folders | No ephemeral `workflows/*/stages/*/output/*.md` staged for commit |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Closeout summary | `output/[phase-slug]-closeout.md` | PR title, summary, test evidence, and remaining human steps |
