# Stage 01: Phase Plan (`01-plan`)

Produce a concise, reviewable phase plan (`docs/plans/phase-<n>-<slug>.md`) defining exact PR slices, interfaces, tests, decisions, and open questions before coding.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Hard rules | `../../../../docs/references/non-negotiables.md` | Non-Negotiables, Working Agreement | Scope boundaries, iOS-only policy, ADR triggers |
| Live status | `../../../../docs/references/status.md` | Current Snapshot, Open Blockers, Spec Gaps | Avoid stale migration numbers or unresolved gaps |
| Roadmap phase | `../../../../ROADMAP.md` | §11 (target phase) + referenced §3-§10 sections | Authoritative tasks and acceptance criteria |
| Architecture | `../../../../docs/references/architecture.md` | ADR Index, Data Paths | Existing locked decisions and migration numbers |

## Process

1. Read the target phase tasks in `ROADMAP.md` §11 and check `docs/references/status.md` for blockers or migration number changes.
2. Break the phase into small, sequential PRs (backend/rules before UI where practical).
3. For each PR, specify files to add/modify, interfaces, tests to write first, decisions (D1..Dn), open questions (Q1..Qn) with recommended defaults, and human steps (H0..Hn).
4. Write the canonical plan to `docs/plans/phase-<n>-<slug>.md` and a brief handoff to `output/`.
5. Pause at Checkpoint 1 until the human approves the plan and resolves open questions.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|---------------|---------------|
| 4 | PR breakdown, open questions with defaults, ADR needs, and human steps | Approve plan, override defaults, or adjust PR order before Stage 02 |

## Audit

| Check | Pass Condition |
|-------|---------------|
| Scope check | Zero out-of-scope features (`ROADMAP.md` §2) and zero Android work (iOS-only policy) |
| Migration accuracy | Proposed migration numbers follow the latest file in `supabase/migrations/` |
| Tests-first | Every `game-core` and coin-moving SQL PR specifies tests before implementation |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Canonical phase plan | `../../../../docs/plans/phase-<n>-<slug>.md` | Markdown plan |
| Stage handoff | `output/[phase-slug]-plan.md` | Approved PR order and resolved open-question answers |
