# Feature / Phase Pipeline (`workflows/feature-phase/`)

Four-stage ICM pipeline for planning, implementing, verifying, and closing out a `ROADMAP.md` phase or multi-PR feature.

## Task Routing

| Stage | Go To | Description |
|-------|-------|-------------|
| 01 Plan | `stages/01-plan/CONTEXT.md` | Draft `docs/plans/phase-<n>-<slug>.md` and get human sign-off |
| 02 Implement | `stages/02-implement/CONTEXT.md` | Execute the approved plan PR-by-PR using subsystem routers |
| 03 Verify | `stages/03-verify/CONTEXT.md` | Run full static, DB, API, and iOS simulator checks with evidence |
| 04 Closeout | `stages/04-closeout/CONTEXT.md` | Tick `ROADMAP.md`, update `status.md`, append `PROMPT_LOG.md` |

## Shared Resources

| Resource | Location | Contains |
|----------|----------|----------|
| Hard rules | `../../docs/references/non-negotiables.md` | §3 invariants, working agreement, scope guardrails |
| Live status | `../../docs/references/status.md` | Current phase, blockers, open spec gaps |
| Commands | `../../docs/references/commands-and-tooling.md` | Exact lint, test, Supabase, Deno, and simulator commands |
| Reference index | `../../docs/references/CONTEXT.md` | Selective `ROADMAP.md` section map |
