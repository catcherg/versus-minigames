# Versus Minigames Workspace

Layer 1 task router. Pick the row matching your task, open its Layer 2 `CONTEXT.md`, and load only the Layer 3 sections listed in its Inputs table.

## Task Routing

| Task Type | Go To | Description |
|-----------|-------|-------------|
| Pure game rules, scoring, economy, Elo, guardrail | `packages/game-core/CONTEXT.md` | Tests-first deterministic TypeScript shared by app and server |
| Postgres schema, migrations, RLS, pgTAP, Hono `api` | `supabase/CONTEXT.md` | Server-authoritative writes, auth, sweep, and integration tests |
| Expo Router screens, theme, UI components, renderers | `apps/mobile/CONTEXT.md` | iOS-first UI, dark mode, Reanimated, typed API client |
| Offline generators (boards, trivia, bot calibration) | `scripts/CONTEXT.md` | Deterministic content scripts and `docs/ai/` write-ups |
| Invite landing page and universal links | `web/CONTEXT.md` | Static HTML/CSS and `.well-known` link files |
| Add a new minigame end-to-end | `workflows/new-game/CONTEXT.md` | 4-stage pipeline: spec -> game-core -> server -> mobile and QA |
| Plan, implement, verify, and close out a phase | `workflows/feature-phase/CONTEXT.md` | 4-stage pipeline: plan -> implement -> verify -> closeout |
| Deploy to hosted `dev` environment | `docs/dev-environments.md` | Hosted Supabase migrations, secrets, and function deploy |

## Shared Resources

| Resource | Location | Contains |
|----------|----------|----------|
| Reference library index | `docs/references/CONTEXT.md` | Routing for all Layer 3 docs and selective `ROADMAP.md` section map |
| Hard rules and working agreement | `docs/references/non-negotiables.md` | 13 §3 invariants, scope rules, locked stack, naming |
| Architecture and key numbers | `docs/references/architecture.md` | Write/read/live paths, constants summary, ADR index |
| Live project status | `docs/references/status.md` | Current snapshot, open blockers, spec gaps, phase history |
| Commands and tooling | `docs/references/commands-and-tooling.md` | Daily CLI, pnpm 12, Docker/OrbStack, formatting, EAS |
| ICM repo conventions | `docs/references/icm-conventions.md` | 5-layer architecture, triggers, and quality guardrails |
| Decisions (ADRs) | `docs/decisions/` | Locked technical decisions (ADRs 0001-0005 + template) |
| Phase plans | `docs/plans/` | Approved implementation plans (`phase-0` through `phase-4`) |
| UI evidence | `docs/evidence/` | Light/dark iOS simulator verification screenshots |
| AI write-ups | `docs/ai/` | Algorithm and evaluation write-ups for §10.4 features |
| V1 specification | `ROADMAP.md` | Canonical spec (always load selectively by § section) |
| Prompt log | `PROMPT_LOG.md` | Append-only log of AI-assisted changes (Non-Negotiable #11) |
