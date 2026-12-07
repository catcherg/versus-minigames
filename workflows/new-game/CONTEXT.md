# New Game Pipeline (`workflows/new-game/`)

End-to-end four-stage ICM pipeline for adding a new server-authoritative minigame from spec through `game-core`, Supabase backend, and iOS simulator QA.

## Task Routing

| Stage | Go To | Description |
|-------|-------|-------------|
| 01 Spec | `stages/01-spec/CONTEXT.md` | Define WHAT/WHEN rules contract, edge cases, and ADR needs |
| 02 Game Core | `stages/02-game-core/CONTEXT.md` | Build pure deterministic `GameModule` tests-first |
| 03 Server | `stages/03-server/CONTEXT.md` | Migrations, DB content loader, registry, pgTAP and Deno tests |
| 04 Mobile & QA | `stages/04-mobile-and-qa/CONTEXT.md` | Expo renderer, light/dark simulator playthrough, closeout |

## Shared Resources

| Resource | Location | Contains |
|----------|----------|----------|
| Hard rules | `../../docs/references/non-negotiables.md` | §3 invariants, working agreement, naming |
| Architecture | `../../docs/references/architecture.md` | Key numbers, ADR index, data paths |
| Subsystem routers | `../../packages/game-core/CONTEXT.md`, `../../supabase/CONTEXT.md`, `../../apps/mobile/CONTEXT.md` | Area-specific build and audit rules |
| Roadmap specs | `../../ROADMAP.md` | §9.0 `GameModule` contract and §9.x game specs |
