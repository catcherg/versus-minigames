# Stage 01: Game Specification (`01-spec`)

Define the WHAT and WHEN contract for a new minigame before any code is written. Specs never prescribe implementation details (HOW).

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Hard rules | `../../../../docs/references/non-negotiables.md` | Non-Negotiables (#2, #3, #8, #9, #12) | Server authority, determinism, <= 120 s cap |
| Spec gaps | `../../../../docs/references/status.md` | Spec Gaps Found in Review | Known issues to resolve before building |
| Game spec | `../../../../ROADMAP.md` | §9.0 and target game §9.x | Authoritative product rules |
| Prior ADRs | `../../../../docs/decisions/0004-match-engine-rules.md`, `0005-darts-and-word-race-rules.md` | Full files | Established match-engine and migration patterns |

## Process

1. Read the target game section in `ROADMAP.md` and check `status.md` for known spec gaps.
2. Draft a concise spec covering: inputs/actions, scoring formula, tiebreak, worst-case round duration (<= 120 s), hidden server-side state, seeded determinism, and DB content needs.
3. Identify any ambiguities or locked-decision changes that require a new ADR in `docs/decisions/`.
4. Pause at Checkpoint 1 for human review and approval.
5. Run the Audit table below, revise if needed, and save to `output/[game-slug]-spec.md`.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|---------------|---------------|
| 3 | Draft rules summary, edge cases, open questions, and whether a new ADR is required | Confirm rules, resolve ambiguities, and approve proceeding to `02-game-core` |

## Audit

| Check | Pass Condition |
|-------|---------------|
| Specs are contracts | Describes WHAT and WHEN only; no component props, pixel math, or SQL code |
| Duration cap | Worst-case round duration + countdown + latency fits inside `LIMITS.MAX_ROUND_MS` (120 s) |
| Server authority | Every client action is an input, never a score; hidden answers/seeds stay server-side |
| Determinism | Every random or content element is explicitly seeded or identical for both players |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Approved game spec | `output/[game-slug]-spec.md` | Markdown contract with open-decisions table |
