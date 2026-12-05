# Scripts and Content Pipelines (`scripts/` and `content/`)

Offline TypeScript generators and review tools for Word Race boards, trivia question pipelines, and planned Darts Bot calibration.

## Inputs

| Source | File/Location | Section/Scope | Why |
|--------|--------------|---------------|-----|
| Game content rules | `../docs/references/backend-and-db.md` | Game Content and Word Race Boards | Deterministic board rebuild and migration safety |
| AI pipeline context | `../docs/ai/trivia-pipeline.md` | Full file (only for trivia work) | Trivia generation and review design |
| AI spec | `../ROADMAP.md` | §10.2-§10.4 (relevant subsection) | Annealer, CSP selection, and bot calibration specs |
| Content assets | `../content/` | Target game subfolder | Word lists and pending/approved trivia pools |

## Process

1. Keep scripts deterministic when generating seeded game content (fixed RNG seed).
2. Write output data to `content/` or generated SQL migrations as specified by the script.
3. Never rewrite an already-deployed hosted migration; create a new migration if hosted `dev` has already applied the old one.
4. When implementing a `ROADMAP.md` §10.4 AI feature, add or update its write-up in `docs/ai/<topic>.md` with algorithm, application, and measured results.

## Audit

| Check | Pass Condition |
|-------|---------------|
| Determinism | Re-running a seeded generator produces byte-identical output |
| Isolation | Script changes do not break `pnpm lint`, `pnpm typecheck`, or `packages/game-core` |
| Write-up | §10.4 AI work includes measured results in `docs/ai/<topic>.md` |

## Outputs

| Artifact | Location | Format |
|----------|----------|--------|
| Generator / tool scripts | `scripts/*.ts` | TypeScript |
| Content assets / write-ups | `content/`, `docs/ai/<topic>.md` | JSON, text, or Markdown |
