# Stage 03: Server and Database Wiring (`03-server`)

Wire the new game into Supabase migrations, DB content loading (if needed), the Edge Function registry, pgTAP tests, and Deno integration tests.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Stage 01 spec | `../01-spec/output/[game-slug]-spec.md` | DB content and ADR sections | Required tables, migrations, or ADR |
| Stage 02 handoff | `../02-game-core/output/[game-slug]-core.md` | Full file | Exported game ID, config, and module hooks |
| Supabase router | `../../../../supabase/CONTEXT.md` | Full file | Migration, RLS, auth, and test workflow |
| Backend gotchas | `../../../../docs/references/backend-and-db.md` | Database and SQL, Testing Gotchas, Game Content | `FAST_GAMES`, `loadContent`, `db reset`, migration numbering |

## Process

1. If an ADR was required in Stage 01, write `docs/decisions/000N-[slug].md` first.
2. Add the next numbered migration in `supabase/migrations/` (enable game row, add any content tables with RLS and zero client access).
3. If the game loads per-match DB content on challenge accept, wire `loadContent` in `supabase/functions/api/lib/game-content.ts` (keep match routes untouched).
4. Ensure `FAST_GAMES` in `supabase/functions/api/integration/match-helpers.ts` includes the new game.
5. Add pgTAP tests in `supabase/tests/database/` and Deno integration tests in `supabase/functions/api/integration/`.
6. Format with `pnpm format`, run Deno unit/integration tests and pgTAP (`pnpm exec supabase db reset && pnpm exec supabase test db`), complete Audit, and save handoff to `output/`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Route auth & purity | Match routes never accept scores; `app.test.ts` passes |
| Sweep compatibility | `FAST_GAMES` spreads full `GAMES`; sweep integration tests pass |
| Ledger & RLS | `ledger_invariant()` = 0; pgTAP suite passes after `db reset` |
| Formatting | `pnpm format:check` and `deno task lint && deno task check` pass |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Server handoff | `output/[game-slug]-server.md` | Migration numbers, content hooks, pgTAP and Deno test counts |
