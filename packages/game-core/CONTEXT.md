# Game Core (`packages/game-core`)

Pure, deterministic TypeScript game rules, economy, Elo, guardrail, and settlement shared by both the Expo app and the Supabase Edge Function.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Hard rules | `../../docs/references/non-negotiables.md` | Non-Negotiables (#2, #3, #5, #8, #9, #12) | Purity and server-authority invariants |
| Architecture | `../../docs/references/architecture.md` | Key Numbers, Shared Rules | Constants and cross-runtime constraints |
| Shared code ADR | `../../docs/decisions/0001-shared-code.md` | Full file | Metro + Deno import rules (no build step) |
| GameModule spec | `../../ROADMAP.md` | §9.0 (and target game §9.x) | Authoritative contract for game modules |
| Constants | `src/config.ts` | Full file | Code source of truth for numeric limits |

## Process

1. Write failing Vitest unit tests under `test/` first (tests-first rule).
2. Implement pure, deterministic logic under `src/` (new games live in `src/games/<kebab-name>/` and register in `src/games/registry.ts`).
3. Import constants from `src/config.ts`; never hardcode economy, Elo, or timing numbers.
4. Run `pnpm --filter @versus/game-core test`, `pnpm lint`, and `pnpm typecheck`.
5. If exported symbols or shared types changed, verify the Deno shim in `supabase/functions/_shared/game-core.ts`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Purity | Zero imports of React, React Native, Expo, or Supabase; zero `Math.random`, `Date.now`, or `any` |
| Determinism | Same seed + same inputs produce identical output across repeated Vitest runs |
| Shared constants | All tunable limits come from `src/config.ts` |
| Checks green | `pnpm lint && pnpm typecheck && pnpm test` passes with 0 warnings |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Pure rules module | `src/` or `src/games/<game>/` | Strict TypeScript |
| Unit tests | `test/*.test.ts` | Vitest suite |
