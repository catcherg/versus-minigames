# Stage 04: Mobile Renderer and Simulator QA (`04-mobile-and-qa`)

Build the iOS game renderer, verify full two-player settlement on the iPhone 17 simulator in light and dark modes, and close out repo bookkeeping.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Stage 01 spec | `../01-spec/output/[game-slug]-spec.md` | Rules and UX states | Expected player flow and edge states |
| Stage 03 handoff | `../03-server/output/[game-slug]-server.md` | Full file | API payloads and local stack notes |
| Mobile router | `../../../../apps/mobile/CONTEXT.md` | Full file | Expo rules, theme tokens, unit test boundary |
| Simulator QA | `../../../../docs/references/simulator-qa.md` | Full file | Metro port 8081, two-user curl, light/dark toggle |
| Working agreement | `../../../../docs/references/non-negotiables.md` | Working Agreement | Closeout checklist (`ROADMAP.md`, `PROMPT_LOG.md`, `status.md`) |

## Process

1. Implement the renderer in `apps/mobile/src/games/[game-slug]/`, using `publicState` updates as the server-answer signal and tokens from `src/theme` and `src/ui`.
2. Add pure Vitest tests for renderer helpers in `apps/mobile/src/games/[game-slug]/*.test.ts`.
3. Update `apps/mobile/src/lib/rules-content.ts` if rules or tiebreaks changed (bump `RULES_VERSION` if meaning changed).
4. Run a full two-player match on the iPhone 17 simulator (second player via `createTestUser` + `curl`) in both light and dark mode; save screenshots to `docs/evidence/games/`.
5. Pause at Checkpoint 1 to review screenshots and UX feel with the human.
6. Run full checks (`pnpm format:check && pnpm lint && pnpm typecheck && pnpm test`), tick `ROADMAP.md` §11, update `docs/references/status.md`, append `PROMPT_LOG.md`, and save QA report to `output/`.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|------------|---------------|---------------|
| 4 | Light/dark simulator screenshots, settled coin/Elo results, and any rough edges | Approve UX quality or request polish before final closeout |

## Audit

| Check | Pass Condition |
|-------|---------------|
| Visual tokens | Zero hardcoded hex colors; verified in light and dark appearance |
| End-to-end settlement | Simulator match settled coins, fee, ratings, and `ledger_invariant()` = 0 |
| Closeout complete | `ROADMAP.md` ticked, `docs/references/status.md` updated, `PROMPT_LOG.md` appended |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| QA & closeout report | `output/[game-slug]-qa.md` | Test counts, screenshot paths, rough edges, deploy reminder |
