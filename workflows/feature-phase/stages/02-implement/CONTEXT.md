# Stage 02: Implement (`02-implement`)

Execute the approved phase plan PR-by-PR, loading only the subsystem `CONTEXT.md` needed for the active PR.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Stage 01 handoff | `../01-plan/output/[phase-slug]-plan.md` | Full file | Approved PR sequence and resolved defaults |
| Phase plan | `../../../../docs/plans/phase-<n>-<slug>.md` | Active PR section only | Exact files, interfaces, and steps for this PR |
| Subsystem router | `packages/game-core/CONTEXT.md`, `supabase/CONTEXT.md`, `apps/mobile/CONTEXT.md`, or `scripts/CONTEXT.md` | Active area only | Focused Layer 2 rules and Layer 3 references |

## Process

1. Load only the active PR section of the phase plan and the matching subsystem `CONTEXT.md`.
2. Write failing tests first for `packages/game-core` and any coin-moving SQL functions.
3. Implement the PR changes strictly within scope; if a locked decision (§4, §7, §8) must change, stop and propose an ADR in `docs/decisions/`.
4. Run subsystem checks (Vitest, Deno, pgTAP) as specified by the subsystem `CONTEXT.md`.
5. Run the Audit table below and record changed files, test counts, and any deviations in `output/[phase-slug]-impl.md`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Non-negotiables | All 13 §3 rules intact (server authority, RLS, `game-core` purity, `strict: true`) |
| Minimal scope | Changes match the active PR slice; no unrelated refactors |
| Docs over outputs | Code follows canonical `docs/references/` and ADRs, not ad-hoc legacy patterns |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Implementation handoff | `output/[phase-slug]-impl.md` | Changed files, new migrations/ADRs, unit test summary, deviations |
