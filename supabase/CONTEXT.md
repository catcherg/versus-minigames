# Backend and Database (`supabase/`)

Postgres migrations, RLS policies, server-only SQL functions, pgTAP tests, and the Hono `api` Edge Function.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Hard rules | `../docs/references/non-negotiables.md` | Non-Negotiables (#1-#7, #12) | Money safety, RLS, server-only writes |
| Backend gotchas | `../docs/references/backend-and-db.md` | Relevant section (Edge Function, DB, Testing, or Game Content) | Shim, `requireUser`, `P0001`, sweep, pgTAP pitfalls |
| Commands | `../docs/references/commands-and-tooling.md` | Daily Commands, Docker and OrbStack, Formatting | Exact Supabase CLI and Deno commands |
| Schema / routes | `../ROADMAP.md` | §5 (routes) or §7 (schema, SQL, RLS) | Authoritative API and DB contract |
| Auth & rules ADRs | `../docs/decisions/0003-api-auth-and-keys.md`, `0004-match-engine-rules.md`, `0005-darts-and-word-race-rules.md` | Relevant ADR | Locked auth, sweep, and migration numbering |

## Process

1. For any SQL function moving coins, write pgTAP tests under `tests/database/` first.
2. Add schema or function changes as a new numbered migration in `migrations/` (never rewrite an already-deployed migration).
3. Implement Edge Function routes in `functions/api/routes/`, attaching `requireUser(deps)` and calling one transactional SQL function per mutation.
4. Import `game-core` only via `functions/_shared/game-core.ts` (never put example import/export statements in comments there).
5. Format with `pnpm format` (never `deno fmt`).
6. Run Deno checks (`deno task lint && deno task check && deno task test`), integration tests (`pnpm test:api:up` then `deno task test:integration`), and pgTAP (`pnpm exec supabase db reset && pnpm exec supabase test db`).

## Audit

| Check | Pass Condition |
|-------|---------------|
| Auth enforcement | `functions/api/app.test.ts` route-table test passes |
| Ledger safety | `ledger_invariant()` = 0 and randomized ledger test passes |
| RLS coverage | RLS enabled on every new table; clients have zero direct writes on money/match tables |
| Formatting & CI | `pnpm format:check`, Deno lint/check/unit/integration, and pgTAP all pass |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Migrations | `migrations/000N_<name>.sql` | Idempotent Postgres SQL |
| pgTAP tests | `tests/database/*.test.sql` | pgTAP SQL assertions |
| Edge API & tests | `functions/api/` | TypeScript (Deno + Hono) |
