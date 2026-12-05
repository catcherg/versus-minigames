# Stage 02: Game Core Module (`02-game-core`)

Implement the pure, deterministic `GameModule` in `packages/game-core/` tests-first from the approved Stage 01 spec.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Stage 01 spec | `../01-spec/output/[game-slug]-spec.md` | Full file | Approved rules contract (human-edited) |
| Game-core router | `../../../../packages/game-core/CONTEXT.md` | Full file | Purity rules, commands, audit criteria |
| Module contract | `../../../../packages/game-core/src/types.ts` | Full file | Exact `GameModule` TypeScript interface |
| Shared constants | `../../../../packages/game-core/src/config.ts` | Full file | Central limits and game constants |

## Process

1. Read `../01-spec/output/[game-slug]-spec.md` and `packages/game-core/src/types.ts`.
2. Write failing Vitest tests in `packages/game-core/test/` covering valid play, scoring, tiebreaks, invalid/early/late actions, and deterministic replay.
3. Implement `packages/game-core/src/games/[game-slug]/` and register it in `packages/game-core/src/games/registry.ts` and `packages/game-core/src/index.ts`.
4. Add any new shared constants to `packages/game-core/src/config.ts` and verify `supabase/functions/_shared/game-core.ts` re-exports cleanly.
5. Run `pnpm lint && pnpm typecheck && pnpm test`, complete the Audit table, and write the handoff summary to `output/`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Purity | Zero React/Expo/Supabase imports; zero `Math.random`, `Date.now`, or `any` |
| Tests first & green | Vitest covers edge cases and `pnpm lint && pnpm typecheck && pnpm test` passes |
| Docs over outputs | Patterns follow `types.ts` and `packages/game-core/CONTEXT.md`, not ad-hoc workarounds |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Game-core handoff | `output/[game-slug]-core.md` | Exported symbols, test counts, config additions, server requirements |
