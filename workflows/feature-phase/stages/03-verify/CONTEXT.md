# Stage 03: Verify and Gather Evidence (`03-verify`)

Run the full verification matrix required for green CI (`js`, `functions`, `db`) plus iOS simulator evidence for any UI change.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Stage 02 handoff | `../02-implement/output/[phase-slug]-impl.md` | Full file | What changed and which test suites apply |
| Commands | `../../../../docs/references/commands-and-tooling.md` | Daily Commands, Docker and OrbStack | Exact check commands |
| Backend testing | `../../../../docs/references/backend-and-db.md` | Testing Gotchas (if SQL/API changed) | `db reset` order, `FAST_GAMES`, `sweep_due` |
| Simulator QA | `../../../../docs/references/simulator-qa.md` | Full file (if mobile UI changed) | iPhone 17 Metro, light/dark toggle, deep links |

## Process

1. Run JS checks: `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`.
2. If `supabase/functions/` changed, run `deno task lint && deno task check && deno task test`, then `pnpm test:api:up` and `deno task test:integration`.
3. If `supabase/migrations/` or SQL changed, run `pnpm exec supabase db reset && pnpm exec supabase test db`.
4. If `apps/mobile/` UI changed, verify on the iPhone 17 simulator in both light and dark modes and save screenshots under `docs/evidence/`.
5. Complete the Audit table and save exact pass counts and evidence paths to `output/[phase-slug]-verify.md`.

## Audit

| Check | Pass Condition |
|-------|---------------|
| JS CI parity | `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, and `pnpm test` all pass |
| Functions CI parity | Deno lint, check, unit, and integration suites pass (when touched) |
| DB CI parity | pgTAP suite passes cleanly after `db reset` (when touched) |
| Evidence captured | Test outputs recorded; light and dark simulator screenshots saved for UI changes |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Verification report | `output/[phase-slug]-verify.md` | Exact commands run, pass counts, screenshot paths |
